// Technician: open the participant site (and Studio) on a real phone over the laptop's Wi-Fi.
// No hosting: the phone talks to the dev servers on this laptop. The address picked here is also
// used by the "Participant site" button and every QR code in Publish & QR.
import React, { useState } from 'react';
import { Badge, Button, Card, QrCodeBox } from '@eventscape/ui';
import { readHostChoice, saveHostChoice, useNetworkInfo } from './participantUrl';

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the link is still visible to copy by hand */
    }
  };
  return (
    <div className="es-phone-link">
      <a href={url} target="_blank" rel="noreferrer">{url}</a>
      <Button size="sm" variant="secondary" onClick={copy}>{copied ? '✓ Copied' : 'Copy'}</Button>
    </div>
  );
}

export function PhoneAccessCard() {
  const { info, host, reload } = useNetworkInfo();
  const [choice, setChoice] = useState(readHostChoice);
  const participantUrl = `http://${host}:${info.participantPort}/`;
  const studioUrl = `http://${host}:${info.studioPort}/`;
  const laptopOnly = host === 'localhost';

  const pick = (value: string) => {
    setChoice(value);
    saveHostChoice(value);
  };

  return (
    <Card>
      <div className="es-phone-head">
        <div>
          <Badge tone="magenta">PHONE ACCESS</Badge>
          <h2>Open on a real phone</h2>
          <p className="es-muted">Phone and laptop on the same Wi-Fi, no hosting. Links and QR codes in Publish & QR use this address too.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={reload}>↻ Find addresses</Button>
      </div>

      <label className="es-phone-label" htmlFor="es-phone-host">Laptop address</label>
      <select id="es-phone-host" className="es-input" value={choice} onChange={(e) => pick(e.target.value)}>
        <option value="">Automatic{info.addresses[0] ? ` (${info.addresses[0].address})` : ' (no Wi-Fi found)'}</option>
        {info.addresses.map((a) => (
          <option key={a.address} value={a.address}>
            {a.address} · {a.address.startsWith('192.168.137.') ? 'Mobile hotspot' : a.name}
          </option>
        ))}
        <option value="localhost">This laptop only (localhost)</option>
      </select>

      {laptopOnly ? (
        <p className="es-phone-warn">
          {info.addresses.length === 0
            ? 'No Wi-Fi address found. Connect the laptop to Wi-Fi or turn on Mobile hotspot, then press Find addresses.'
            : 'localhost opens only on this laptop. Pick a Wi-Fi address to use a phone.'}
        </p>
      ) : null}

      <div className="es-phone-grid">
        <div className="es-phone-target">
          <QrCodeBox value={participantUrl} size={148} />
          <div>
            <div className="es-phone-title">Participant site</div>
            <p className="es-muted">Scan with the phone camera. On a phone the site fills the screen.</p>
            <CopyLink url={participantUrl} />
          </div>
        </div>
        <div className="es-phone-target">
          <QrCodeBox value={studioUrl} size={148} />
          <div>
            <div className="es-phone-title">Studio</div>
            <p className="es-muted">The meal scanner needs the camera, which a phone allows only over https. Scan with the laptop camera instead.</p>
            <CopyLink url={studioUrl} />
          </div>
        </div>
      </div>

      <details className="es-phone-help">
        <summary>Phone does not open the page?</summary>
        <ol>
          <li>Phone and laptop must be on the same Wi-Fi.</li>
          <li>Windows Firewall: allow <b>Node.js</b> on the network when Windows asks (or in Windows Security → Firewall → Allow an app).</li>
          <li>Venue and office Wi-Fi often keep devices apart. Turn on <b>Mobile hotspot</b> on the laptop, join it with the phone, press <b>Find addresses</b> and pick the hotspot address (192.168.137.x).</li>
        </ol>
      </details>
    </Card>
  );
}
