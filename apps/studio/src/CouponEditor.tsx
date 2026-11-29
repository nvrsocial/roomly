import React, { useState } from 'react';
import type { EventSnapshot, MealSlot } from '@eventscape/types';
import { eventscapeApi, mealsOf } from '@eventscape/api-client';
import { Button, Icon, Segmented } from '@eventscape/ui';

type Draft = MealSlot & { key: string };

const PRESETS: Array<{ label: string; meal: Omit<MealSlot, 'id'> }> = [
  { label: 'Breakfast', meal: { name: { en: 'Breakfast', sk: 'Raňajky', de: 'Frühstück' }, startTime: '08:00', endTime: '10:00', perPerson: 1 } },
  { label: 'Lunch', meal: { name: { en: 'Lunch', sk: 'Obed', de: 'Mittagessen' }, startTime: '12:00', endTime: '13:30', perPerson: 1 } },
  { label: 'Coffee ×2', meal: { name: { en: 'Coffee', sk: 'Káva', de: 'Kaffee' }, startTime: '08:00', endTime: '17:00', perPerson: 2 } },
  { label: 'Dinner', meal: { name: { en: 'Dinner', sk: 'Večera', de: 'Abendessen' }, startTime: '18:00', endTime: '20:00', perPerson: 1 } },
];

let keySeq = 0;
const nextKey = () => `draft-${Date.now()}-${keySeq++}`;

/**
 * Admin sets up the event's coupons: name, when they are handed out, how many each person gets,
 * and whether they are for everyone or only for chosen attendees. Saved as one list.
 */
export function CouponEditor({
  snapshot,
  onSaved,
  onClose,
}: {
  snapshot: EventSnapshot;
  onSaved: (snap: EventSnapshot) => void;
  onClose: () => void;
}) {
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    mealsOf(snapshot).map((m) => ({ ...m, name: { ...m.name }, attendeeIds: [...(m.attendeeIds || [])], key: m.id }))
  );
  const [showTranslations, setShowTranslations] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (key: string, patch: Partial<MealSlot>) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  // Typing the English name also fills SK / DE while they still match it (or are empty).
  const setName = (d: Draft, lang: 'en' | 'sk' | 'de', value: string) => {
    if (lang !== 'en') return update(d.key, { name: { ...d.name, [lang]: value } });
    const follow = (v: string) => !v || v === d.name.en;
    update(d.key, {
      name: { en: value, sk: follow(d.name.sk) ? value : d.name.sk, de: follow(d.name.de) ? value : d.name.de },
    });
  };

  const add = (meal?: Omit<MealSlot, 'id'>) =>
    setDrafts((list) => [
      ...list,
      {
        id: '',
        key: nextKey(),
        name: meal ? { ...meal.name } : { en: '', sk: '', de: '' },
        startTime: meal?.startTime ?? '08:00',
        endTime: meal?.endTime ?? '17:00',
        perPerson: meal?.perPerson ?? 1,
        audience: 'all',
        attendeeIds: [],
      },
    ]);

  const toggleAttendee = (d: Draft, attendeeId: string) => {
    const ids = d.attendeeIds || [];
    update(d.key, { attendeeIds: ids.includes(attendeeId) ? ids.filter((id) => id !== attendeeId) : [...ids, attendeeId] });
  };

  const save = async () => {
    const named = drafts.filter((d) => d.name.en.trim() || d.name.sk.trim() || d.name.de.trim());
    if (named.some((d) => d.endTime < d.startTime)) {
      setError('A coupon ends before it starts. Check the times.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const meals: MealSlot[] = named.map(({ key: _key, ...m }) => m);
      onSaved(await eventscapeApi.updateMeals(snapshot.event.id, meals));
    } catch {
      setError('Could not save. Check that the dev API is running.');
    } finally {
      setSaving(false);
    }
  };

  const people = snapshot.attendees.filter((a) => a.status !== 'cancelled');

  return (
    <section className="es-panel es-coupon-editor">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}><Icon name="food" /> Coupons for this event</h2>
        <button type="button" className="es-icon-btn" onClick={onClose} aria-label="Close coupon setup"><Icon name="x" /></button>
      </div>
      <p className="es-muted" style={{ margin: '0 0 14px' }}>
        Each attendee sees these on the Coupons tab, with one QR for all of them. Removing a coupon hides it everywhere.
      </p>

      {drafts.length === 0 ? <p className="es-muted">No coupons. Add one below.</p> : null}

      <div style={{ display: 'grid', gap: 10 }}>
        {drafts.map((d) => (
          <div key={d.key} className="es-coupon-row">
            <div className="es-coupon-fields">
              <label className="es-field es-field-grow">
                <span>Name</span>
                <input className="es-input" value={d.name.en} onChange={(e) => setName(d, 'en', e.target.value)} placeholder="e.g. Lunch" />
              </label>
              <label className="es-field">
                <span>From</span>
                <input className="es-input" type="time" value={d.startTime} onChange={(e) => update(d.key, { startTime: e.target.value })} />
              </label>
              <label className="es-field">
                <span>To</span>
                <input className="es-input" type="time" value={d.endTime} onChange={(e) => update(d.key, { endTime: e.target.value })} />
              </label>
              <label className="es-field es-field-num">
                <span>Per person</span>
                <input
                  className="es-input"
                  type="number"
                  min={1}
                  max={20}
                  value={d.perPerson ?? 1}
                  onChange={(e) => update(d.key, { perPerson: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })}
                />
              </label>
              <button type="button" className="es-icon-btn" onClick={() => setDrafts((list) => list.filter((x) => x.key !== d.key))} aria-label={`Remove ${d.name.en || 'coupon'}`} title="Remove coupon">
                <Icon name="x" />
              </button>
            </div>

            {showTranslations ? (
              <div className="es-coupon-fields">
                <label className="es-field es-field-grow">
                  <span>Slovak</span>
                  <input className="es-input" value={d.name.sk} onChange={(e) => setName(d, 'sk', e.target.value)} />
                </label>
                <label className="es-field es-field-grow">
                  <span>German</span>
                  <input className="es-input" value={d.name.de} onChange={(e) => setName(d, 'de', e.target.value)} />
                </label>
              </div>
            ) : null}

            <div className="es-coupon-who">
              <Segmented<'all' | 'selected'>
                label="Who gets it"
                value={d.audience === 'selected' ? 'selected' : 'all'}
                options={[['all', 'Everyone'], ['selected', 'Chosen people']]}
                onChange={(v) => update(d.key, { audience: v })}
              />
              {d.audience === 'selected' ? (
                <span className="es-muted">{(d.attendeeIds || []).length} of {people.length} chosen</span>
              ) : null}
            </div>
            {d.audience === 'selected' ? (
              people.length === 0 ? (
                <p className="es-muted" style={{ margin: 0 }}>No attendees yet. Import them in Attendance.</p>
              ) : (
                <div className="es-chips">
                  {people.map((a) => {
                    const on = (d.attendeeIds || []).includes(a.id);
                    return (
                      <button key={a.id} type="button" className={`es-chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => toggleAttendee(d, a.id)}>
                        {on ? '✓ ' : ''}{a.name}
                      </button>
                    );
                  })}
                </div>
              )
            ) : null}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 14 }}>
        <div className="es-chips" style={{ alignItems: 'center' }}>
          <Button size="sm" variant="secondary" onClick={() => add()}><Icon name="plus" /> Add coupon</Button>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className="es-chip" onClick={() => add(p.meal)}>+ {p.label}</button>
          ))}
          <button type="button" className="es-link" onClick={() => setShowTranslations(!showTranslations)}>
            {showTranslations ? 'Hide SK / DE' : 'Edit SK / DE'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}><Icon name="check" /> {saving ? 'Saving…' : 'Save coupons'}</Button>
        </div>
      </div>
      {error ? <p className="es-meal-error" role="alert" style={{ marginTop: 10 }}>{error}</p> : null}
    </section>
  );
}
