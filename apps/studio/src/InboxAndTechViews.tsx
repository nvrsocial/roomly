import React, { useEffect, useRef, useState } from 'react';
import type {
  CopilotChangeSet,
  CopilotConversationMessage,
  EventSnapshot,
  Language,
} from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card } from '@eventscape/ui';

export function QuestionsInboxView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t } = useI18n();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [alsoAnnounce, setAlsoAnnounce] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleReply = async (questionId: string, addToKnowledge: boolean, dismiss = false) => {
    const raw = (drafts[questionId] || '').trim();
    if (!dismiss && !raw) {
      setErrorMsg('Please enter an answer before replying.');
      return;
    }
    setErrorMsg('');
    const next = await eventscapeApi.answerQuestion(snapshot.event.id, questionId, {
      answer: dismiss ? '' : raw,
      addToKnowledge: dismiss ? false : addToKnowledge,
      alsoAnnounce: dismiss ? false : alsoAnnounce,
      dismiss,
    });
    onUpdated(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Card>
        <div style={{ fontWeight: 800, fontSize: '1.1rem', marginBottom: 4 }}>{t('inbox')}</div>
        <div style={{ fontSize: '0.84rem', color: 'var(--dt-text-secondary)' }}>
          Questions escalated by participants when AI had no grounded answer. Answering once teaches the AI bot for everyone.
        </div>
      </Card>

      {snapshot.questions.length === 0 ? (
        <Card>No unanswered questions yet.</Card>
      ) : (
        snapshot.questions.map((q) => (
          <Card key={q.id} highlight={q.status === 'new'}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Badge tone={q.status === 'new' ? 'magenta' : 'live'}>{q.status.toUpperCase()}</Badge>
                {q.askCount > 1 ? <Badge tone="warn">{q.askCount} participants asked</Badge> : null}
                <Badge tone="neutral">{q.language.toUpperCase()}</Badge>
              </div>
              {q.addedToKnowledge ? <Badge tone="live">✓ Added to AI Knowledge</Badge> : null}
            </div>
            <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 10 }}>"{q.question}"</div>

            {q.status === 'answered' ? (
              <div style={{ padding: 10, borderRadius: 8, background: 'var(--dt-live-soft)', fontSize: '0.88rem' }}>
                <strong>Answered:</strong> {q.answer}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                <input
                  value={drafts[q.id] ?? ''}
                  onChange={(e) => {
                    setErrorMsg('');
                    setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }));
                  }}
                  placeholder="Write verified answer (e.g. Yes, 4 EV chargers in Garage BCT1 level -1)"
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)' }}
                />
                {errorMsg ? <div style={{ color: 'var(--dt-danger)', fontSize: '0.78rem' }}>{errorMsg}</div> : null}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <label style={{ fontSize: '0.8rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input type="checkbox" checked={alsoAnnounce} onChange={(e) => setAlsoAnnounce(e.target.checked)} />
                    {t('turnIntoAnnouncement')}
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button size="sm" onClick={() => handleReply(q.id, true, false)}>
                      {t('replyAndTeach')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleReply(q.id, false, true)}>
                      {t('dismiss')}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Card>
        ))
      )}
    </div>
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
}: {
  snapshot: EventSnapshot;
  onApplied: (snap: EventSnapshot) => void;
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
      recognitionRef.current?.stop();
    };
  }, []);

  const resetChat = () => {
    recognitionRef.current?.stop();
    setListening(false);
    setPrompt('');
    setVoiceError('');
    setTurns([buildWelcomeTurn(lang, loc(snapshot.event.title))]);
  };

  const toggleVoice = () => {
    setVoiceError('');
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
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

    const baseText = prompt.trim();
    const rec = new SpeechCtor();
    rec.lang = SPEECH_LOCALE[voiceLang];
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (evt) => {
      let spoken = '';
      for (let i = 0; i < evt.results.length; i += 1) {
        spoken += evt.results[i][0].transcript;
      }
      setPrompt(baseText ? `${baseText} ${spoken.trim()}` : spoken.trim());
    };
    rec.onerror = (evt) => {
      setVoiceError(evt.error === 'not-allowed' ? 'Microphone access denied.' : 'Voice input stopped.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    recognitionRef.current?.stop();
    setListening(false);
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

  const quickCommands = [
    'Create a new hackathon site for 150 guests',
    'Lunch is 10 minutes late, tell everyone',
    'Add Wi-Fi & parking block at the top',
    "What's missing before I publish?",
  ];

  const hasPendingTurn = turns.some((item) => item.changeSet?.status === 'pending');

  return (
    <Card highlight style={{ position: 'sticky', top: 74, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 'calc(100vh - 96px)' }}>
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
        </div>
      </div>

      {turns.length <= 1 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {quickCommands.map((cmd) => (
            <button
              key={cmd}
              onClick={() => sendMessage(cmd)}
              style={{
                textAlign: 'left',
                padding: '6px 9px',
                borderRadius: 8,
                border: '1px solid var(--dt-border)',
                background: 'var(--dt-bg-input)',
                color: 'var(--dt-text-secondary)',
                fontSize: '0.75rem',
                cursor: 'pointer',
              }}
            >
              “{cmd}”
            </button>
          ))}
        </div>
      ) : null}

      <div
        className="dt-scrollbar"
        style={{
          flex: 1,
          minHeight: 180,
          maxHeight: 420,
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
