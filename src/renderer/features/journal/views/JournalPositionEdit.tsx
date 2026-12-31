import { useEffect, useState, type JSX } from 'react';
import { positionUpdateInputSchema, type JournalPosition, type PositionUpdateInput } from '../../../../shared/contracts/journal';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { JournalField, JournalValidationContext } from './JournalControls';

function values(position: JournalPosition): PositionUpdateInput {
  return { title: position.title, start: position.start, end: position.end, targetRole: position.targetRole };
}

export function JournalPositionEdit({ presenter, position, onClose }: {
  presenter: JournalPresenter; position: JournalPosition; onClose: () => void;
}): JSX.Element {
  const [input, setInput] = useState(() => values(position));
  const [baseline] = useState(() => JSON.stringify(values(position)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const dirty = JSON.stringify(input) !== baseline;

  useEffect(() => { presenter.setPositionDirty(dirty || pending); }, [dirty, pending, presenter.setPositionDirty]);
  useEffect(() => () => presenter.setPositionDirty(false), [presenter.setPositionDirty]);

  function change(value: Partial<PositionUpdateInput>): void {
    setInput(previous => ({ ...previous, ...value }));
    setErrors({});
    setError('');
  }

  async function save(): Promise<void> {
    const parsed = positionUpdateInputSchema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join('.')] ??= issue.message;
      setErrors(fields);
      const missingRequired = !input.title.trim() || !input.start.trim();
      setError(missingRequired ? 'Please enter both a position title and start date.' : (parsed.error.issues[0]?.message ?? 'Check the highlighted position fields.'));
      return;
    }
    setPending(true);
    setError('');
    const request = { operationId: crypto.randomUUID(), expectedRevision: presenter.timeline.revision, id: position.id, input: parsed.data };
    const result = await presenter.mutate(
      async () => {
        const response = await journalClient.updatePosition(request);
        if (!response.ok) {
          setError(response.message);
          if (response.code === 'CONFLICT') await presenter.reloadTimeline().catch(() => undefined);
        }
        return response;
      },
      undefined,
      request.operationId,
      null,
      onClose,
    );
    setPending(false);
    if (result) onClose();
  }

  return <section className="journal-inset journal-stack journal-position-form" aria-label="Adjust saved position">
    <div className="journal-row journal-position-form-head">
      <h3>Adjust saved position</h3>
      <p className="journal-muted">Updates this position across Year-end summary, Week, and Day tabs.</p>
    </div>
    <JournalValidationContext.Provider value={errors}>
      <fieldset className="journal-fieldset journal-grid journal-grid-four" disabled={pending || presenter.isBlocked}>
        <JournalField label="Title" path="title" required limit={200} autoFocus value={input.title} onChange={title => change({ title })} />
        <JournalField label="Start date" path="start" type="date" required value={input.start} onChange={start => change({ start })} />
        <JournalField label="End date (blank = Present)" path="end" type="date" value={input.end ?? ''} onChange={end => change({ end: end || null })} />
        <JournalField label="Target role" path="targetRole" limit={200} value={input.targetRole} onChange={targetRole => change({ targetRole })} />
      </fieldset>
    </JournalValidationContext.Provider>
    {error && <p className="journal-required" role="alert">{error}</p>}
    <div className="journal-buttons journal-form-actions">
      <button type="button" className="secondary" disabled={pending || presenter.isBlocked} onClick={onClose}>Cancel</button>
      <button type="button" disabled={!dirty || pending || presenter.isBlocked} onClick={() => { void save(); }}>Save changes</button>
    </div>
  </section>;
}
