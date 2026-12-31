import { useState, type JSX } from 'react';
import { positionInputSchema, type PositionInput } from '../../../../shared/contracts/journal';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { Icon, type IconName } from '../../../components/ui/Icon';
import { JournalField } from './JournalControls';
import type { JournalTab } from '../models/journalDrafts';

const tabLabels: Record<JournalTab, string> = { review: 'Year', week: 'Week', day: 'Day' };

export function JournalOnboarding({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const [input, setInput] = useState<PositionInput>({ title: '', start: '', targetRole: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function save(): Promise<void> {
    const validation = positionInputSchema.safeParse(input);
    if (!validation.success) {
      setError('Please enter both a position title and start date.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const preview = await journalClient.previewPosition({ input: validation.data, closeId: null, expectedRevision: presenter.timeline.revision });
      if (!preview.ok) {
        setError(preview.message);
        if (preview.code === 'CONFLICT') await presenter.reloadTimeline();
        return;
      }
      const result = await presenter.mutate(
        async () => journalClient.confirmPosition({ token: preview.data.token, operationId: crypto.randomUUID() }),
        undefined,
        undefined,
        null,
        () => { void presenter.reloadTimeline(); },
      );
      if (!result) return;
    } catch {
      setError('Could not save the position. Please try again.');
    } finally {
      setPending(false);
    }
  }

  const rows: { icon: IconName; label: string }[] = [
    { icon: 'star', label: 'Top achievements' },
    { icon: 'calendar', label: 'Weekly snapshots' },
    { icon: 'calendarToday', label: 'Daily work log' },
  ];

  return <div className="journal-onboarding">
    <section className="journal-card journal-gate-card" aria-label="Add your first position">
      <p className="journal-gate-step">Step 1 · Required</p>
      <h2>Add your first position to start logging</h2>
      <p className="journal-muted">Every daily entry, weekly snapshot, and year-end achievement must go with a position so all notes stay linked to the right role and dates.</p>
      <div className="journal-grid journal-grid-three journal-gate-summary">
        <div className="journal-inset">
          <h3>Day notes</h3>
          <p className="journal-muted">Each daily entry automatically attaches to the position active on that date.</p>
        </div>
        <div className="journal-inset">
          <h3>Weekly recaps</h3>
          <p className="journal-muted">Snapshots and growth notes are grouped under your role for that week.</p>
        </div>
        <div className="journal-inset">
          <h3>Year-end summary</h3>
          <p className="journal-muted">Filter top achievements by position and review window when preparing for promotion.</p>
        </div>
      </div>

      <div className="journal-inset journal-stack" aria-label="Create your first position">
        <h3>Create your first position</h3>
        <div className="journal-grid journal-grid-three">
          <JournalField label="Position title" required limit={200} value={input.title} placeholder="e.g. Software Engineer II" onChange={title => { setInput({ ...input, title }); setError(''); }} />
          <JournalField label="Start date" type="date" required value={input.start} onChange={start => { setInput({ ...input, start }); setError(''); }} />
          <JournalField label="Target next role" limit={200} value={input.targetRole} placeholder="e.g. Senior Software Engineer" onChange={targetRole => { setInput({ ...input, targetRole }); setError(''); }} />
        </div>
        {error && <p role="alert" className="journal-required">{error}</p>}
        <div className="journal-buttons">
          <button type="button" disabled={pending} onClick={() => { void save(); }}>{pending ? 'Saving…' : 'Save position & unlock journal'}</button>
        </div>
      </div>
    </section>

    <section className="journal-card journal-locked-preview" aria-label="Locked workspace preview">
      <div className="journal-row">
        <div>
          <h2>Journal workspace locked until a position is added</h2>
          <p className="journal-muted">Create your first position to start logging achievements.</p>
        </div>
        <span className="journal-pill">Viewing: {tabLabels[presenter.tab]}</span>
      </div>
      <div className="journal-stack">
        {rows.map(row => <div className="journal-inset journal-row journal-locked-row" key={row.label}>
          <div className="journal-buttons"><Icon name={row.icon} size={16} /><span>{row.label}</span></div>
          <div className="journal-buttons"><span className="journal-muted">Requires a position</span><button type="button" className="secondary" disabled><Icon name="lock" size={14} />Locked</button></div>
        </div>)}
      </div>
    </section>
  </div>;
}
