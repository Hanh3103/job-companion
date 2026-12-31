import { useEffect, useMemo, useState, type JSX } from 'react';
import { emptyInterview, getInterviewInput, hasInterviewScheduleChanged, interviewFields, interviewInput, type Interview, type InterviewInput } from '../../../../shared/contracts/activity';
import type { InterviewRound } from '../../../../shared/contracts/interviewPrep';
import { resolveInterviewTime } from '../../../../shared/time/interviewTime';
import { Modal } from '../../../components/ui/Modal';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { activityClient } from '../../activity/activityClient';

export function appointmentOffsets(localDate: string, localTime: string, timeZone: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate) || !/^\d{2}:\d{2}$/.test(localTime)) return [];
  const offsets: string[] = [];
  for (let minutes = -14 * 60; minutes <= 14 * 60; minutes += 15) {
    const offset = (minutes < 0 ? '-' : '+') + String(Math.floor(Math.abs(minutes) / 60)).padStart(2, '0') + ':' + String(Math.abs(minutes) % 60).padStart(2, '0');
    if (resolveInterviewTime({ localDate, localTime, timeZone, utcOffset: offset }).ok) offsets.push(offset);
  }
  return offsets;
}
interface Props { applicationId: string; round: InterviewRound; existing: Interview | null; onClose: () => void; onSaved: (message?: string) => void; onGuardChange: (guard: ActivityGuard) => void; }
export function ScheduleInterviewDialog({ applicationId, round, existing, onClose, onSaved, onGuardChange }: Props): JSX.Element {
  const [input, setInput] = useState<InterviewInput>(() => existing ? getInterviewInput(existing) : { ...emptyInterview(), title: round + ' interview', round, location: '' });
  const [baseline] = useState(() => JSON.stringify(input));
  const [offset, setOffset] = useState(existing?.utcOffset ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const offsets = useMemo(() => appointmentOffsets(input.localDate, input.localTime, input.timeZone), [input.localDate, input.localTime, input.timeZone]);
  const scheduleChanged = !existing || hasInterviewScheduleChanged({ ...input, utcOffset: existing.utcOffset }, getInterviewInput(existing));
  const utcOffset = !scheduleChanged && existing ? existing.utcOffset : offsets.length === 1 ? offsets[0] : offsets.includes(offset) ? offset : '';
  const dirty = JSON.stringify(input) !== baseline;
  useEffect(() => { onGuardChange({ isBusy: busy, isDirty: dirty || uncertain }); }, [busy, dirty, uncertain, onGuardChange]);
  useEffect(() => () => onGuardChange({ isBusy: false, isDirty: false }), [onGuardChange]);
  function cancel(): void { if (busy) return; if (dirty || uncertain) setDiscarding(true); else onClose(); }
  async function save(clear = false): Promise<void> {
    if (busy || uncertain) return;
    const values: InterviewInput = clear && existing ? { ...getInterviewInput(existing), status: 'canceled' } : { ...input, round, location: input.location ?? '', utcOffset };
    const unchanged = existing && !hasInterviewScheduleChanged(values, getInterviewInput(existing));
    const parsed = (unchanged ? interviewFields : interviewInput).safeParse(values);
    if (!parsed.success) { setError(parsed.error.issues.map(issue => issue.message).join(' ')); return; }
    setBusy(true); setError('');
    try {
      const result = existing ? await activityClient.updateInterview(applicationId, existing.id, parsed.data) : await activityClient.createInterview(applicationId, parsed.data);
      if (!result.ok) { setError(result.message); return; }
      onSaved(clear ? 'Appointment cleared from the schedule. Canceled history is retained.' : 'Interview appointment saved.'); onClose();
    } catch { setUncertain(true); setError('The save could not be confirmed. Reload the schedule before creating another appointment. Your input is retained.'); }
    finally { setBusy(false); }
  }
  return <Modal title="Schedule Interview Appointment" onCancel={cancel}>
    <div className="appointment-dialog"><div className="interview-workspace-heading"><span className="badge status-interviewing">{round}</span><button type="button" className="secondary" aria-label="Close appointment dialog" disabled={busy} onClick={cancel}>×</button></div>
      <form onSubmit={event => { event.preventDefault(); void save(); }}><fieldset disabled={busy || uncertain} className="appointment-fields"><div className="appointment-date-time"><label>Date<input type="date" required value={input.localDate} onChange={event => { setInput({ ...input, localDate: event.target.value }); setOffset(''); }} /></label><label>Time<input type="time" required value={input.localTime} onChange={event => { setInput({ ...input, localTime: event.target.value }); setOffset(''); }} /></label></div><label>Location or meeting link<input type="text" maxLength={2048} value={input.location ?? ''} onChange={event => setInput({ ...input, location: event.target.value })} /></label>
      <small>Times use {input.timeZone}. Clearing cancels this appointment and retains its history.</small>
      {scheduleChanged && offsets.length > 1 && <label>This time occurs twice. Choose its UTC offset<select required value={offset} onChange={event => setOffset(event.target.value)}><option value="">Choose offset…</option>{offsets.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
      </fieldset>{error && <p role="alert" className="alert">{error}</p>}{uncertain && <button type="button" className="secondary" onClick={() => onSaved('Schedule reloaded. Review it before creating another appointment.')}>Reload schedule</button>}
      <div className="appointment-actions">{existing && <button type="button" className="danger secondary" disabled={busy || uncertain} onClick={() => void save(true)}>Clear</button>}<span /><button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancel</button><button type="submit" disabled={busy || uncertain}>{busy ? 'Saving…' : 'Save appointment'}</button></div></form>
      {discarding && <div className="alert" role="alert"><p>Discard unsaved appointment changes? Any completed save is kept.</p><div className="actions"><button type="button" className="secondary" onClick={() => setDiscarding(false)}>Keep editing</button><button type="button" className="danger" onClick={onClose}>Discard and close</button></div></div>}
    </div>
  </Modal>;
}
