import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EventSnapshot, MealScanResult } from '@eventscape/types';
import { eventscapeApi, mealAllowance, mealRedemptionsOf, mealsOf } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Icon, Segmented } from '@eventscape/ui';
import jsQR from 'jsqr';
import { CouponEditor } from './CouponEditor';

// The browser's own QR reader (BarcodeDetector). Not in TypeScript's DOM types yet.
interface DetectedCode {
  rawValue: string;
}
interface QrDetector {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}
type QrDetectorCtor = new (options: { formats: string[] }) => QrDetector;

type QrDetectorCtorWithFormats = QrDetectorCtor & { getSupportedFormats?: () => Promise<string[]> };

/**
 * Reads QR codes from the camera video. Uses the browser's own reader when it can read QR
 * (Chrome on Android/macOS); Chrome and Edge on Windows have no such reader, so there jsQR
 * (plain JavaScript) reads a downscaled frame drawn on a canvas.
 */
async function createQrReader(): Promise<QrDetector> {
  const Native = (window as unknown as { BarcodeDetector?: QrDetectorCtorWithFormats }).BarcodeDetector;
  if (Native) {
    try {
      const formats = (await Native.getSupportedFormats?.()) ?? [];
      if (formats.includes('qr_code')) return new Native({ formats: ['qr_code'] });
    } catch {
      // fall back to jsQR
    }
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return {
    async detect(source) {
      const video = source as HTMLVideoElement;
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!ctx || !w || !h) return [];
      const scale = Math.min(1, 720 / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
      return found?.data ? [{ rawValue: found.data }] : [];
    },
  };
}

type CameraState = 'off' | 'starting' | 'on' | 'error';
type ListFilter = 'all' | 'waiting' | 'collected';

/** The same QR stays in front of the camera for a while: it scans again only after it was out of view this long. */
const SAME_CODE_PAUSE_MS = 4000;
const SCAN_EVERY_MS = 300;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** The meal that is being served now, else the next one today, else the last one. */
function pickCurrentMeal(meals: ReturnType<typeof mealsOf>): string {
  const now = new Date().toTimeString().slice(0, 5);
  const serving = meals.find((m) => m.startTime <= now && now <= m.endTime);
  if (serving) return serving.id;
  const next = meals.find((m) => m.startTime > now);
  return (next ?? meals[meals.length - 1])?.id ?? '';
}

/** Short sound so the food counter knows the result without looking: high = OK, low = stop. */
function beep(ok: boolean) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.onended = () => void ctx.close();
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.12 : 0.35));
  } catch {
    // no sound, the card still shows the result
  }
}

/**
 * Live Control → Coupons. The admin sets up the coupons (name, time, how many per person, for whom)
 * and scans the participant's QR (Coupons tab on the participant site). The list shows who has used
 * what, and the participant's tab updates right away.
 */
export function MealCheckInView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { loc } = useI18n();
  const meals = mealsOf(snapshot);
  const redemptions = mealRedemptionsOf(snapshot);
  const [mealId, setMealId] = useState(() => pickCurrentMeal(meals));
  const meal = meals.find((m) => m.id === mealId) ?? meals[0];

  const [result, setResult] = useState<MealScanResult | null>(null);
  const [scanNo, setScanNo] = useState(0);
  const [camera, setCamera] = useState<CameraState>('off');
  const [cameraError, setCameraError] = useState('');
  const [serverError, setServerError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ListFilter>('all');
  const [editing, setEditing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastCodeRef = useRef({ code: '', at: 0 });
  const mealIdRef = useRef(meal?.id ?? '');
  mealIdRef.current = meal?.id ?? '';


  const redeem = useCallback(
    async (payload: { code?: string; attendeeId?: string }) => {
      if (busyRef.current || !mealIdRef.current) return;
      busyRef.current = true;
      try {
        const res = await eventscapeApi.redeemMeal(snapshot.event.id, { ...payload, mealId: mealIdRef.current, by: 'Food counter' });
        onUpdated(res.snapshot);
        setServerError('');
        setResult(res);
        setScanNo((n) => n + 1);
        beep(res.result === 'ok');
      } catch {
        setResult(null);
        setServerError('The server did not answer. Check that the dev API is running and scan again.');
        beep(false);
      } finally {
        busyRef.current = false;
      }
    },
    [snapshot.event.id, onUpdated]
  );

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamera('off');
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('error');
      setCameraError('This page has no camera access. Open the Studio on localhost or over https.');
      return;
    }
    setCamera('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      setCamera('on');
    } catch (err) {
      setCamera('error');
      const name = err instanceof DOMException ? err.name : '';
      setCameraError(
        name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow the camera in the browser address bar and try again.'
          : name === 'NotFoundError'
            ? 'No camera found on this device.'
            : 'The camera could not start. Close other apps that use it and try again.'
      );
    }
  };

  // Stop the camera when the organizer leaves this page.
  useEffect(() => stopCamera, [stopCamera]);

  // Read the video a few times per second while the camera is on.
  useEffect(() => {
    if (camera !== 'on') return;
    let detector: QrDetector | null = null;
    let stopped = false;
    let detecting = false;
    void createQrReader().then((reader) => {
      detector = reader;
    });
    const timer = setInterval(async () => {
      const video = videoRef.current;
      if (stopped || detecting || !detector || busyRef.current || !video || video.readyState < 2) return;
      detecting = true;
      try {
        const codes = await detector.detect(video);
        const code = codes[0]?.rawValue?.trim();
        if (!code || stopped) return;
        const now = Date.now();
        const last = lastCodeRef.current;
        // Still the same pass in front of the camera: keep the pause going instead of showing "already collected".
        if (code === last.code && now - last.at < SAME_CODE_PAUSE_MS) {
          last.at = now;
          return;
        }
        lastCodeRef.current = { code, at: now };
        await redeem({ code });
      } catch {
        // a frame that could not be read; try the next one
      } finally {
        detecting = false;
      }
    }, SCAN_EVERY_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [camera, redeem]);

  const changeMeal = (id: string) => {
    setMealId(id);
    setResult(null);
    lastCodeRef.current = { code: '', at: 0 };
  };

  const submitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    await redeem({ code });
    setManualCode('');
  };

  const undo = async (redemptionId: string) => {
    onUpdated(await eventscapeApi.undoMealRedemption(snapshot.event.id, redemptionId));
    setResult((r) => (r?.redemption?.id === redemptionId ? null : r));
    lastCodeRef.current = { code: '', at: 0 };
  };

  // Who has used this coupon, and how often
  const usedBy = new Map<string, typeof redemptions>();
  for (const r of redemptions) {
    if (r.mealId !== meal?.id) continue;
    usedBy.set(r.attendeeId, [...(usedBy.get(r.attendeeId) || []), r]);
  }
  const usage = (attendeeId: string) => {
    const list = usedBy.get(attendeeId) || [];
    return { list, used: list.length, allowed: meal ? mealAllowance(meal, attendeeId) : 0 };
  };
  const active = snapshot.attendees.filter((a) => a.status !== 'cancelled');
  const totalAllowed = active.reduce((sum, a) => sum + usage(a.id).allowed, 0);
  const totalUsed = active.reduce((sum, a) => sum + Math.min(usage(a.id).used, usage(a.id).allowed), 0);
  const pct = totalAllowed ? Math.round((totalUsed / totalAllowed) * 100) : 0;

  const query = search.trim().toLowerCase();
  const rows = [...snapshot.attendees]
    .filter((a) => !query || a.name.toLowerCase().includes(query) || a.email.toLowerCase().includes(query) || a.company.toLowerCase().includes(query))
    .filter((a) => {
      const u = usage(a.id);
      if (filter === 'collected') return u.used > 0;
      if (filter === 'waiting') return a.status !== 'cancelled' && u.used < u.allowed;
      return true;
    })
    .sort((a, b) => {
      const ua = usage(a.id);
      const ub = usage(b.id);
      const rank = (u: typeof ua) => (u.allowed === 0 ? 2 : u.used >= u.allowed ? 1 : 0);
      return rank(ua) - rank(ub) || a.name.localeCompare(b.name);
    });

  const editor = editing ? (
    <CouponEditor
      snapshot={snapshot}
      onClose={() => setEditing(false)}
      onSaved={(snap) => {
        onUpdated(snap);
        setEditing(false);
        setResult(null);
      }}
    />
  ) : null;

  if (!meal) {
    return (
      <div className="es-page">
        {editor ?? (
          <section className="es-panel">
            <h2><Icon name="food" /> No coupons yet</h2>
            <p className="es-muted" style={{ margin: '0 0 14px' }}>
              Set up what attendees get, e.g. Breakfast ×1, Lunch ×1, Coffee ×2. Each person then sees their coupons on the participant site.
            </p>
            <Button onClick={() => setEditing(true)}><Icon name="plus" /> Set up coupons</Button>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="es-page">
      <div className="es-toolbar">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Segmented<string>
            label="Coupon"
            value={meal.id}
            options={meals.map((m): [string, string] => [m.id, `${loc(m.name)} · ${m.startTime}–${m.endTime}`])}
            onChange={changeMeal}
          />
          <Button size="sm" variant="secondary" onClick={() => setEditing(!editing)} aria-expanded={editing}>
            <Icon name="list" /> Set up coupons
          </Button>
        </div>
        <div className="es-meal-progress" aria-label={`${totalUsed} of ${totalAllowed} used`}>
          <span><b>{totalUsed}</b> / {totalAllowed} used</span>
          <span className="es-meal-bar"><span style={{ width: `${pct}%` }} /></span>
        </div>
      </div>

      {editor}

      <div className="es-meal-grid">
        {/* Scanner */}
        <section className="es-panel es-meal-scan">
          <h2><Icon name="qr" /> Scan coupon QR</h2>
          <div className={`es-scanner ${camera === 'on' ? 'is-on' : ''}`}>
            <video ref={videoRef} muted playsInline aria-label="Camera preview" />
            {camera === 'on' ? (
              <>
                <span className="es-scanner-frame" aria-hidden="true" />
                <span className="es-scanner-line" aria-hidden="true" />
              </>
            ) : (
              <div className="es-scanner-idle">
                <Icon name="camera" />
                <p>
                  Point the camera at the QR on the participant's Coupons tab.{' '}
                  {(meal.perPerson ?? 1) > 1 ? `Each person can use ${loc(meal.name)} ${meal.perPerson}×.` : `Each person gets one ${loc(meal.name).toLowerCase()}.`}
                </p>
                <Button onClick={startCamera} disabled={camera === 'starting'}>
                  <Icon name="camera" /> {camera === 'starting' ? 'Starting…' : 'Start camera'}
                </Button>
              </div>
            )}
          </div>

          {camera === 'on' ? (
            <div className="es-meal-scan-bar">
              <span className="es-muted"><span className="es-live-dot" /> Scanning for {loc(meal.name).toLowerCase()}</span>
              <Button size="sm" variant="ghost" onClick={stopCamera}>Stop camera</Button>
            </div>
          ) : null}
          {cameraError ? <p className="es-meal-error" role="alert">{cameraError}</p> : null}
          {serverError ? <p className="es-meal-error" role="alert">{serverError}</p> : null}

          {result ? <ScanResultCard key={scanNo} result={result} mealName={loc(meal.name)} onUndo={undo} /> : null}

          <form onSubmit={submitManual} className="es-meal-manual">
            <input
              className="es-input"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="No camera? Type the pass code or email"
              aria-label="Pass code or email"
            />
            <Button type="submit" variant="secondary" disabled={!manualCode.trim()}>Check</Button>
          </form>
        </section>

        {/* Everyone and how much of this coupon they used */}
        <section className="es-meal-list">
          <div className="es-meal-list-head">
            <input
              className="es-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email or company"
              aria-label="Search attendees"
            />
            <Segmented<ListFilter>
              label="Show"
              value={filter}
              options={[['all', 'All'], ['waiting', 'Not used'], ['collected', 'Used']]}
              onChange={setFilter}
            />
          </div>

          {snapshot.attendees.length === 0 ? (
            <p className="es-muted">No attendees yet. Import them in Attendance; each one then sees their coupons on the participant site.</p>
          ) : rows.length === 0 ? (
            <p className="es-muted">Nobody matches.</p>
          ) : (
            <div className="es-list">
              {rows.map((a) => {
                const { list, used, allowed } = usage(a.id);
                const last = list[list.length - 1];
                const diet = a.diet && a.diet.toLowerCase() !== 'none' ? a.diet : '';
                const cancelled = a.status === 'cancelled';
                return (
                  <div key={a.id} className={`es-row es-meal-row ${allowed === 0 ? 'is-done' : ''}`}>
                    <div style={{ minWidth: 0 }}>
                      <div className="es-row-title">{a.name}</div>
                      <div className="es-row-sub">
                        {a.company}
                        {diet ? <> · <span className="es-meal-diet">{diet}</span></> : null}
                      </div>
                    </div>
                    {cancelled ? (
                      <Badge tone="danger">Cancelled</Badge>
                    ) : allowed === 0 ? (
                      <Badge tone="neutral">Not for them</Badge>
                    ) : used >= allowed ? (
                      <Badge tone="live"><Icon name="check" /> {allowed > 1 ? `${used}/${allowed} · ` : ''}{last ? hhmm(last.redeemedAt) : ''}</Badge>
                    ) : used > 0 ? (
                      <Badge tone="magenta">{used}/{allowed} used</Badge>
                    ) : (
                      <Badge tone="neutral">{allowed > 1 ? `0/${allowed}` : 'Not yet'}</Badge>
                    )}
                    <div className="es-row-actions">
                      {last ? (
                        <Button size="sm" variant="ghost" onClick={() => undo(last.id)}>Undo</Button>
                      ) : null}
                      {!cancelled && allowed > 0 && used < allowed ? (
                        <Button size="sm" variant="secondary" onClick={() => redeem({ attendeeId: a.id })}>
                          Hand out
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Big, colour-coded answer for the person at the food counter. */
function ScanResultCard({
  result,
  mealName,
  onUndo,
}: {
  result: MealScanResult;
  mealName: string;
  onUndo: (redemptionId: string) => void;
}) {
  const name = result.attendee?.name;
  const diet = result.attendee?.diet && result.attendee.diet.toLowerCase() !== 'none' ? result.attendee.diet : '';
  const meal = mealName.toLowerCase();
  const allowed = result.allowed ?? 1;
  const count = allowed > 1 ? ` · ${result.used ?? 0} of ${allowed} used` : '';

  const view: { tone: 'ok' | 'stop' | 'warn'; icon: string; title: string; line: string } =
    result.result === 'ok'
      ? { tone: 'ok', icon: 'check', title: name ?? 'OK', line: `Hand out ${meal}${count}` }
      : result.result === 'already'
        ? {
            tone: 'stop',
            icon: 'x',
            title: name ?? 'Already used',
            line:
              allowed > 1
                ? `All ${allowed} ${meal} coupons used${result.previous ? `, last at ${hhmm(result.previous.redeemedAt)}` : ''}. Do not hand out.`
                : `Already took ${meal}${result.previous ? ` at ${hhmm(result.previous.redeemedAt)}` : ''}. Do not hand out again.`,
          }
        : result.result === 'not_eligible'
          ? { tone: 'stop', icon: 'x', title: name ?? 'Not for this person', line: `The ${meal} coupon is not for this person.` }
          : result.result === 'cancelled'
            ? { tone: 'stop', icon: 'x', title: name ?? 'Cancelled', line: 'This registration was cancelled.' }
            : result.result === 'wrong_event'
              ? { tone: 'warn', icon: 'info', title: 'Pass for another event', line: `This pass belongs to ${result.otherEventTitle ?? 'another event'}.` }
              : result.result === 'unknown_meal'
                ? { tone: 'warn', icon: 'info', title: 'Pick a coupon', line: 'This coupon was removed. Choose the one you are handing out above.' }
                : { tone: 'stop', icon: 'x', title: 'Unknown pass', line: 'This code is not in the attendee list of this event.' };

  return (
    <div className={`es-scan-result is-${view.tone}`} role="status" aria-live="polite">
      <span className="es-scan-result-icon"><Icon name={view.icon} /></span>
      <div style={{ minWidth: 0 }}>
        <div className="es-scan-result-title">{view.title}</div>
        <div className="es-scan-result-line">{view.line}</div>
        {diet && result.result === 'ok' ? <div className="es-scan-result-diet">Diet: {diet}</div> : null}
      </div>
      {result.result === 'ok' && result.redemption ? (
        <Button size="sm" variant="ghost" onClick={() => onUndo(result.redemption!.id)}>Undo</Button>
      ) : null}
    </div>
  );
}
