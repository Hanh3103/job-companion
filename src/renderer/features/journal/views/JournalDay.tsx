import { useEffect, useRef, useState, type JSX } from 'react';
import type { JournalDay as SavedDay } from '../../../../shared/contracts/journal';
import { addJournalDays, journalMonday, journalWeekday, todayDate } from '../../../../shared/contracts/journalCalendar';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { resolveDayPosition } from '../models/journalDrafts';
import { Confirmation, JournalCard, JournalField, formatJournalDate, formatJournalMonthDay, formatJournalWeekday } from './JournalControls';
import { Icon } from '../../../components/ui/Icon';

function weekRangeLabel(monday: string): string {
  const end = addJournalDays(monday, 6);
  if (monday.slice(0, 4) === end.slice(0, 4)) {
    return formatJournalMonthDay(monday) + ' â€“ ' + formatJournalMonthDay(end) + ', ' + monday.slice(0, 4);
  }
  return formatJournalMonthDay(monday) + ', ' + monday.slice(0, 4) + ' â€“ ' + formatJournalMonthDay(end) + ', ' + end.slice(0, 4);
}

export function JournalDay({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const { day } = presenter;
  const input = day.input;
  const position = resolveDayPosition(input.position, input.date, presenter.timeline.positions);
  const today = todayDate();
  const monday = journalMonday(input.date);
  const currentMonday = journalMonday(today);
  const previousMonday = addJournalDays(currentMonday, -7);
  const nextWeekDisabled = monday >= currentMonday;
  const weekHeading = monday === currentMonday
    ? 'This week'
    : monday === previousMonday
      ? 'Last week (' + weekRangeLabel(monday) + ')'
      : 'Week of ' + formatJournalMonthDay(monday) + ', ' + monday.slice(0, 4);
  const isWeekend = [0, 6].includes(journalWeekday(input.date));
  const [records, setRecords] = useState<SavedDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [deleting, setDeleting] = useState<SavedDay | null>(null);
  const heldBeforeDelete = useRef<typeof day | null>(null);
  function openEntry(date: string): void {
    if (date === input.date) document.querySelector<HTMLTextAreaElement>('[data-journal-path="done"]')?.focus();
    else presenter.navigate('day', date);
  }
  useEffect(() => {
    let active = true;
    setLoading(true);
    setRecords([]);
    setError('');
    void journalClient.list({ kind: 'day', before: '', from: monday, to: addJournalDays(monday, 6), purpose: 'window', offset: 0 }).then(result => {
      if (!active) return;
      if (!result.ok) { setError(result.message); return; }
      setRecords((result.data.records as SavedDay[]).filter(record => record.key >= monday));
    }).catch(() => { if (active) setError('Could not load this week. Retry reading saved entries.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [monday, presenter.refresh, retry]);
  const days = Array.from({ length: 7 }, (_, index) => addJournalDays(monday, index));
  const weekdayCount = records.filter(record => days.slice(0, 5).includes(record.key) && Boolean(record.input?.done.trim())).length;
  function restoreHeldDraft(): void {
    if (heldBeforeDelete.current) presenter.setDay(heldBeforeDelete.current);
    heldBeforeDelete.current = null;
    presenter.setDeletionHold(null);
  }
  async function loadDeleteTarget(date: string): Promise<void> {
    presenter.setExternalBusy(true);
    try {
      const result = await journalClient.get({ kind: 'day', key: date });
      if (!result.ok) { restoreHeldDraft(); presenter.setError(result.message); return; }
      const canonical = result.data as SavedDay | null;
      if (!canonical?.input) { restoreHeldDraft(); presenter.setError('That entry is no longer saved. Refresh the journal before deleting.'); return; }
      setDeleting(canonical);
    } catch { restoreHeldDraft(); presenter.setError('Could not read the entry to confirm deletion. No deletion was requested.'); }
    finally { presenter.setExternalBusy(false); }
  }
  function requestDelete(record: SavedDay): void {
    if (record.key === day.key) presenter.protect('day', choice => {
      if (choice === 'discard') { heldBeforeDelete.current = day; presenter.setDeletionHold(day); }
      void loadDeleteTarget(record.key);
    });
    else void loadDeleteTarget(record.key);
  }
  async function confirmDelete(): Promise<void> {
    if (!deleting) return;
    const request = { operationId: crypto.randomUUID(), date: deleting.key, expectedRevision: deleting.revision };
    await presenter.mutate(() => journalClient.deleteDay(request), undefined, request.operationId, request.date, () => {
      heldBeforeDelete.current = null;
      presenter.setDeletionHold(null);
      setDeleting(null);
      requestAnimationFrame(() => document.getElementById('journal-write-' + request.date)?.focus());
    });
  }
  return <div className="journal-stack journal-day">
    <JournalCard title="Daily journal" hint="optional, about 1 minute"
      leadingMetadata={<>
        <span className="journal-date-badge journal-mono">{formatJournalDate(input.date)}</span>
        <span className="journal-week-switcher" role="group" aria-label="Switch week">
          <button type="button" className="secondary" aria-label="Previous week" onClick={() => presenter.navigate('day', addJournalDays(input.date, -7))}>
            <Icon name="chevronRight" size={14} className="journal-flip-icon" /> Prev week
          </button>
          <button type="button" className="secondary" aria-label="Next week" disabled={nextWeekDisabled} onClick={() => presenter.navigate('day', addJournalDays(input.date, 7))}>
            Next week <Icon name="chevronRight" size={14} />
          </button>
        </span>
      </>}
      secondaryMetadata={<span className="journal-position-badge" title={!input.position && position ? 'Inherited from Year position timeline' : undefined}><Icon name="badge" size={14} />{position?.title ?? 'No position'}</span>}>
    </JournalCard>
    <form noValidate className="journal-card journal-day-form" aria-label="Daily journal entry" onSubmit={event => { event.preventDefault(); void presenter.save('day'); }}>
      <JournalField label="What did I get done today?" value={input.done} required rows={3} limit={8000}
        placeholder="Shipped a fix, unblocked a teammate, led a design review..." onChange={done => presenter.editDay({ ...input, done })} />
      <div className="journal-grid journal-grid-two">
        <JournalField label="Proof or feedback (optional)" value={input.proof} placeholder="PR link, metric, or shout-out..." onChange={proof => presenter.editDay({ ...input, proof })} />
        <JournalField label="Blocker (optional)" value={input.blocker} placeholder="Waiting on review, unclear spec, environment issue..." onChange={blocker => presenter.editDay({ ...input, blocker })} />
      </div>
      <div className="journal-row"><small className="journal-muted">Editing {formatJournalDate(input.date)}{input.date === today ? ' (Today)' : ''}</small>
        <div className="journal-buttons">{isWeekend && day.revision > 0 && records.some(record => record.key === day.key && Boolean(record.input?.done.trim())) && <button type="button" className="danger secondary" onClick={() => {
          const record = records.find(record => record.key === day.key && Boolean(record.input?.done.trim()));
          if (record) requestDelete(record);
        }}>Delete {input.date}</button>}
          <button type="submit"><Icon name="save" /> {input.date === today ? 'Save today' : 'Save entry'}</button>
        </div>
      </div>
    </form>
    <section className="journal-stack journal-section" aria-label={weekHeading + ' entries'}>
      <div className="journal-row"><div className="journal-buttons"><h2>{weekHeading}</h2>
        {!loading && !error && <span className="journal-pill">{weekdayCount} / 5 days logged</span>}
      </div><small className="journal-muted">Monday to Friday Â· Used to draft your weekly recap</small></div>
      {loading && <p role="status">Loading saved entriesâ€¦</p>}
      {error && <p role="alert">{error} <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry</button></p>}
      <div className="journal-day-list">{!loading && !error && days.slice(0, 5).map(date => {
        const record = records.find(record => record.key === date);
        const saved = record?.input;
        const savedPosition = resolveDayPosition(saved?.position, date, presenter.timeline.positions);
        const hasEntry = Boolean(saved?.done.trim());
        const promotionPoint = Boolean(saved?.promotionPoint);
        return <article className={'journal-day-row' + (date === input.date ? ' journal-selected' : '')} aria-current={date === input.date ? 'true' : undefined} key={date}>
          <div className="journal-prose"><div className="journal-buttons"><strong>{formatJournalWeekday(date)}</strong><span className="journal-mono">{formatJournalMonthDay(date)}</span>
            {date === today && <span className="journal-pill journal-success">Today</span>}
            {hasEntry && <span className="journal-position-badge" title={!saved?.position && savedPosition ? 'Inherited from Year position timeline' : undefined}><Icon name="badge" size={14} />{savedPosition?.title ?? 'No position'}</span>}
          </div>{hasEntry ? <><p>{saved?.done}</p><div className="journal-entry-meta">{saved?.proof && <span>Proof: {saved.proof}</span>}{saved?.blocker && <span className="journal-blocker">Blocker: {saved.blocker}</span>}</div></> : <p><em>Not written yet</em></p>}</div>
          <div className="journal-buttons journal-compact-actions"><button id={'journal-write-' + date} type="button" className="secondary" aria-label={(hasEntry ? 'Edit' : 'Write') + ' entry for ' + date} onClick={() => openEntry(date)}><Icon name="edit" size={15} /> {hasEntry ? 'Edit' : 'Write'}</button>
            <button type="button" className="secondary journal-promotion-toggle" aria-pressed={promotionPoint} aria-label={'Promotion point for ' + date} onClick={() => { void presenter.toggleDayPromotion(date); }}><Icon name="star" size={15} className={promotionPoint ? 'journal-filled-star' : ''} /> Promotion point</button>
            {record && hasEntry && <button type="button" className="danger secondary" onClick={() => requestDelete(record)} aria-label={'Delete entry for ' + date}><Icon name="trash" size={15} /> Delete</button>}</div>
        </article>;
      })}</div>
    </section>
    {deleting && <Confirmation title={'Delete entry for ' + deleting.key + '?'} confirmLabel="Delete entry" isBusy={presenter.isBusy}
      onCancel={() => {
        if (presenter.uncertain && !presenter.uncertain.canCancel) return;
        if (presenter.uncertain?.canCancel) presenter.cancelUncommitted();
        if (heldBeforeDelete.current) presenter.setDay(heldBeforeDelete.current);
        heldBeforeDelete.current = null;
        presenter.setDeletionHold(null);
        setDeleting(null);
      }} onConfirm={() => { if (!presenter.uncertain) void confirmDelete(); }}>
      {presenter.error && <p role="alert">{presenter.error}</p>}
      {presenter.uncertain ? <button type="button" disabled={presenter.isBusy} onClick={() => { void presenter.reconcile(); }}>{presenter.uncertain.label}</button>
        : <button type="button" className="secondary" disabled={presenter.isBusy} onClick={() => { void loadDeleteTarget(deleting.key); }}>Refresh entry for confirmation</button>}
      <div className="journal-prose"><p>{deleting.input?.done}</p>
        <p>Position: {resolveDayPosition(deleting.input?.position, deleting.key, presenter.timeline.positions)?.title ?? 'No position'}</p>
        <p>{deleting.input?.promotionPoint ? 'â˜… Promotion point' : 'â˜† Not starred'}</p>
        {deleting.input?.proof && <p>Proof: {deleting.input.proof}</p>}
        {deleting.input?.blocker && <p>Blocker: {deleting.input.blocker}</p>}
      </div><p>Only this saved entry for {deleting.key} at the confirmed revision will be deleted. Weekly recaps and reviews will not change.</p>
    </Confirmation>}
  </div>;
}

