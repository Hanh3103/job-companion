import { useEffect, useRef, useState, type JSX } from 'react';
import type { JournalDay, JournalSources } from '../../../../shared/contracts/journal';
import { addJournalDays, isCivilDate } from '../../../../shared/contracts/journalCalendar';
import { Icon } from '../../../components/ui/Icon';
import { journalClient } from '../journalClient';
import { draftWeekPoints, type DraftSnapshotPoint } from '../models/journalDrafts';
import { Confirmation, formatJournalMonthDay, formatJournalWeekday } from './JournalControls';

type DraftState = 'has-data' | 'no-data' | 'loading' | 'ready' | 'error';

function sourceLabel(point: DraftSnapshotPoint): string {
  const day = formatJournalWeekday(point.date) + ', ' + formatJournalMonthDay(point.date);
  return day + ' · ' + (point.position?.title ?? 'No position');
}

export function JournalWeekDraft({ monday, refresh, positions, onOpenJournal, onUseDraft }: {
  monday: string;
  refresh: number;
  positions: import('../../../../shared/contracts/journal').JournalPosition[];
  onOpenJournal: () => void;
  onUseDraft: (points: DraftSnapshotPoint[]) => void;
}): JSX.Element {
  const [sources, setSources] = useState<JournalSources | null>(null);
  const [readError, setReadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [isGenerating, setGenerating] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [draft, setDraft] = useState<DraftSnapshotPoint[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const usingDraft = useRef(false);
  const generation = useRef(0);
  const valid = isCivilDate(monday);

  useEffect(() => {
    let active = true;
    setSources(null);
    setReadError('');
    if (!valid) return () => { active = false; };
    void journalClient.sources({ kind: 'week', monday }).then(result => {
      if (!active) return;
      if (!result.ok) {
        setReadError(result.message);
        return;
      }
      setSources(result.data);
    }).catch(() => {
      if (active) setReadError('Could not read eligible saved sources. Retry reading sources.');
    });
    return () => { active = false; };
  }, [monday, refresh, retry, valid]);

  useEffect(() => {
    generation.current += 1;
    setGenerating(false);
    setDraft(null);
    setDraftError('');
    setEditing(false);
    setDiscarding(false);
  }, [monday, refresh, positions]);

  useEffect(() => () => { generation.current += 1; }, []);

  const actualState: DraftState = readError ? 'error' : !sources ? 'loading' : sources.records > 0 ? 'has-data' : 'no-data';
  const state: DraftState = isGenerating ? 'loading' : draftError ? 'error' : draft ? 'ready' : actualState;
  const errorMessage = draftError || readError || 'The draft could not be created. Try again.';
  const count = sources?.records ?? 0;
  const invalidDraft = Boolean(draft?.some(point => !point.action.trim()));

  async function generateDraft(): Promise<void> {
    if (isGenerating) return;
    const current = generation.current;
    setGenerating(true);
    setDraftError('');
    try {
      const result = await journalClient.list({
        kind: 'day',
        before: '',
        from: monday,
        to: addJournalDays(monday, 6),
        purpose: 'window',
        offset: 0,
      });
      if (generation.current !== current) return;
      if (!result.ok) throw new Error(result.message);
      const end = addJournalDays(monday, 6);
      const records = (result.data.records as JournalDay[]).filter(record => record.key >= monday && record.key <= end);
      setDraft(draftWeekPoints(records, positions));
      setEditing(false);
    } catch (failure) {
      if (generation.current !== current) return;
      setDraft(null);
      setDraftError(failure instanceof Error ? failure.message : 'Could not read saved daily entries for this week.');
    } finally {
      if (generation.current === current) setGenerating(false);
    }
  }

  function retryAction(): void {
    if (draftError) {
      void generateDraft();
      return;
    }
    if (readError || !sources || sources.records === 0) {
      setRetry(value => value + 1);
      return;
    }
    void generateDraft();
  }

  function updatePoint(sourceKey: string, change: Partial<DraftSnapshotPoint>): void {
    setDraft(points => points?.map(point => point.sourceKey === sourceKey ? { ...point, ...change } : point) ?? null);
  }

  function discardDraft(): void {
    setDraft(null);
    setDraftError('');
    setEditing(false);
    setDiscarding(false);
  }

  function useDraft(): void {
    if (!draft || usingDraft.current || draft.some(point => !point.action.trim())) return;
    usingDraft.current = true;
    try {
      onUseDraft(draft);
      setDraft(null);
      setDraftError('');
      setEditing(false);
    } finally {
      usingDraft.current = false;
    }
  }

  return <div className="journal-week-draft">
    {state === 'loading' && <div className="journal-inset journal-draft-loading" role="status">
      <span className="journal-spinner" aria-hidden="true" />
      <span>Drafting weekly recap from your daily entries...</span>
    </div>}
    {state === 'no-data' && <div className="journal-empty journal-draft-empty">
      <p>Nothing to summarize yet. Add your own below.</p>
      <button type="button" className="secondary" onClick={onOpenJournal}><Icon name="edit" size={16} />Open journal (optional)</button>
    </div>}
    {state === 'has-data' && <div className="journal-row journal-source-actions">
      <div className="journal-source-inventory" role="status">
        <p title="Counts include saved revisions only; unsaved edits are not included.">{count} daily {count === 1 ? 'entry' : 'entries'} ready to summarize.</p>
      </div>
      <div className="journal-buttons journal-compact-actions">
        <button type="button" className="secondary" onClick={onOpenJournal}><Icon name="edit" size={16} />Open journal (optional)</button>
        <button type="button" disabled={isGenerating} onClick={() => { void generateDraft(); }}><Icon name="sparkles" />{isGenerating ? 'Drafting…' : 'Draft'}</button>
      </div>
    </div>}
    {state === 'error' && <div className="journal-draft-error" role="alert">
      <Icon name="error" size={18} />
      <div>
        <strong>Couldn't create a draft</strong>
        <p>{errorMessage}</p>
      </div>
      <button type="button" className="secondary" onClick={retryAction}><Icon name="refresh" size={16} />Retry</button>
    </div>}
    {state === 'ready' && <div className="journal-draft-ready">
      <div className="journal-row journal-draft-notice">
        <span className="journal-pill journal-warning"><Icon name="factCheck" size={14} />Check before saving</span>
        <p className="journal-muted">Adds to your existing entries without overwriting them.</p>
      </div>
      {!draft?.length && <p className="journal-empty">No saved daily entries to draft from yet.</p>}
      {Boolean(draft?.length) && <div className="journal-draft-points">
        {draft!.map((point, index) => <article className="journal-draft-point" key={point.sourceKey}>
          <div className="journal-draft-point-head">
            <h3>{editing ? 'Point ' + (index + 1) : point.action || 'Untitled point'}</h3>
            <span className="journal-draft-source" title="Source">Source: {sourceLabel(point)}</span>
          </div>
          {editing ? <div className="journal-grid journal-grid-three">
            <label className="journal-field">
              <span>What I did</span>
              <input aria-label="Edit drafted result" value={point.action} maxLength={1000} placeholder="Action or project delivered..." onChange={event => updatePoint(point.sourceKey, { action: event.target.value })} />
            </label>
            <label className="journal-field">
              <span>What changed</span>
              <input aria-label="Edit drafted impact" value={point.impact} maxLength={1000} placeholder="Measurable outcome or impact..." onChange={event => updatePoint(point.sourceKey, { impact: event.target.value })} />
            </label>
            <label className="journal-field">
              <span>Proof</span>
              <input aria-label="Edit drafted proof" value={point.proof} maxLength={1000} placeholder="PR link, metric, or doc..." onChange={event => updatePoint(point.sourceKey, { proof: event.target.value })} />
            </label>
          </div> : <>
            <p><strong>What changed:</strong> {point.impact}</p>
            <p><strong>Proof:</strong> <span className="journal-mono">{point.proof}</span></p>
          </>}
        </article>)}
      </div>}
      {editing && invalidDraft && <p className="journal-required" role="alert">Each drafted point needs What I did before using the draft.</p>}
      <div className="journal-row journal-draft-footer">
        <div className="journal-buttons">
          <button type="button" className="secondary" onClick={() => setDiscarding(true)}>Discard</button>
          <button type="button" className="secondary" onClick={() => setEditing(value => !value)}>{editing ? 'Done editing' : 'Edit first'}</button>
          <button type="button" disabled={invalidDraft || !draft?.length} onClick={useDraft}><Icon name="addTask" size={16} />Use draft</button>
        </div>
      </div>
    </div>}
    {discarding && <Confirmation title="Discard draft?" confirmLabel="Discard draft" onCancel={() => setDiscarding(false)} onConfirm={discardDraft}>
      <p>This draft has not been added to Snapshots. Discard it?</p>
    </Confirmation>}
  </div>;
}
