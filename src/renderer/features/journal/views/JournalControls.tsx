import { createPortal } from 'react-dom';
import { createContext, useContext, useEffect, useId, useRef, useState, type JSX, type ReactNode } from 'react';
import type { JournalAssignment, JournalKind, JournalPosition, JournalReview, JournalDay, JournalWeek } from '../../../../shared/contracts/journal';
import { journalWeekday, addJournalDays, isCivilDate } from '../../../../shared/contracts/journalCalendar';
import { Modal } from '../../../components/ui/Modal';
import { Icon } from '../../../components/ui/Icon';
import { journalClient } from '../journalClient';

export function formatJournalDate(value: string): string {
  if (!isCivilDate(value)) return value;
  return new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'));
}

export const JournalValidationContext = createContext<Record<string, string>>({});
const fieldPaths: Record<string, string> = {
  'What did I get done today?': 'done', 'Proof or feedback (optional)': 'proof', 'Blocker (optional)': 'blocker',
  'Current role': 'currentRole', 'Role I am asking for': 'targetRole', From: 'from', To: 'to',
};

export function JournalField({ label, value, onChange, placeholder = '', rows, limit = 1000, required = false, type = 'text', autoFocus = false, wide = false, path }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; rows?: number;
  limit?: number; required?: boolean; type?: 'text' | 'date'; autoFocus?: boolean; wide?: boolean; path?: string;
}): JSX.Element {
  const id = useId();
  const count = Array.from(value).length;
  const errors = useContext(JournalValidationContext);
  const fieldPath = path ?? fieldPaths[label];
  const error = fieldPath ? errors[fieldPath] : undefined;
  const invalid = Boolean(error) || count > limit;
  const describedBy = [type !== 'date' ? id + '-limit' : '', error ? id + '-error' : ''].filter(Boolean).join(' ') || undefined;
  return <label className={'journal-field' + (wide ? ' journal-span' : '')}>
    <span>{label}{required && <span aria-hidden="true" className="journal-required"> *</span>}</span>
    {rows ? <textarea id={id} rows={rows} value={value} required={required} placeholder={placeholder} autoFocus={autoFocus}
      data-journal-path={fieldPath} aria-invalid={invalid || undefined} aria-describedby={describedBy} onChange={event => onChange(event.target.value)} />
      : <input id={id} type={type} value={value} required={required} placeholder={placeholder} autoFocus={autoFocus}
        min={type === 'date' ? '0100-01-01' : undefined} max={type === 'date' ? '9998-12-31' : undefined}
        data-journal-path={fieldPath} aria-invalid={invalid || undefined} aria-describedby={describedBy} onChange={event => onChange(event.target.value)} />}
    {error && <small id={id + '-error'} className="journal-required">{error}</small>}
    {type !== 'date' && <small id={id + '-limit'} className={count > limit ? 'journal-required' : 'journal-muted'}>{count} / {limit} characters</small>}
  </label>;
}

export function PositionPicker({ label, positions, from, to = from, value, onChange, path }: {
  label: string; positions: JournalPosition[]; from: string; to?: string;
  value: JournalAssignment | undefined; onChange: (value: JournalAssignment | undefined) => void; path?: string;
}): JSX.Element {
  const id = useId();
  const errors = useContext(JournalValidationContext);
  const error = path ? errors[path] : undefined;
  const active = positions.filter(position => position.start <= to && (position.end === null || position.end >= from));
  const missing = value && !active.some(position => position.id === value.id);
  const currentPosition = value ? active.find(position => position.id === value.id) : undefined;
  const changedTitle = value && currentPosition && value.title !== currentPosition.title;
  const overlaps = active.some((first, index) => active.slice(index + 1).some(second =>
    Math.max(first.start.localeCompare(second.end ?? '9999-12-31'), second.start.localeCompare(first.end ?? '9999-12-31')) <= 0
    && first.start <= to && second.start <= to && (first.end ?? to) >= from && (second.end ?? to) >= from));
  return <div className="journal-position-picker">
    <label>{label}<select data-journal-path={path} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? id : undefined} value={value === undefined ? '' : value === null ? 'unassigned' : value.id}
      onChange={event => {
        if (!event.target.value) onChange(undefined);
        else if (event.target.value === 'unassigned') onChange(null);
        else {
          const position = positions.find(item => item.id === event.target.value);
          if (position) onChange({ id: position.id, title: position.title });
        }
      }}>
      <option value="">Choose position…</option>
      <option value="unassigned">Unassigned</option>
      {active.map(position => <option key={position.id} value={position.id}>{value && value.id === position.id && value.title !== position.title ? value.title + ' (saved title; now ' + position.title + ')' : position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
      {missing && <option value={value.id}>{value.title} (saved attribution)</option>}
    </select>{error && <small id={id} className="journal-required">{error}</small>}</label>
    {overlaps && <span className="journal-pill journal-warning">Overlap — pick one</span>}
    {!overlaps && active.length > 1 && <small className="journal-muted">Several positions intersect this period. Choose one or Unassigned.</small>}
    {currentPosition && changedTitle && <small className="journal-muted">This entry keeps its saved title. <button type="button" className="secondary" onClick={() => onChange({ id: currentPosition.id, title: currentPosition.title })}>Use current title</button></small>}
      {missing && <small className="journal-muted">Saved attribution is outside this date's current timeline. It will not change unless you explicitly choose another position.</small>}
  </div>;
}

export function JournalCard({ title, children, actions, hint, metadata }: { title: string; children?: ReactNode; actions?: ReactNode; hint?: string; metadata?: ReactNode }): JSX.Element {
  const titleCard = ['Daily journal', 'Weekly recap', 'Year-end summary'].includes(title);
  const assistant = title.startsWith('Draft ');
  return <section className={'journal-card' + (titleCard ? ' journal-title-card' : '') + (assistant ? ' journal-assistant' : '')}>
    <div className="journal-row"><div className="journal-title-copy"><div className="journal-card-title"><h2>{assistant && <Icon name="sparkles" />} {title}</h2>{metadata}
      {titleCard && hint && <span className="journal-pill journal-time-hint">{hint}</span>}</div>
      {!titleCard && hint && <p className="journal-muted journal-card-hint">{hint}</p>}
    </div>{actions && <div className="journal-buttons journal-header-actions">{actions}</div>}</div>{children}
  </section>;
}

export function Confirmation({ title, children, onConfirm, onCancel, isBusy = false, confirmLabel = 'Confirm' }: {
  title: string; children: ReactNode; onConfirm: () => void; onCancel: () => void; isBusy?: boolean; confirmLabel?: string;
}): JSX.Element {
  const content = <Modal title={title} onCancel={() => { if (!isBusy) onCancel(); }}>
    {children}<div className="actions"><button type="button" className="secondary" disabled={isBusy} onClick={onCancel}>Cancel</button>
      <button type="button" disabled={isBusy} onClick={onConfirm}>{confirmLabel}</button></div>
  </Modal>;
  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}

type HistoryRecord = JournalDay | JournalWeek | JournalReview;
export function JournalHistory({ kind, before, immediate, refresh, onOpen, excludeKey = '' }: {
  kind: JournalKind; before: string; immediate?: string; refresh: number; onOpen: (key: string) => void; excludeKey?: string;
}): JSX.Element {
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [primary, setPrimary] = useState<HistoryRecord | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setMore] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showOlder, setShowOlder] = useState(false);
  const [full, setFull] = useState(false);
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  const title = kind === 'day' ? 'Previous entry' : kind === 'week' ? 'Last week' : 'Last year';
  const older = kind === 'day' ? 'days' : kind === 'week' ? 'weeks' : 'years';
  useEffect(() => {
    const current = ++generation.current;
    setLoading(true);
    setError('');
    setRecords([]);
    setPrimary(null);
    setOffset(0);
    setFull(false);
    async function load(): Promise<void> {
      try {
        let offset = 0;
        let gathered: HistoryRecord[] = [];
        let hasMore = false;
        do {
          const result = await journalClient.list({ kind, before: kind === 'week' && immediate ? immediate : before, offset, purpose: 'history', excludeKey });
          if (!result.ok) throw new Error(result.message);
          offset += result.data.records.length;
          hasMore = result.data.hasMore;
          gathered = [...gathered, ...result.data.records.filter(record => kind !== 'day' || ![0, 6].includes(journalWeekday(record.key)))];
        } while (kind === 'day' && !gathered.length && hasMore);
        let primary: HistoryRecord | null = gathered[0] ?? null;
        if (kind === 'week' && immediate) {
          const result = await journalClient.get({ kind, key: immediate });
          if (!result.ok) throw new Error(result.message);
          primary = result.data;
        }
        if (generation.current !== current) return;
        setRecords(gathered);
        setPrimary(primary);
        setOffset(offset);
        setMore(hasMore);
      } catch (failure) {
        if (generation.current === current) setError(failure instanceof Error ? failure.message : 'Could not read saved history.');
      } finally {
        if (generation.current === current) setLoading(false);
      }
    }
    if (before) void load();
    else setLoading(false);
    return () => { generation.current += 1; };
  }, [kind, before, immediate, refresh, retry, excludeKey]);

  async function loadMore(): Promise<void> {
    if (isLoading) return;
    const current = generation.current;
    setLoading(true);
    try {
      const result = await journalClient.list({ kind, before: kind === 'week' && immediate ? immediate : before, offset, purpose: 'history', excludeKey });
      if (!result.ok) throw new Error(result.message);
      if (current !== generation.current) return;
      setRecords(previous => [...previous, ...result.data.records.filter(record => kind !== 'day' || ![0, 6].includes(journalWeekday(record.key)))]);
      setOffset(value => value + result.data.records.length);
      setMore(result.data.hasMore);
    } catch (failure) { if (current === generation.current) setError(failure instanceof Error ? failure.message : 'Could not load older history.'); }
    finally { if (current === generation.current) setLoading(false); }
  }
  return <section className="journal-card journal-history">
    <details open><summary>{title}{primary?.input && <span className="journal-mono"> · {historyLabel(kind, primary)}</span>}</summary>
      {isLoading && !records.length && <p role="status">Loading saved history…</p>}
      {error && <p role="alert">{error} <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry history</button></p>}
      {!isLoading && !error && !primary?.input && <p className="journal-inset">{before ? 'Nothing saved yet' : 'Enter a valid review range to view earlier summaries.'}</p>}
      {!error && primary?.input && <div className="journal-inset">
        <HistoryContent kind={kind} record={primary} full={full} />
        {kind === 'review' ? <button type="button" className="secondary" onClick={() => setFull(value => !value)}>{full ? 'Hide full summary' : 'View full summary'}</button>
          : <button type="button" className="secondary" onClick={() => onOpen(primary.key)}>Edit {primary.key}</button>}
      </div>}
      {(records.some(record => record.key !== primary?.key) || hasMore) && <button type="button" className="secondary" onClick={() => setShowOlder(value => !value)}>{showOlder ? 'Hide older ' : 'Older '}{older}</button>}
      {showOlder && <div className="journal-history-older">{records.filter(record => record.key !== primary?.key).map(record => <details key={record.key}>
        <summary>{historyLabel(kind, record)}</summary>
        <HistoryContent kind={kind} record={record} full={kind === 'review'} />
        {kind !== 'review' && <button type="button" className="secondary" onClick={() => onOpen(record.key)}>Edit {record.key}</button>}
      </details>)}{hasMore && <button type="button" className="secondary" disabled={isLoading} onClick={() => { void loadMore(); }}>Load more older {older}</button>}</div>}
    </details>
  </section>;
}

function historyLabel(kind: JournalKind, record: HistoryRecord): string {
  if (kind === 'review') {
    const input = (record as JournalReview).input;
    return input ? input.from + ' – ' + input.to + ([input.currentRole, input.targetRole].filter(Boolean).length ? ' · ' + [input.currentRole, input.targetRole].filter(Boolean).join(' → ') : '') : record.key;
  }
  return kind === 'week' ? record.key + ' – ' + addJournalDays(record.key, 6) : record.key;
}

export function HistoryContent({ kind, record, full = true }: { kind: JournalKind; record: HistoryRecord; full?: boolean }): JSX.Element {
  if (!record.input) return <p>Nothing saved yet</p>;
  if (kind === 'day') {
    const input = (record as JournalDay).input!;
    return <div className="journal-prose"><span className="journal-pill">{input.promotionPoint ? '★ Promotion point' : '☆ Not starred'}</span>
      <span className="journal-pill">{input.position?.title ?? 'Unassigned'}</span><p>{input.done}</p>
      {input.proof && <p>Proof: {input.proof}</p>}{input.blocker && <p className="journal-required">Blocker: {input.blocker}</p>}</div>;
  }
  if (kind === 'week') {
    const input = (record as JournalWeek).input!;
    return <div className="journal-prose">{input.results.filter(result => result.starred).map(result => <p key={result.id}>★ {result.action}{result.impact && ' · ' + result.impact}</p>)}
      {!input.results.some(result => result.starred) && <p>No starred results.</p>}
      <p><strong>Planned focus: </strong>{input.notes.nextFocus || 'No focus recorded.'}</p></div>;
  }
  const input = (record as JournalReview).input!;
  return <div className="journal-prose"><p>{[input.currentRole, input.targetRole].filter(Boolean).join(' → ')}</p>
    <h3>Top achievements</h3>{input.achievements.filter(item => item.date >= input.from && item.date <= input.to).map(item => <div key={item.id}>
      <p><strong>{item.achievement}</strong> · {item.date} · {item.position?.title ?? 'Unassigned'}</p>{full && <><p>{item.impact}</p><p>{item.skill}</p></>}
    </div>)}<p><strong>Goals recorded for the next period: </strong>{input.reflections.nextGoals || 'No goals recorded.'}</p>
    {full && <><h3>Promotion readiness &amp; reflections</h3>{Object.entries(input.reflections).map(([key, value]) => value && <p key={key}><strong>{reviewLabels[key] ?? key}: </strong>{value}</p>)}
      <h3>Meeting talking points</h3>{Object.entries(input.talking).map(([key, value]) => value && <p key={key}><strong>{reviewLabels[key] ?? key}: </strong>{value}</p>)}</>}
  </div>;
}
const reviewLabels: Record<string, string> = { previousGoals: 'Goals from last review', nextResponsibilities: 'Responsibilities at the next level', feedback: 'Feedback from others', improving: 'Area I am improving', nextGoals: 'Goals for next year', open: 'Open', evidence: 'Evidence', ask: 'Ask', ifNotYet: 'If not yet', close: 'Close' };

export function ReviewPicker({ onSelect, onCancel }: { onSelect: (key: string) => void; onCancel: () => void }): JSX.Element {
  const [records, setRecords] = useState<JournalReview[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function load(): Promise<void> {
    if (lock.current) return;
    lock.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await journalClient.list({ kind: 'review', before: '', offset });
      if (!result.ok) throw new Error(result.message);
      setRecords(previous => [...previous, ...result.data.records as JournalReview[]]);
      setOffset(value => value + result.data.records.length);
      setMore(result.data.hasMore);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not load saved summaries.'); }
    finally { lock.current = false; setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  return <Modal title="Load summary" onCancel={onCancel}>
    {error && <p role="alert">{error}</p>}
    {!loading && !error && !records.length && <p>Nothing saved yet</p>}
    <div className="journal-stack">{records.map(record => <button type="button" className="secondary" key={record.key} onClick={() => onSelect(record.key)}>{historyLabel('review', record)} · Updated {record.updatedAt.slice(0, 10)}</button>)}</div>
    <div className="actions">{hasMore && <button type="button" disabled={loading} className="secondary" onClick={() => { void load(); }}>{loading ? 'Loading…' : 'Load more'}</button>}
      <button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
  </Modal>;
}
