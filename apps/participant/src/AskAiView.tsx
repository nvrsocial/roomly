import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage, EventSnapshot } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button } from '@eventscape/ui';

export function AskAiView({ snapshot }: { snapshot: EventSnapshot }) {
  const { lang, t } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: t('askGreeting'),
      sources: [{ kind: 'block', label: 'Grounded Event Knowledge' }],
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  // The whole page scrolls now (no inner chat box), so bring the newest message into view.
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // Instant on purpose: 'smooth' did not move the phone frame's inner scroller in testing.
    if (messages.length > 1 || loading) endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, loading]);

  // Reset chat thread cleanly only when switching events (do NOT reset when SSE/t updates)
  useEffect(() => {
    setMessages([
      {
        id: `welcome-${snapshot.event.id}`,
        role: 'assistant',
        content: t('askGreeting'),
        sources: [{ kind: 'block', label: 'Grounded Event Knowledge' }],
        createdAt: new Date().toISOString(),
      },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.event.id]);

  // Sync answered organizer questions back into the participant chat thread!
  useEffect(() => {
    const answered = snapshot.questions.filter((q) => q.status === 'answered' && q.answer);
    if (answered.length === 0) return;
    setMessages((prev) => {
      const next = [...prev];
      for (const q of answered) {
        const msgId = `org-ans-${q.id}`;
        if (!next.some((m) => m.id === msgId)) {
          next.push({
            id: msgId,
            role: 'organizer',
            content: `${t('organizersReplied')}: "${q.question}" → ${q.answer}`,
            sources: [{ kind: 'admin_answer', label: q.answeredBy || 'Organizers' }],
            createdAt: q.answeredAt || new Date().toISOString(),
          });
        }
      }
      return next;
    });
  }, [snapshot.questions, t]);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const reply = await eventscapeApi.askChatbot(snapshot.event.id, trimmed, lang);
      setMessages((prev) => [...prev, reply]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: t('noGroundedAnswer'),
          needsEscalation: true,
          escalationQuestion: trimmed,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleEscalate = async (msgId: string, questionText: string) => {
    await eventscapeApi.escalateQuestion(snapshot.event.id, questionText, lang);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, escalationSubmitted: true } : m))
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `esc-ok-${Date.now()}`,
        role: 'assistant',
        content: t('questionSent'),
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const firstRoomName = snapshot.venue.rooms[0]?.name || 'main room';
  const quickChips = [
    t('chipNow'),
    t('chipLunch'),
    t('chipWifi'),
    `${t('chipWhereRoomPrefix')} ${firstRoomName}?`,
    t('chipParking'),
  ];

  return (
    // No inner card: chips, messages and the input sit straight on the page's white surface.
    // The page (App.tsx) stretches this view to the tab bar; the input sticks to the bottom.
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {quickChips.map((chip) => (
          <button
            key={chip}
            onClick={() => sendPrompt(chip)}
            style={{
              padding: '6px 10px',
              borderRadius: 999,
              border: '1px solid var(--dt-magenta-border)',
              background: 'var(--dt-magenta-soft)',
              color: 'var(--dt-magenta-light)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {chip}
          </button>
        ))}
      </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                padding: '10px 14px',
                borderRadius: 12,
                background:
                  m.role === 'user'
                    ? 'var(--dt-magenta)'
                    : m.role === 'organizer'
                    ? 'var(--dt-live-soft)'
                    : 'var(--dt-bg-input)',
                border:
                  m.role === 'organizer'
                    ? '1px solid rgba(0,208,132,0.4)'
                    : '1px solid var(--dt-border)',
                color: m.role === 'user' ? '#ffffff' : 'var(--dt-text)',
                whiteSpace: 'pre-line',
                fontSize: '0.9rem',
              }}
            >
              <div>{m.content}</div>
              {m.sources && m.sources.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
                  {m.sources.map((src, idx) => (
                    <Badge key={idx} tone="neutral">
                      {t('sourceLabel')}: {src.label}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {m.needsEscalation && !m.escalationSubmitted && m.escalationQuestion ? (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    onClick={() => handleEscalate(m.id, m.escalationQuestion!)}
                  >
                    {t('sendToOrganizers')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setMessages((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, escalationSubmitted: true } : x))
                      )
                    }
                  >
                    {t('noThanks')}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
          {loading ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-muted)' }}>{t('checkingData')}</div>
          ) : null}
          {/* scroll target; the margin keeps the last message above the sticky input + tab bar */}
          <div ref={endRef} style={{ scrollMarginBottom: 140 }} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          style={{
            display: 'flex',
            gap: 8,
            position: 'sticky',
            bottom: 59, // height of the fixed tab bar in App.tsx, so the input stays just above it
            padding: '10px 0 12px',
            background: 'var(--dt-bg-elevated)',
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('askPlaceholder')}
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--dt-border-strong)',
              background: 'var(--dt-bg-input)',
              color: 'var(--dt-text)',
              fontFamily: 'inherit',
            }}
          />
          <Button type="submit" disabled={loading}>
            {t('sendBtn')}
          </Button>
        </form>
    </div>
  );
}
