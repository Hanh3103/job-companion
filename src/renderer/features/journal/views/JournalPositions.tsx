import { useEffect, useState, type JSX } from 'react';
import { positionInputSchema, type PositionInput, type PositionPlan } from '../../../../shared/contracts/journal';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { Confirmation, JournalField } from './JournalControls';

export function JournalPositions({ presenter, onClose }: { presenter: JournalPresenter; onClose: () => void }): JSX.Element {
  const [input, setInput] = useState<PositionInput>({ title: '', start: '', targetRole: '' });
  const [closeId, setCloseId] = useState('');
  const [plan, setPlan] = useState<PositionPlan | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const dirty = Boolean(input.title || input.start || input.targetRole || closeId);
  useEffect(() => { presenter.setPositionDirty(dirty || pending); }, [dirty, pending, presenter.setPositionDirty]);
  useEffect(() => () => presenter.setPositionDirty(false), [presenter.setPositionDirty]);
  async function preview(): Promise<void> {
    const validation = positionInputSchema.safeParse(input);
    if (!validation.success) { setError('Please enter both a position title and start date. Titles and roles are limited to 200 characters.'); return; }
    const eligible = presenter.timeline.positions.filter(position => position.end === null && position.start < input.start);
    if (eligible.length > 1 && !closeId) { setError('Choose one earlier open position or explicitly choose Leave open.'); return; }
    setPending(true);
    setError('');
    try {
      const result = await journalClient.previewPosition({ input: validation.data, closeId: closeId && closeId !== 'leave-open' ? closeId : null, expectedRevision: presenter.timeline.revision });
      if (!result.ok) { setError(result.message); if (result.code === 'CONFLICT') await presenter.reloadTimeline(); return; }
      setPlan(result.data);
    } catch { setError('Could not preview the position. Your input is retained. Retry.'); }
    finally { setPending(false); }
  }
  async function confirm(): Promise<void> {
    if (!plan) return;
    const request = { token: plan.token, operationId: crypto.randomUUID() };
    const saved = await presenter.mutate(async () => {
      const result = await journalClient.confirmPosition(request);
      if (!result.ok && result.code === 'CONFLICT') {
        setCloseId('');
        setError('The timeline changed. Your input is retained. Review the refreshed positions and prepare a new confirmation.');
        await presenter.reloadTimeline().catch(() => setError('The timeline changed and could not be refreshed. Your input is retained. Retry preparing the position.'));
      }
      return result;
    }, undefined, request.operationId, null, onClose);
    setPlan(null);
    if (saved) onClose();
  }
  return <section className="journal-inset journal-stack journal-position-form" aria-label="Add new position">
    <div className="journal-row"><h3>Add new position</h3><small className="journal-muted">Choose one earlier open position to close, or leave existing positions open. Saved journal attribution will not change.</small></div>
    <fieldset disabled={pending || presenter.isBlocked} className="journal-fieldset"><div className="journal-grid journal-grid-three">
      <JournalField label="Title" required limit={200} value={input.title} placeholder="e.g. Senior Software Engineer" autoFocus onChange={title => { setInput({ ...input, title }); setPlan(null); }} />
      <JournalField label="Start date" type="date" required value={input.start} onChange={start => { setInput({ ...input, start }); setCloseId(''); setPlan(null); }} />
      <JournalField label="Target role (optional)" limit={200} value={input.targetRole} placeholder="e.g. Staff Software Engineer" onChange={targetRole => { setInput({ ...input, targetRole }); setPlan(null); }} />
    </div><label>Earlier open position<select value={closeId} onChange={event => { setCloseId(event.target.value); setPlan(null); }}><option value="">Choose closure plan…</option><option value="leave-open">Leave open</option>
      {presenter.timeline.positions.filter(position => position.end === null && position.start < input.start).map(position => <option value={position.id} key={position.id}>{position.title} ({position.start} – Present)</option>)}
    </select></label>
    {error && <p role="alert" className="journal-required">{error}</p>}
    <div className="journal-buttons journal-form-actions"><button type="button" className="secondary" onClick={() => { if (dirty) setCanceling(true); else onClose(); }}>Cancel</button>
      <button type="button" onClick={() => { void preview(); }}>{pending ? 'Preparing preview…' : 'Save position'}</button></div></fieldset>
    {plan && <Confirmation title="Confirm new position" confirmLabel="Confirm position" isBusy={presenter.isBusy} onCancel={() => setPlan(null)} onConfirm={() => { void confirm(); }}>
      <p>Add {plan.input.title}, starting {plan.input.start}, with no end date.</p>
      <p>{plan.close ? 'Close ' + plan.close.title + ' (started ' + plan.close.start + ') with inclusive end date ' + plan.close.end + '.' : 'Leave all existing positions open.'}</p>
      {plan.overlaps.length > 0 && <><p>The following periods will still overlap the new open position:</p><ul>{plan.overlaps.map(position => <li key={position.id}>{position.title}: {position.start} – {position.end ?? 'Present'}</li>)}</ul></>}
      <p>Past entries and review role text will not be reassigned.</p>
    </Confirmation>}
    {canceling && <Confirmation title="Discard new position?" confirmLabel="Discard changes" onCancel={() => setCanceling(false)} onConfirm={onClose}><p>The unsaved new position will be discarded. Review edits are retained.</p></Confirmation>}
  </section>;
}
