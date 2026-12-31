import { useEffect, useState, type JSX } from 'react';
import { positionInputSchema, type PositionInput } from '../../../../shared/contracts/journal';
import { addJournalDays, isJournalDate } from '../../../../shared/contracts/journalCalendar';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { JournalField } from './JournalControls';

export function JournalPositions({ presenter, onClose, onCreated }: { presenter: JournalPresenter; onClose: () => void; onCreated?: (id: string) => void }): JSX.Element {
  const [input, setInput] = useState<PositionInput>({ title: '', start: '', targetRole: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const dirty = Boolean(input.title || input.start || input.targetRole);
  const validStart = isJournalDate(input.start);
  const openPositions = presenter.timeline.positions.filter(position => position.end === null && (!validStart || position.start < input.start));
  const overlapping = validStart
    ? presenter.timeline.positions.filter(position => position.start <= (position.end ?? '9999-12-31') && (position.end === null || position.end >= input.start))
    : [];
  const closeCandidate = validStart ? [...openPositions].sort((a, b) => b.start.localeCompare(a.start))[0] : undefined;

  useEffect(() => { presenter.setPositionDirty(dirty || pending); }, [dirty, pending, presenter.setPositionDirty]);
  useEffect(() => () => presenter.setPositionDirty(false), [presenter.setPositionDirty]);

  async function save(): Promise<void> {
    const validation = positionInputSchema.safeParse(input);
    if (!validation.success) {
      setError('Please enter both a position title and start date.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const closeId = closeCandidate?.id ?? null;
      const preview = await journalClient.previewPosition({ input: validation.data, closeId, expectedRevision: presenter.timeline.revision });
      if (!preview.ok) {
        setError(preview.message);
        if (preview.code === 'CONFLICT') await presenter.reloadTimeline();
        return;
      }
      const operationId = crypto.randomUUID();
      const result = await presenter.mutate(
        async () => {
          const response = await journalClient.confirmPosition({ token: preview.data.token, operationId });
          if (!response.ok) setError(response.message);
          return response;
        },
        undefined,
        operationId,
        null,
        receipt => {
          setInput({ title: '', start: '', targetRole: '' });
          onClose();
          if (receipt?.kind === 'positions') onCreated?.(receipt.key);
        },
      );
      if (!result) return;
    } catch {
      setError('Could not save the position. Your input is retained.');
    } finally {
      setPending(false);
    }
  }

  const previewNote = !validStart
    ? 'Choose a start date to preview changes.'
    : closeCandidate
      ? 'Will close "' + closeCandidate.title + '" on ' + addJournalDays(input.start, -1) + '. Existing entries stay unchanged.'
      : overlapping.length
        ? 'Dates overlap with: ' + overlapping.map(position => position.title + ' (' + position.start + ' – ' + (position.end ?? 'Present') + ')').join(', ') + '.'
        : 'No open position will be closed. Existing entries stay unchanged.';

  return <section className="journal-inset journal-stack journal-position-form" aria-label="Add new position">
    <div className="journal-row journal-position-form-head">
      <h3>Add new position</h3>
      <p className="journal-muted journal-position-preview">{previewNote}</p>
    </div>
    <fieldset disabled={pending || presenter.isBlocked} className="journal-fieldset">
      <div className="journal-grid journal-grid-three">
        <JournalField label="Title" required limit={200} value={input.title} placeholder="e.g. Senior Software Engineer" autoFocus onChange={title => { setInput({ ...input, title }); setError(''); }} />
        <JournalField label="Start date" type="date" required value={input.start} onChange={start => { setInput({ ...input, start }); setError(''); }} />
        <JournalField label="Target role" limit={200} value={input.targetRole} placeholder="e.g. Staff Software Engineer" onChange={targetRole => { setInput({ ...input, targetRole }); setError(''); }} />
      </div>
      {error && <p role="alert" className="journal-required">{error}</p>}
      <div className="journal-buttons journal-form-actions">
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        <button type="button" onClick={() => { void save(); }} disabled={pending || presenter.isBlocked}>{pending ? 'Saving…' : 'Save position'}</button>
      </div>
    </fieldset>
  </section>;
}
