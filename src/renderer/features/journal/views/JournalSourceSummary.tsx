import { useEffect, useState, type JSX } from 'react';
import type { JournalSources } from '../../../../shared/contracts/journal';
import { isCivilDate } from '../../../../shared/contracts/journalCalendar';
import { journalClient } from '../journalClient';

export function JournalSourceSummary({ kind, from, to, filter = 'all', refresh }: {
  kind: 'week' | 'review'; from: string; to: string; filter?: string; refresh: number;
}): JSX.Element {
  const [sources, setSources] = useState<JournalSources | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const valid = isCivilDate(from) && isCivilDate(to) && from <= to;
  useEffect(() => {
    let active = true;
    setSources(null);
    setError('');
    if (!valid) return () => { active = false; };
    const request = kind === 'week' ? { kind: 'week' as const, monday: from }
      : { kind: 'review' as const, from, to, filter };
    void journalClient.sources(request).then(result => {
      if (!active) return;
      if (!result.ok) { setError(result.message); return; }
      setSources(result.data);
    }).catch(() => { if (active) setError('Could not read eligible saved sources. Retry reading sources.'); });
    return () => { active = false; };
  }, [kind, from, to, filter, refresh, retry, valid]);
  return <div className="journal-inset journal-stack">
    <p>AI journal drafting is not available in this increment. Manual entry and local saving remain available. No journal content is sent to a provider.</p>
    {!valid ? <p>Choose a valid date range to count saved sources.</p> : error ? <p role="alert">{error} <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry source counts</button></p>
      : sources ? <div role="status">
        {kind === 'week' ? <p>{sources.records} saved daily entries · {sources.weekdays} weekday entries · {sources.weekends} weekend entries.</p>
          : <p>{sources.records} saved weekly recaps · {sources.items} eligible starred results in this review window and position filter.</p>}
        {!sources.items && <p>Nothing to summarize yet. Add your own below.</p>}
        <small>Counts use saved revisions only. Unsaved edits are not included.</small>
      </div> : <p role="status">Reading eligible saved sources…</p>}
  </div>;
}
