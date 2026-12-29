import { useEffect, useId, useState, type JSX } from 'react';
import type { JournalSources } from '../../../../shared/contracts/journal';
import { isCivilDate } from '../../../../shared/contracts/journalCalendar';
import { Icon } from '../../../components/ui/Icon';
import { journalClient } from '../journalClient';

export function JournalSourceSummary({ kind, from, to, filter = 'all', refresh, onOpenJournal }: {
  kind: 'week' | 'review'; from: string; to: string; filter?: string; refresh: number; onOpenJournal?: () => void;
}): JSX.Element {
  const unavailableId = useId();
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
  return <div className="journal-source-summary">
    <div className="journal-row journal-source-actions"><div className="journal-source-inventory" role="status">
      {!valid ? <p>Choose a valid date range to count saved sources.</p> : error ? <p role="alert">{error} <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry source counts</button></p>
        : sources ? <p title="Counts include saved revisions only; unsaved edits are not included.">{!sources.records ? (kind === 'week' ? 'No daily entries yet.' : 'No weekly recaps yet.') : kind === 'week' ? sources.records + ' daily ' + (sources.records === 1 ? 'entry' : 'entries') + ' ready to summarize.' : sources.records + ' weekly ' + (sources.records === 1 ? 'recap' : 'recaps') + ' · ' + sources.items + ' starred results.'} <span className="journal-muted">AI drafting unavailable.</span></p>
          : <p>Reading eligible saved sources…</p>}
    </div><div className="journal-buttons journal-compact-actions">{onOpenJournal && <button type="button" className="secondary" onClick={onOpenJournal}><Icon name="edit" size={16} />Open journal (optional)</button>}<button type="button" disabled title="AI drafting is not connected" aria-describedby={unavailableId}><Icon name="sparkles" /> Draft {kind === 'week' ? 'week' : 'year'}</button></div></div>
    <p className="journal-source-unavailable journal-visually-hidden" id={unavailableId}>AI drafting is unavailable. No content is sent to a provider.</p>
    
  </div>;
}
