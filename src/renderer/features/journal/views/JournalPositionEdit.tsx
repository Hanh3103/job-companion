import { useEffect, useRef, useState, type JSX } from 'react';
import { positionUpdateInputSchema, type JournalPosition, type PositionUpdateInput } from '../../../../shared/contracts/journal';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { Confirmation, JournalField, JournalValidationContext } from './JournalControls';

function values(position: JournalPosition): PositionUpdateInput {
  return { title: position.title, start: position.start, end: position.end, targetRole: position.targetRole };
}

export function JournalPositionEdit({ presenter, position, onClose }: {
  presenter: JournalPresenter; position: JournalPosition; onClose: () => void;
}): JSX.Element {
  const [input, setInput] = useState(() => values(position));
  const [baseline, setBaseline] = useState(() => JSON.stringify(values(position)));
  const [revision, setRevision] = useState(presenter.timeline.revision);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'save' | 'cancel' | 'reload' | null>(null);
  const [pending, setPending] = useState(false);
  const section = useRef<HTMLElement>(null);
  const dirty = JSON.stringify(input) !== baseline;
  const stale = revision !== presenter.timeline.revision;
  const overlaps = presenter.timeline.positions.filter(other => other.id !== position.id
    && other.start <= (input.end ?? '9999-12-31') && (other.end === null || other.end >= input.start));
  useEffect(() => { presenter.setPositionDirty(dirty || pending); }, [dirty, pending, presenter.setPositionDirty]);
  useEffect(() => () => presenter.setPositionDirty(false), [presenter.setPositionDirty]);
  function change(value: Partial<PositionUpdateInput>): void {
    setInput(previous => ({ ...previous, ...value }));
    setErrors({});
    setError('');
  }
  function preview(): void {
    const parsed = positionUpdateInputSchema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join('.')] ??= issue.message;
      setErrors(fields);
      setError('Check the highlighted position fields.');
      requestAnimationFrame(() => section.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (stale) { setError('The timeline changed. Reload the saved position before preparing another change. Your draft is retained.'); return; }
    setConfirmation('save');
  }
  async function reload(): Promise<void> {
    setConfirmation(null);
    setPending(true);
    try {
      const timeline = await presenter.reloadTimeline();
      const saved = timeline.positions.find(item => item.id === position.id);
      if (!saved) { setError('That saved position is no longer available. Your draft is retained.'); return; }
      const next = values(saved);
      setInput(next);
      setBaseline(JSON.stringify(next));
      setRevision(timeline.revision);
      setErrors({});
      setError('');
    } catch { setError('Could not reload the saved position. Your draft is retained. Retry.'); }
    finally { setPending(false); }
  }
  async function save(): Promise<void> {
    const parsed = positionUpdateInputSchema.safeParse(input);
    if (!parsed.success) { setConfirmation(null); preview(); return; }
    const request = { operationId: crypto.randomUUID(), expectedRevision: revision, id: position.id, input: parsed.data };
    setConfirmation(null);
    await presenter.mutate(async () => {
      const result = await journalClient.updatePosition(request);
      if (!result.ok && result.code === 'CONFLICT') {
        setError('The timeline changed. Your draft is retained. Reload the saved position before trying again.');
        await presenter.reloadTimeline().catch(() => undefined);
      }
      return result;
    }, undefined, request.operationId, null, onClose);
  }
  return <section ref={section} className="journal-inset journal-stack journal-position-form" aria-label="Adjust saved position">
    <div className="journal-row"><h3>Adjust saved position</h3><small className="journal-muted">Updates timeline choices across Year, Week, and Day. Saved entries keep their original attribution.</small></div>
    <JournalValidationContext.Provider value={errors}><fieldset className="journal-fieldset journal-grid journal-grid-four" disabled={pending || presenter.isBlocked}>
      <JournalField label="Title" path="title" required limit={200} autoFocus value={input.title} onChange={title => change({ title })} />
      <JournalField label="Start date" path="start" type="date" required value={input.start} onChange={start => change({ start })} />
      <JournalField label="End date (blank = Present)" path="end" type="date" value={input.end ?? ''} onChange={end => change({ end: end || null })} />
      <JournalField label="Target role" path="targetRole" limit={200} value={input.targetRole} onChange={targetRole => change({ targetRole })} />
    </fieldset></JournalValidationContext.Provider>
    {error && <p className="journal-required" role="alert">{error}</p>}
    {stale && <p className="journal-muted">The saved timeline changed after this editor opened.</p>}
    <div className="journal-row"><button type="button" className="secondary" disabled={pending || presenter.isBlocked} onClick={() => dirty ? setConfirmation('reload') : void reload()}>Reload saved position</button>
      <div className="journal-buttons"><button type="button" className="secondary" disabled={pending || presenter.isBlocked} onClick={() => dirty ? setConfirmation('cancel') : onClose()}>Cancel</button>
        <button type="button" disabled={!dirty || pending || presenter.isBlocked} onClick={preview}>Save changes</button></div>
    </div>
    {confirmation === 'save' && <Confirmation title="Confirm position changes" confirmLabel="Save changes" onCancel={() => setConfirmation(null)} onConfirm={() => { void save(); }}>
      <p>{input.title}: {input.start} – {input.end ?? 'Present'}{input.targetRole ? ' · Target role: ' + input.targetRole : ''}</p>
      <p>Only this saved position will change. No other position is closed, and existing journal entries, evidence title snapshots, and review roles are not rewritten.</p>
      {overlaps.length > 0 && <><p>These positions will still overlap:</p><ul>{overlaps.map(item => <li key={item.id}>{item.title}: {item.start} – {item.end ?? 'Present'}</li>)}</ul></>}
    </Confirmation>}
    {(confirmation === 'cancel' || confirmation === 'reload') && <Confirmation title="Discard position changes?" confirmLabel={confirmation === 'reload' ? 'Discard and reload' : 'Discard changes'} onCancel={() => setConfirmation(null)} onConfirm={() => confirmation === 'reload' ? void reload() : onClose()}>
      <p>The unsaved position changes will be discarded. Journal and review drafts are retained.</p>
    </Confirmation>}
  </section>;
}
