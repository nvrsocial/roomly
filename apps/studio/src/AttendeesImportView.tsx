import React, { useMemo, useState } from 'react';
import type { EventSnapshot, ImportPreviewRow } from '@eventscape/types';
import { eventscapeApi } from '@eventscape/api-client';
import { useI18n } from '@eventscape/i18n';
import { Badge, Button, Card, PageHead } from '@eventscape/ui';

export function AttendeesImportView({
  snapshot,
  onUpdated,
}: {
  snapshot: EventSnapshot;
  onUpdated: (snap: EventSnapshot) => void;
}) {
  const { t } = useI18n();
  const [csvText, setCsvText] = useState(
    'name,email,language,company,diet\nPeter Kováč,peter.kovac@telekom.sk,sk,Deutsche Telekom IT,None\nAnna Becker,anna.becker@t-systems.de,de,T-Systems,Vegan\nInvalid User,not-an-email,en,Partner,'
  );
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [fieldMap, setFieldMap] = useState({
    nameIdx: 0,
    emailIdx: 1,
    langIdx: 2,
    companyIdx: 3,
    dietIdx: 4,
  });

  const headers = useMemo(() => {
    const firstLine = csvText.split(/\r?\n/).find((l) => l.trim());
    if (!firstLine) return ['Col 1', 'Col 2', 'Col 3', 'Col 4', 'Col 5'];
    return firstLine.split(/[,;\t]/).map((c) => c.trim());
  }, [csvText]);

  const autoDetectMapping = (text: string) => {
    const firstLine = text.split(/\r?\n/).find((l) => l.trim());
    if (!firstLine) return;
    const cols = firstLine.split(/[,;\t]/).map((c) => c.trim().toLowerCase());
    const findIdx = (patterns: string[], fallback: number) => {
      const idx = cols.findIndex((c) => patterns.some((p) => c.includes(p)));
      return idx >= 0 ? idx : fallback;
    };
    setFieldMap({
      nameIdx: findIdx(['name', 'meno', 'full'], 0),
      emailIdx: findIdx(['email', 'mail'], 1),
      langIdx: findIdx(['lang', 'jazyk'], 2),
      companyIdx: findIdx(['company', 'org', 'firma'], 3),
      dietIdx: findIdx(['diet', 'strava', 'food'], 4),
    });
  };

  const handlePreview = async () => {
    const res = await eventscapeApi.previewAttendeeImport(snapshot.event.id, csvText, fieldMap);
    setPreviewRows(res.rows);
  };

  const handleRunImport = async () => {
    const next = await eventscapeApi.runAttendeeImport(snapshot.event.id, previewRows, 'csv');
    setPreviewRows([]);
    onUpdated(next);
  };

  const downloadErrorReport = () => {
    const bad = previewRows.filter((r) => r.action === 'invalid' || r.action === 'duplicate');
    const lines = ['name,email,action,reason', ...bad.map((r) => `"${r.name}","${r.email}",${r.action},"${r.reason || ''}"`)];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snapshot.event.slug}-import-errors.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const errorRows = previewRows.filter((r) => r.action === 'invalid' || r.action === 'duplicate');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Attendance" sub="Who is coming. Import the registration export; the list below is what the event site knows." />
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <div>
            <div style={{ fontWeight: 800 }}>Registration Import (CSV / Registration API / Outlook)</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--dt-text-secondary)' }}>
              Auto-maps columns, validates emails, deduplicates, and generates downloadable error reports.
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={handlePreview}>
            🔄 {t('syncApi')} / Preview
          </Button>
        </div>

        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            autoDetectMapping(e.target.value);
          }}
          style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid var(--dt-border-strong)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontFamily: 'monospace', marginBottom: 10 }}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginBottom: 10 }}>
          {(
            [
              ['nameIdx', 'Name column'],
              ['emailIdx', 'Email column'],
              ['langIdx', 'Language column'],
              ['companyIdx', 'Company column'],
              ['dietIdx', 'Diet column'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <div style={{ fontSize: '0.72rem', color: 'var(--dt-text-muted)', marginBottom: 2 }}>{label}</div>
              <select
                value={fieldMap[key]}
                onChange={(e) => setFieldMap((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                style={{ width: '100%', padding: '5px 8px', borderRadius: 6, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', color: 'var(--dt-text)', fontSize: '0.8rem' }}
              >
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    Col {i + 1}: {h}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="sm" onClick={handlePreview}>Step 1: Match Columns & Preview</Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const sample =
                'email,full_name,company,lang,diet\nmartin.horvath@telekom.sk,Martin Horváth,Deutsche Telekom,sk,None\nlaura.klein@t-systems.de,Laura Klein,T-Systems,de,Vegetarian\nnot-an-email,Bad Row,Guest,en,';
              setCsvText(sample);
              autoDetectMapping(sample);
            }}
          >
            Load Sample CSV (Reordered Columns)
          </Button>
          {previewRows.length > 0 ? (
            <Button size="sm" variant="live" onClick={handleRunImport}>
              Step 2: Import Valid Rows ({previewRows.filter((r) => r.action === 'new' || r.action === 'update').length})
            </Button>
          ) : null}
          {errorRows.length > 0 ? (
            <Button size="sm" variant="danger" onClick={downloadErrorReport}>
              ↓ Error Report ({errorRows.length})
            </Button>
          ) : null}
        </div>

        {previewRows.length > 0 ? (
          <div style={{ display: 'grid', gap: 6, marginTop: 12 }}>
            {previewRows.map((r, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'var(--dt-bg-input)', border: '1px solid var(--dt-border)', fontSize: '0.84rem' }}>
                <span>{r.name} · {r.email} ({r.language.toUpperCase()})</span>
                <Badge tone={r.action === 'invalid' ? 'danger' : r.action === 'duplicate' ? 'warn' : 'live'}>
                  {r.action.toUpperCase()}
                </Badge>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Card>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Imported Attendees ({snapshot.attendees.length})</div>
        <div style={{ display: 'grid', gap: 8 }}>
          {snapshot.attendees.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--dt-border)', background: 'var(--dt-bg-input)', fontSize: '0.86rem' }}>
              <div>
                <strong>{a.name}</strong> · <span style={{ color: 'var(--dt-text-secondary)' }}>{a.email}</span>
                <div style={{ fontSize: '0.76rem', color: 'var(--dt-text-muted)' }}>
                  {a.company} · Token: <code>{a.personalToken}</code>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <Badge tone="neutral">{a.language.toUpperCase()}</Badge>
                <Badge tone={a.status === 'active' ? 'live' : 'magenta'}>{a.status}</Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
