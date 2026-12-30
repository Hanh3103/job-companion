import { useState, type JSX } from 'react';
import { weekNoteFields } from '../../../../shared/contracts/journal';
import { addJournalDays, journalMonday, todayDate } from '../../../../shared/contracts/journalCalendar';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { appendDraftPoints, type DraftSnapshotPoint, type ResultDraft } from '../models/journalDrafts';
import { Confirmation, JournalCard, JournalField, formatJournalWeekRange } from './JournalControls';
import { Icon } from '../../../components/ui/Icon';
import { JournalWeekDraft } from './JournalWeekDraft';

export function JournalWeek({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.week.input;
  const [removing, setRemoving] = useState<string | null>(null);
  const today = todayDate();
  const currentMonday = journalMonday(today);
  const nextWeekDisabled = input.monday >= currentMonday;
  const targetDay = today >= input.monday && today <= addJournalDays(input.monday, 6) ? today : input.monday;

  function updateResult(draftKey: string, change: Partial<ResultDraft>): void {
    presenter.editWeek({ ...input, results: input.results.map(result => result.draftKey === draftKey ? { ...result, ...change } : result) });
  }

  function addResult(): void {
    // New weekly evidence uses the first day covered by the Year-selected role.
    const end = addJournalDays(input.monday, 6);
    const role = input.position && presenter.timeline.positions.find(role => role.id === input.position?.id && role.start <= end && (role.end === null || role.end >= input.monday));
    const date = role && role.start > input.monday ? role.start : input.monday;
    const position = input.position === null ? null : role ? input.position : undefined;
    presenter.editWeek({ ...input, results: [...input.results, { id: null, draftKey: crypto.randomUUID(), action: '', impact: '', proof: '', date, position, starred: false }] });
  }

  function remove(draftKey: string): void {
    presenter.editWeek({ ...input, results: input.results.filter(result => result.draftKey !== draftKey) });
    setRemoving(null);
  }

  function useDraft(points: DraftSnapshotPoint[]): void {
    presenter.editWeek(appendDraftPoints(presenter.week.input, points));
  }

  return <div className="journal-stack journal-week">
    <JournalCard title="Weekly recap" hint="about 10 minutes"
      leadingMetadata={<>
        <span className="journal-pill journal-mono journal-week-range">{formatJournalWeekRange(input.monday)}</span>
        <span className="journal-week-switcher" role="group" aria-label="Switch week">
          <button type="button" className="secondary" aria-label="Previous week" onClick={() => presenter.navigate('week', addJournalDays(input.monday, -7))}>
            <Icon name="chevronRight" size={14} className="journal-flip-icon" /> Prev week
          </button>
          <button type="button" className="secondary" aria-label="Next week" disabled={nextWeekDisabled} onClick={() => presenter.navigate('week', addJournalDays(input.monday, 7))}>
            Next week <Icon name="chevronRight" size={14} />
          </button>
        </span>
      </>}
      secondaryMetadata={<span className="journal-position-badge"><Icon name="badge" size={14} />{input.position === undefined ? 'Set position in Year' : input.position?.title ?? 'Unassigned'}</span>}
      actions={<button type="button" onClick={() => { void presenter.save('week'); }}><Icon name="save" /> Save week</button>}>
    </JournalCard>
    <JournalCard title="Draft week from daily entries" hint="Summarize your daily notes into top results and promotion-ready proof.">
      <JournalWeekDraft monday={input.monday} refresh={presenter.refresh} onOpenJournal={() => presenter.navigate('day', targetDay)} onUseDraft={useDraft} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Snapshots">
      <div className="journal-row"><div className="journal-buttons"><h2>Snapshots</h2><span className="journal-pill" aria-live="polite">{input.results.length} {input.results.length === 1 ? 'snapshot' : 'snapshots'}</span></div>
        <button type="button" className="secondary" onClick={addResult}>+ Add snapshot</button></div>
      {!input.results.length && <p className="journal-empty">No snapshots added yet. Draft from daily entries or click "+ Add snapshot".</p>}
      {input.results.map((result, index) => <article className="journal-card journal-result-card" key={result.draftKey}>
        <div className="journal-row"><h3 className="journal-accent">Snapshot {index + 1}</h3><div className="journal-buttons journal-compact-actions">
          <button type="button" className="secondary journal-result-star" aria-pressed={result.starred} onClick={() => updateResult(result.draftKey, { starred: !result.starred })}><Icon name="star" size={16} className={result.starred ? 'journal-filled-star' : ''} /> In year-end summary</button>
          <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove snapshot ' + (index + 1)} onClick={() => {
            if (result.action || result.impact || result.proof) setRemoving(result.draftKey); else remove(result.draftKey);
          }}><Icon name="trash" size={16} /></button></div></div>
        <div className="journal-grid journal-grid-three">
          <JournalField path={'results.' + index + '.action'} label="What I did" value={result.action} placeholder="Action or project delivered..." autoFocus={result.id === null && index === input.results.length - 1} onChange={action => updateResult(result.draftKey, { action })} />
          <JournalField path={'results.' + index + '.impact'} label="What changed" value={result.impact} placeholder="Measurable outcome or impact..." onChange={impact => updateResult(result.draftKey, { impact })} />
          <JournalField path={'results.' + index + '.proof'} label="Proof" value={result.proof} placeholder="PR link, metric, or doc..." onChange={proof => updateResult(result.draftKey, { proof })} />
        </div>
        </article>)}
    </section>
    <JournalCard title="Weekly notes & growth"><div className="journal-grid journal-grid-two">{weekNoteFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder}
      path={'notes.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={input.notes[key]} onChange={value => presenter.editWeek({ ...input, notes: { ...input.notes, [key]: value } })} />)}</div></JournalCard>
      {removing && <Confirmation title="Remove snapshot?" confirmLabel="Remove snapshot" onCancel={() => setRemoving(null)} onConfirm={() => remove(removing)}><p>This stages removal from the recap. Save week to persist the change. Daily entries are not deleted.</p></Confirmation>}
  </div>;
}
