import { useEffect, useRef, useState, type JSX } from 'react';
import type { JournalPosition, JournalSources, JournalWeek } from '../../../../shared/contracts/journal';
import { isJournalDate, journalMonday } from '../../../../shared/contracts/journalCalendar';
import { Icon } from '../../../components/ui/Icon';
import { journalClient } from '../journalClient';
import { draftYearAchievements, type DraftAchievementPoint } from '../models/journalDrafts';

type DraftState = 'has-data' | 'no-data' | 'loading' | 'ready' | 'error';
type DraftGroup = { key: string; title: string; range: string; points: { point: DraftAchievementPoint; index: number }[] };

function groupDraftPoints(points: DraftAchievementPoint[], positions: JournalPosition[]): DraftGroup[] {
  const groups: DraftGroup[] = [];
  points.forEach((point, index) => {
    const key = point.position?.id ?? 'unassigned';
    let group = groups.find(item => item.key === key);
    if (!group) {
      const position = point.position?.id ? positions.find(item => item.id === point.position?.id) : undefined;
      group = {
        key,
        title: point.position?.title ?? 'No position',
        range: position ? position.start + ' – ' + (position.end ?? 'Present') : '',
        points: [],
      };
      groups.push(group);
    }
    group.points.push({ point, index });
  });
  return groups;
}

async function readSavedWeeks(from: string, to: string): Promise<JournalWeek[]> {
  const records: JournalWeek[] = [];
  let offset = 0;
  for (;;) {
    const result = await journalClient.list({
      kind: 'week',
      before: '',
      from: journalMonday(from),
      to,
      purpose: 'window',
      offset,
    });
    if (!result.ok) throw new Error(result.message);
    const page = result.data.records as JournalWeek[];
    records.push(...page);
    if (!result.data.hasMore || !page.length) return records;
    offset += page.length;
  }
}

export function JournalYearDraft({ from, to, filter, refresh, positions, capacity, onUseDraft }: {
  from: string;
  to: string;
  filter: string;
  refresh: number;
  positions: JournalPosition[];
  capacity: number;
  onUseDraft: (points: DraftAchievementPoint[]) => void;
}): JSX.Element {
  const [sources, setSources] = useState<JournalSources | null>(null);
  const [readError, setReadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [isGenerating, setGenerating] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [draft, setDraft] = useState<DraftAchievementPoint[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState(false);
  const usingDraft = useRef(false);
  const generation = useRef(0);
  const valid = isJournalDate(from) && isJournalDate(to) && from <= to;

  useEffect(() => {
    let active = true;
    setSources(null);
    setReadError('');
    if (!valid) return () => { active = false; };
    void journalClient.sources({ kind: 'review', from, to, filter }).then(result => {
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
  }, [from, to, filter, refresh, retry, valid, positions]);

  useEffect(() => {
    generation.current += 1;
    setGenerating(false);
    setDraft(null);
    setSelected(new Set());
    setDraftError('');
    setEditing(false);
  }, [from, to, filter, refresh, positions]);

  useEffect(() => () => { generation.current += 1; }, []);

  const actualState: DraftState = readError ? 'error' : !sources ? 'loading' : sources.records > 0 ? 'has-data' : 'no-data';
  const state: DraftState = isGenerating ? 'loading' : draftError ? 'error' : draft ? 'ready' : actualState;
  const errorMessage = draftError || readError || 'The draft could not be created. Try again.';
  const count = sources?.records ?? 0;
  const groups = groupDraftPoints(draft ?? [], positions);
  const hasCapacity = capacity === Number.POSITIVE_INFINITY || capacity > 0;
  const selectedPoints = (draft ?? []).filter(point => selected.has(point.sourceKey));
  const selectedCount = selectedPoints.length;
  const invalidSelected = selectedPoints.some(point => !point.achievement.trim());

  async function generateDraft(): Promise<void> {
    if (isGenerating || !valid) return;
    const current = generation.current;
    setGenerating(true);
    setDraftError('');
    try {
      const records = await readSavedWeeks(from, to);
      if (generation.current !== current) return;
      const points = draftYearAchievements(records, { from, to, filter, positions });
      setDraft(points);
      setSelected(new Set(points.map(point => point.sourceKey)));
      setEditing(false);
    } catch (failure) {
      if (generation.current !== current) return;
      setDraft(null);
      setDraftError(failure instanceof Error ? failure.message : 'Could not read saved weekly recaps for this review window.');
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

  function updatePoint(sourceKey: string, change: Partial<DraftAchievementPoint>): void {
    setDraft(points => points?.map(point => point.sourceKey === sourceKey ? { ...point, ...change } : point) ?? null);
  }

  function discardDraft(): void {
    setDraft(null);
    setSelected(new Set());
    setDraftError('');
    setEditing(false);
  }

  function useDraft(): void {
    if (!draft || usingDraft.current || !hasCapacity) return;
    const points = draft.filter(point => selected.has(point.sourceKey));
    if (points.length === 0 || points.some(point => !point.achievement.trim())) return;
    usingDraft.current = true;
    try {
      onUseDraft(points);
      setDraft(null);
      setSelected(new Set());
      setDraftError('');
      setEditing(false);
    } finally {
      usingDraft.current = false;
    }
  }

  if (!valid) {
    return <div className="journal-year-draft">
      <div className="journal-empty journal-draft-empty">
        <p>Choose a valid review window to draft from weekly recaps.</p>
      </div>
    </div>;
  }

  return <div className="journal-year-draft">
    {state === 'loading' && <div className="journal-inset journal-draft-loading" role="status">
      <span className="journal-spinner" aria-hidden="true" />
      <span>Drafting year-end summary from your weekly recaps...</span>
    </div>}
    {state === 'no-data' && <div className="journal-empty journal-draft-empty">
      <p>Nothing to summarize yet. Add your own below.</p>
    </div>}
    {state === 'has-data' && <div className="journal-row journal-source-actions">
      <div className="journal-source-inventory" role="status">
        <p title="Counts include saved revisions only; unsaved edits are not included.">{count} weekly {count === 1 ? 'recap' : 'recaps'} available to summarize.</p>
      </div>
      <div className="journal-buttons journal-compact-actions">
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
        <div className="journal-buttons">
          <span className="journal-pill journal-warning"><Icon name="factCheck" size={14} />Check before saving</span>
          <p className="journal-muted">Adds to your existing entries without overwriting them.</p>
        </div>
        <span className="journal-muted" aria-live="polite">{selectedCount} of {draft?.length ?? 0} selected</span>
      </div>
      {Boolean(draft?.length) && <div className="journal-draft-groups">
        {groups.map(group => <section className="journal-draft-group" key={group.key} aria-label={'Draft achievements for ' + group.title}>
          <div className="journal-draft-group-head">
            <h3 className="journal-accent">{group.title}</h3>
            {group.range && <span className="journal-mono">{group.range}</span>}
          </div>
          <div className="journal-draft-points">
            {group.points.map(({ point, index }) => <article className={'journal-draft-point' + (selected.has(point.sourceKey) ? ' journal-draft-point-selected' : ' journal-draft-point-unselected')} key={point.sourceKey}>
              <div className="journal-draft-point-head">
                <div className="journal-draft-point-title">
                  <input
                    type="checkbox"
                    className="journal-draft-select"
                    checked={selected.has(point.sourceKey)}
                    aria-label={'Select drafted achievement ' + (index + 1)}
                    onChange={event => {
                      const checked = event.target.checked;
                      setSelected(current => {
                        const next = new Set(current);
                        if (checked) next.add(point.sourceKey);
                        else next.delete(point.sourceKey);
                        return next;
                      });
                    }}
                  />
                  <h3>{editing ? 'Point ' + (index + 1) : point.achievement || 'Untitled achievement'}</h3>
                </div>
                <span className="journal-draft-source">Starred week {point.sourceWeek}</span>
              </div>
              {editing ? <div className="journal-grid journal-grid-three">
                <label className="journal-field">
                  <span>Achievement</span>
                  <input aria-label="Edit drafted achievement" value={point.achievement} maxLength={1000} placeholder="Key outcome delivered..." onChange={event => updatePoint(point.sourceKey, { achievement: event.target.value })} />
                </label>
                <label className="journal-field">
                  <span>Impact and proof</span>
                  <input aria-label="Edit drafted impact and proof" value={point.impact} maxLength={1000} placeholder="Metrics, PRs, or stakeholder quotes..." onChange={event => updatePoint(point.sourceKey, { impact: event.target.value })} />
                </label>
                <label className="journal-field">
                  <span>Next-level skill</span>
                  <input aria-label="Edit drafted next-level skill" value={point.skill} maxLength={1000} placeholder="e.g. System architecture, Mentorship..." onChange={event => updatePoint(point.sourceKey, { skill: event.target.value })} />
                </label>
              </div> : <>
                <p><strong>Impact &amp; proof:</strong> {point.impact}</p>
                <p><strong className="journal-accent">Next-level skill:</strong> {point.skill}</p>
              </>}
            </article>)}
          </div>
        </section>)}
      </div>}
      <div className="journal-row journal-draft-footer">
        <div className="journal-buttons">
          <button type="button" className="secondary" onClick={discardDraft}>Discard</button>
          <button type="button" className="secondary" onClick={() => setEditing(value => !value)}>{editing ? 'Done editing' : 'Edit first'}</button>
          <button type="button" disabled={selectedCount === 0 || invalidSelected || !hasCapacity} onClick={useDraft}><Icon name="addTask" size={16} />Use selected ({selectedCount})</button>
        </div>
      </div>
    </div>}
  </div>;
}
