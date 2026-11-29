// The live app screens inside the Site Builder canvas. These are the participant app's real components
// (imported from apps/participant), rendered with the event's current data, so the editor shows exactly
// what participants get and the --dt-* look set on a slot applies here too. Clicks inside are switched
// off in the canvas (studio canvas CSS), so a click selects the whole slot.
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { EventSnapshot } from '@eventscape/types';
import { I18nProvider } from '@eventscape/i18n';
import { AgendaView } from '../../../participant/src/AgendaView';
import { MaterialsView } from '../../../participant/src/MaterialsView';
import { MealsView } from '../../../participant/src/MealsView';
import { AskAiView } from '../../../participant/src/AskAiView';
import { SettingsView } from '../../../participant/src/SettingsView';

const noop = () => undefined;
const roots = new Map<HTMLElement, { root: Root; name: string }>();
let snapshot: EventSnapshot | null = null;

function screen(name: string, snap: EventSnapshot): React.ReactNode {
  switch (name) {
    case 'agenda':
      return <AgendaView snapshot={snap} starredIds={[]} onToggleStar={noop} onSelectSession={noop} />;
    case 'materials':
      return <MaterialsView snapshot={snap} />;
    case 'meals': {
      // show the pass as a signed-in guest sees it (the first registered attendee)
      const me = snap.attendees[0];
      const user = me ? { email: me.email, name: me.name } : null;
      return <MealsView snapshot={snap} user={user} me={me} onSignIn={noop} />;
    }
    case 'ask':
      return <AskAiView snapshot={snap} />;
    case 'settings':
      return (
        <SettingsView
          events={[snap]}
          activeSnapshot={snap}
          user={null}
          lang="en"
          setLang={noop}
          theme="light"
          setTheme={noop}
          largeText={false}
          setLargeText={noop}
          highContrast={false}
          setHighContrast={noop}
          onOpenEvent={noop}
          onSignOut={noop}
        />
      );
    default:
      return <div style={{ padding: 16, color: 'var(--dt-text-muted)' }}>Unknown live part “{name}”</div>;
  }
}

function render(entry: { root: Root; name: string }) {
  if (!snapshot) return;
  entry.root.render(
    <I18nProvider lang="en" setLang={noop}>
      {screen(entry.name, snapshot)}
    </I18nProvider>,
  );
}

/** New event data: every live screen in the canvas re-renders with it. */
export function setSlotSnapshot(snap: EventSnapshot) {
  snapshot = snap;
  roots.forEach(render);
}

export function mountSlot(name: string, container: HTMLElement) {
  const entry = { root: createRoot(container), name };
  roots.set(container, entry);
  render(entry);
}

export function unmountSlot(container: HTMLElement) {
  const entry = roots.get(container);
  if (!entry) return;
  roots.delete(container);
  // GrapesJS may remove the view while React is busy: unmount on the next tick
  setTimeout(() => entry.root.unmount(), 0);
}
