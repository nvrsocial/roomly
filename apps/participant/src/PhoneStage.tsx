// On a desktop screen the participant site is shown inside a phone, with a short note beside it
// (the participant really uses it on a phone). On a phone it fills the screen as before.
import React, { useEffect, useState } from 'react';

const DESKTOP_QUERY = '(min-width: 760px)';

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setDesktop(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return desktop;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return <span>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>;
}

export function PhoneStage({ children }: { children: React.ReactNode }) {
  const desktop = useIsDesktop();
  if (!desktop) return <>{children}</>;

  return (
    <div className="pp-stage">
      <div className="pp-intro">
        <h1>What the participant sees</h1>
        <p>One link or QR code, no app to install. Internal guests sign in with their company account, external guests open a personal link or type the event code.</p>
        <ol>
          <li>Switch the language in <b>Settings</b>. Everything follows.</li>
          <li>Ask the AI <b>“Where can I park?”</b>. If it does not know, it offers to ask the organizers.</li>
          <li>Answer it in <b>Studio → Inbox</b>. The answer lands back in this chat.</li>
          <li>Delay a session in <b>Studio → Live Control</b> and watch this phone update.</li>
        </ol>
        <a className="pp-studio-link" href="http://localhost:5174" target="_blank" rel="noreferrer">Open Studio ↗</a>
      </div>
      <div className="pp-phone" aria-label="Participant site on a phone">
        <div className="pp-phone-status"><Clock /><span className="pp-notch" /><span>5G</span></div>
        {/* transform makes this the containing block, so the app's fixed tab bar and dialogs stay inside the phone */}
        <div className="pp-phone-screen">
          <div className="pp-phone-scroll">{children}</div>
        </div>
      </div>
    </div>
  );
}
