import React, { useEffect, useRef, useState } from 'react';
import type {
  CopilotChangeSet,
  CopilotConversationMessage,
  EventSnapshot,
  Language,
} from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, PageHead } from '@eventscape/ui';
import { PhoneAccessCard } from './PhoneAccessCard';

/** Inbox for the SELECTED event: questions the AI could not answer, open ones first. */
export function EventInbox({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t, loc } = useI18n();
  const items = [...snapshot.questions].sort((a, b) => Number(a.status !== 'new') - Number(b.status !== 'new'));

  return (
    <div className="es-page">
      <PageHead
        title={t('inbox')}
        sub={`Questions the AI could not answer at ${loc(snapshot.event.title)}. Answering once teaches the bot for everyone.`}
      />
      {items.length === 0 ? <p className="es-muted">No questions for this event yet. When the AI can't answer, participants can send their question here.</p> : null}
      <div style={{ display: 'grid', gap: 10 }}>
        {items.map((q) => (
          <QuestionCard key={q.id} snapshot={snapshot} question={q} onUpdated={onUpdated} />
        ))}
      </div>
    </div>
  );
}

/** One question: tags, the question, and (while open) the answer form behind an "Answer" button. */
function QuestionCard({
  snapshot,
  question: q,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  question: EventSnapshot['questions'][number];
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [alsoAnnounce, setAlsoAnnounce] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleReply = async (dismiss: boolean) => {
    if (!dismiss && !draft.trim()) {
      setErrorMsg('Please enter an answer before replying.');
      return;
    }
    setErrorMsg('');
    const next = await eventscapeApi.answerQuestion(snapshot.event.id, q.id, {
      answer: dismiss ? '' : draft.trim(),
      addToKnowledge: !dismiss,
      alsoAnnounce: dismiss ? false : alsoAnnounce,
      dismiss,
    });
    setOpen(false);
    onUpdated(next);
  };

  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          {q.askCount > 1 ? (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <Badge tone="warn">{q.askCount} people asked</Badge>
            </div>
          ) : null}
          <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{q.question}</div>
          <div className="es-muted">{q.language.toUpperCase()}{q.addedToKnowledge ? ' · added to AI knowledge' : ''}</div>
        </div>
        {q.status === 'new' ? (
          <Button size="sm" variant={open ? 'ghost' : 'primary'} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Answer'}</Button>
        ) : (
          <Badge tone="live">Answered</Badge>
        )}
      </div>

      {q.status === 'answered' && q.answer ? (
        <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: 'var(--dt-live-soft)', fontSize: '0.88rem' }}>{q.answer}</div>
      ) : null}

      {open ? (
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          <textarea
            className="es-input"
            rows={3}
            autoFocus
            value={draft}
            onChange={(e) => {
              setErrorMsg('');
              setDraft(e.target.value);
            }}
            placeholder="Write the verified answer (e.g. Yes, 4 EV chargers in Garage BCT1, level -1)"
          />
          {errorMsg ? <div style={{ color: 'var(--dt-danger)', fontSize: '0.8rem' }}>{errorMsg}</div> : null}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <label className="es-toggle">
              <input type="checkbox" checked={alsoAnnounce} onChange={(e) => setAlsoAnnounce(e.target.checked)} />
              {t('turnIntoAnnouncement')}
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              <Button size="sm" variant="ghost" onClick={() => handleReply(true)}>{t('dismiss')}</Button>
              <Button size="sm" onClick={() => handleReply(false)}>{t('replyAndTeach')}</Button>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export function TechnicianView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const [customDomain, setCustomDomain] = useState(snapshot.technician.customDomain);
  const [webhookUrl, setWebhookUrl] = useState(snapshot.technician.webhookUrl);
  const [aiModel, setAiModel] = useState(snapshot.technician.aiModel);
  const [dailyLimit, setDailyLimit] = useState(snapshot.technician.dailyAiTokenLimit);
  const [n8nSync, setN8nSync] = useState(snapshot.technician.n8nSyncEnabled);
  const [saved, setSaved] = useState(false);

  React.useEffect(() => {
    setCustomDomain(snapshot.technician.customDomain);
    setWebhookUrl(snapshot.technician.webhookUrl);
    setAiModel(snapshot.technician.aiModel);
    setDailyLimit(snapshot.technician.dailyAiTokenLimit);
    setN8nSync(snapshot.technician.n8nSyncEnabled);
  }, [snapshot.event.id, snapshot.technician]);

  const saveTech = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = await eventscapeApi.updateTechnician(snapshot.event.id, {
      customDomain,
      webhookUrl,
      aiModel,
      dailyAiTokenLimit: dailyLimit,
      n8nSyncEnabled: n8nSync,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onUpdated(next);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snapshot.event.slug}-export.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PhoneAccessCard />

      <Card highlight>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <Badge tone="magenta">TECHNICIAN ONLY</Badge>
            <h2 style={{ margin: '6px 0 0 0', fontSize: '1.2rem' }}>Advanced Integrations & Theme Tokens</h2>
          </div>
          <Button size="sm" variant="secondary" onClick={exportJson}>
            ↓ Export Site JSON
          </Button>
        </div>

        <form onSubmit={saveTech} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <div>
            <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Custom Domain</label>
            <input
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Server-side AI Model</label>
            <input
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Daily AI Token Budget</label>
            <input
              type="number"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', color: 'var(--dt-text-secondary)' }}>Webhook / n8n Endpoint (Optional)</label>
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', marginTop: 4 }}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.85rem' }}>
              <input type="checkbox" checked={n8nSync} onChange={(e) => setN8nSync(e.target.checked)} />
              Enable external webhook / n8n event stream dispatch
            </label>
            <Button type="submit">{saved ? '✓ Saved' : 'Save Technical Settings'}</Button>
          </div>
        </form>
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Audit Log ({snapshot.auditLog.length})</div>
        <div style={{ display: 'grid', gap: 6, fontSize: '0.82rem' }}>
          {snapshot.auditLog.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, background: 'var(--dt-bg-input)' }}>
              <span><strong>{a.actor}</strong> ({a.role}): {a.action}</span>
              <span style={{ color: 'var(--dt-text-muted)' }}>{a.timestamp.slice(11, 19)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

interface CopilotChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  quickReplies?: string[];
  changeSet?: CopilotChangeSet;
}

const SPEECH_LOCALE: Record<Language, string> = {
  sk: 'sk-SK',
  en: 'en-US',
  de: 'de-DE',
};

function buildWelcomeTurn(lang: Language, eventTitle: string): CopilotChatTurn {
  const content =
    lang === 'sk'
      ? `Ahoj! Pomôžem vám vytvoriť nový event od nuly alebo upraviť „${eventTitle}“. Popíšte alebo nadiktujte (SK/EN/DE), čo potrebujete — ak si nebudem istý, najprv sa opýtam a pripravím náhľad zmien.`
      : lang === 'de'
      ? `Hallo! Ich erstelle ein neues Event von Grund auf oder bearbeite „${eventTitle}“. Schreiben oder diktieren Sie (SK/EN/DE) Ihre Wünsche — bei Unklarheiten frage ich nach und zeige immer zuerst eine Vorschau.`
      : `Hi! I can build a brand-new event site from scratch or edit "${eventTitle}". Type or dictate (SK/EN/DE) what you need — I'll ask clarifying questions if needed and always preview changes before applying.`;
  return {
    id: 'copilot-welcome',
    role: 'assistant',
    content,
  };
}

export function CopilotPanel({
  snapshot,
  onApplied,
  onClose,
}: {
  snapshot: EventSnapshot;
  onApplied: (snap: EventSnapshot) => void;
  /** Shown as × next to "New" when the panel sits in the chat bubble. */
  onClose?: () => void;
}) {
  const { lang, t, loc } = useI18n();
  const [prompt, setPrompt] = useState('');
  const [voiceLang, setVoiceLang] = useState<Language>(lang);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [turns, setTurns] = useState<CopilotChatTurn[]>(() => [
    buildWelcomeTurn(lang, loc(snapshot.event.title)),
  ]);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  // True from the mic click until the next click (or Send / New / close). While true, the
  // browser's own end of recognition (after a pause) just restarts it.
  const keepListeningRef = useRef(false);

  const stopVoice = () => {
    keepListeningRef.current = false;
    recognitionRef.current?.stop();
    setListening(false);
  };

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  useEffect(() => {
    setVoiceLang(lang);
  }, [lang]);

  useEffect(() => {
    setTurns((prev) =>
      prev.length === 1 && prev[0].id === 'copilot-welcome'
        ? [buildWelcomeTurn(lang, loc(snapshot.event.title))]
        : prev
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.event.id, lang]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, loading]);

  useEffect(() => {
    return () => {
      keepListeningRef.current = false;
      recognitionRef.current?.stop();
    };
  }, []);

  const resetChat = () => {
    stopVoice();
    setPrompt('');
    setVoiceError('');
    setTurns([buildWelcomeTurn(lang, loc(snapshot.event.title))]);
  };

  const toggleVoice = () => {
    setVoiceError('');
    if (listening) {
      stopVoice();
      return;
    }
    const win = window as unknown as Record<string, unknown>;
    const SpeechCtor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
      | (new () => {
          lang: string;
          interimResults: boolean;
          continuous: boolean;
          onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
          onerror: ((e: { error?: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        })
      | undefined;

    if (!SpeechCtor) {
      setVoiceError('Voice dictation requires Chrome or Edge.');
      return;
    }

    const join = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(' ');
    // Text that is final: what was typed before + everything from earlier recognition runs.
    let committed = prompt.trim();
    // Final text of the current run; moved into `committed` when the browser restarts the run.
    let runFinal = '';

    const rec = new SpeechCtor();
    rec.lang = SPEECH_LOCALE[voiceLang];
    rec.interimResults = true;
    rec.continuous = true; // do not stop after the first pause
    rec.onresult = (evt) => {
      let finalText = '';
      let interim = '';
      for (let i = 0; i < evt.results.length; i += 1) {
        if (evt.results[i].isFinal) finalText += evt.results[i][0].transcript;
        else interim += evt.results[i][0].transcript;
      }
      runFinal = finalText;
      setPrompt(join(join(committed, finalText), interim));
    };
    rec.onerror = (evt) => {
      // 'no-speech' (long silence) and 'aborted' are normal here: onend restarts the run.
      if (evt.error === 'no-speech' || evt.error === 'aborted') return;
      keepListeningRef.current = false;
      setVoiceError(
        evt.error === 'not-allowed' || evt.error === 'service-not-allowed'
          ? 'Microphone access denied.'
          : 'Voice input stopped.'
      );
      setListening(false);
    };
    rec.onend = () => {
      committed = join(committed, runFinal);
      runFinal = '';
      if (keepListeningRef.current && recognitionRef.current === rec) {
        try {
          rec.start(); // Chrome still ends a run after a long silence; keep going until the user clicks
          return;
        } catch {
          keepListeningRef.current = false;
        }
      }
      setListening(false);
    };
    recognitionRef.current = rec;
    keepListeningRef.current = true;
    setListening(true);
    rec.start();
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    stopVoice();
    setVoiceError('');
    setPrompt('');

    const userTurn: CopilotChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const historyPayload: CopilotConversationMessage[] = turns
      .filter((item) => item.id !== 'copilot-welcome')
      .map((item) => ({ role: item.role, content: item.content }));

    setTurns((prev) => [...prev, userTurn]);
    setLoading(true);
    try {
      const rawResp = (await eventscapeApi.runCopilot(
        snapshot.event.id,
        trimmed,
        lang,
        historyPayload
      )) as unknown as Record<string, unknown>;
      const assistantMessage =
        typeof rawResp.assistantMessage === 'string' && rawResp.assistantMessage.trim()
          ? rawResp.assistantMessage
          : typeof rawResp.explanation === 'string' && rawResp.explanation.trim()
          ? rawResp.explanation
          : 'Prepared updated preview.';
      const changeSet =
        (rawResp.changeSet as CopilotChangeSet | undefined) ??
        (Array.isArray(rawResp.operations) ? (rawResp as unknown as CopilotChangeSet) : undefined);
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: assistantMessage,
          quickReplies: Array.isArray(rawResp.quickReplies) ? (rawResp.quickReplies as string[]) : undefined,
          changeSet,
        },
      ]);
    } catch {
      setTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: 'Could not reach AI Copilot right now. Please try again.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const applyPlan = async (turnId: string, changeSet: CopilotChangeSet) => {
    setApplyingId(turnId);
    try {
      const next = await eventscapeApi.applyCopilot(snapshot.event.id, changeSet);
      setTurns((prev) => [
        ...prev.map((item) =>
          item.id === turnId && item.changeSet
            ? { ...item, changeSet: { ...item.changeSet, status: 'applied' as const } }
            : item
        ),
        {
          id: `applied-${Date.now()}`,
          role: 'assistant',
          content: `✓ Applied changes to "${loc(next.event.title)}". You can ask for more tweaks anytime.`,
        },
      ]);
      onApplied(next);
    } finally {
      setApplyingId(null);
    }
  };

  const discardPlan = (turnId: string) => {
    setTurns((prev) =>
      prev.map((item) =>
        item.id === turnId && item.changeSet
          ? { ...item, changeSet: { ...item.changeSet, status: 'discarded' as const } }
          : item
      )
    );
  };

  const hasPendingTurn = turns.some((item) => item.changeSet?.status === 'pending');

  return (
    <Card highlight style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <strong style={{ fontSize: '0.96rem' }}>✦ {t('copilotTitle')}</strong>
          <div style={{ fontSize: '0.73rem', color: 'var(--dt-text-secondary)', marginTop: 2 }}>
            Clarifies details &amp; previews changes first
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Badge tone="magenta">Preview First</Badge>
          <Button size="sm" variant="ghost" onClick={resetChat}>
            New
          </Button>
          {onClose ? (
            <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close copilot">
              ✕
            </Button>
          ) : null}
        </div>
      </div>

      <div
        className="dt-scrollbar"
        style={{
          flex: 1,
          minHeight: 120,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          paddingRight: 2,
        }}
      >
        {turns.map((turn, idx) => {
          const isLatest = idx === turns.length - 1;
          return (
            <div
              key={turn.id}
              style={{
                alignSelf: turn.role === 'user' ? 'flex-end' : 'flex-start',
                width: turn.role === 'user' ? 'auto' : '100%',
                maxWidth: turn.role === 'user' ? '88%' : '100%',
                padding: '9px 11px',
                borderRadius: 10,
                background: turn.role === 'user' ? 'var(--dt-magenta)' : 'var(--dt-bg-input)',
                border: turn.role === 'user' ? 'none' : '1px solid var(--dt-border)',
                color: turn.role === 'user' ? '#ffffff' : 'var(--dt-text)',
                fontSize: '0.82rem',
                whiteSpace: 'pre-line',
              }}
            >
              <div>{turn.content}</div>

              {isLatest && turn.quickReplies && turn.quickReplies.length > 0 && !loading ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                  {turn.quickReplies.map((reply) => (
                    <button
                      key={reply}
                      onClick={() => sendMessage(reply)}
                      style={{
                        padding: '4px 9px',
                        borderRadius: 999,
                        border: '1px solid var(--dt-magenta-border)',
                        background: 'var(--dt-magenta-soft)',
                        color: 'var(--dt-magenta-light)',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {reply}
                    </button>
                  ))}
                </div>
              ) : null}

              {turn.changeSet ? (
                <div
                  style={{
                    marginTop: 8,
                    padding: 8,
                    borderRadius: 8,
                    background: 'var(--dt-bg-card)',
                    border: '1px solid var(--dt-magenta-border)',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--dt-magenta-light)' }}>
                      {turn.changeSet.explanation}
                    </span>
                    {turn.changeSet.status !== 'pending' ? (
                      <Badge tone={turn.changeSet.status === 'applied' ? 'live' : 'neutral'}>
                        {turn.changeSet.status === 'applied' ? '✓ Applied' : 'Discarded'}
                      </Badge>
                    ) : null}
                  </div>
                  {turn.changeSet.operations.map((op, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: '0.74rem',
                        padding: '5px 7px',
                        borderRadius: 6,
                        background: 'var(--dt-bg-input)',
                        border: '1px solid var(--dt-border)',
                      }}
                    >
                      <strong>{op.op}</strong>: {op.summary}
                    </div>
                  ))}
                  {turn.changeSet.status === 'pending' ? (
                    <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                      <Button
                        size="sm"
                        variant="live"
                        disabled={applyingId === turn.id}
                        onClick={() => applyPlan(turn.id, turn.changeSet!)}
                        style={{ flex: 1 }}
                      >
                        {applyingId === turn.id ? 'Applying...' : `✓ ${t('applyChanges')}`}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => discardPlan(turn.id)}>
                        {t('discardChanges')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {loading ? (
          <div style={{ fontSize: '0.78rem', color: 'var(--dt-text-muted)' }}>
            Thinking &amp; checking event setup...
          </div>
        ) : null}
        <div ref={threadEndRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(prompt);
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--dt-border)', paddingTop: 8 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--dt-text-muted)' }}>
            {hasPendingTurn ? 'Type changes to revise or click Apply ↑' : 'Voice / Text input'}
          </span>
          <div style={{ display: 'inline-flex', gap: 2, background: 'var(--dt-bg-input)', padding: 2, borderRadius: 6, border: '1px solid var(--dt-border)' }}>
            {(['sk', 'en', 'de'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setVoiceLang(code)}
                title={`Voice language: ${code.toUpperCase()}`}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  padding: '2px 6px',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: voiceLang === code ? 'var(--dt-magenta)' : 'transparent',
                  color: voiceLang === code ? '#fff' : 'var(--dt-text-secondary)',
                }}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage(prompt);
            }
          }}
          placeholder={t('copilotPlaceholder')}
          style={{
            width: '100%',
            padding: 8,
            borderRadius: 8,
            border: '1px solid var(--dt-border-strong)',
            background: 'var(--dt-bg-input)',
            color: 'var(--dt-text)',
            fontFamily: 'inherit',
            fontSize: '0.82rem',
            resize: 'vertical',
          }}
        />
        {voiceError ? (
          <div style={{ fontSize: '0.72rem', color: 'var(--dt-danger)' }}>{voiceError}</div>
        ) : null}
        <div style={{ display: 'flex', gap: 6 }}>
          <Button
            size="sm"
            type="button"
            variant={listening ? 'danger' : 'secondary'}
            disabled={!speechSupported}
            title={speechSupported ? `Dictate (${voiceLang.toUpperCase()})` : 'Voice dictation available in Chrome/Edge'}
            onClick={toggleVoice}
          >
            {listening ? `⏹ ${voiceLang.toUpperCase()}...` : `🎙 ${voiceLang.toUpperCase()}`}
          </Button>
          <Button size="sm" type="submit" disabled={loading || !prompt.trim()} style={{ flex: 1 }}>
            {loading ? 'Sending...' : 'Send ✦'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
