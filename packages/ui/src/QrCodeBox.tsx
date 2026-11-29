import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodeBox({ value, size = 160 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      color: { dark: '#111118', light: '#ffffff' },
    })
      .then((out) => {
        if (active) setSvg(out);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value]);

  return (
    <div
      style={{
        width: size,
        height: size,
        background: '#ffffff',
        borderRadius: 12,
        padding: 8,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '2px solid var(--dt-magenta-border)',
      }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
