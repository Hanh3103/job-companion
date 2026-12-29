import { useState, type JSX } from 'react';
import { weekNoteFields } from '../../../../shared/contracts/journal';
import { addJournalDays, journalMonday, todayDate } from '../../../../shared/contracts/journalCalendar';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { suggestedPosition, type ResultDraft } from '../models/journalDrafts';
import { Confirmation, JournalCard, JournalField, JournalHistory } from './JournalControls';
import { Icon } from '../../../components/ui/Icon';
import { JournalSourceSummary } from './JournalSourceSummary';

export function JournalWeek({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.week.input;
  const [removing, setRemoving] = useState<string | null>(null);
  function updateResult(draftKey: string, change: Partial<ResultDraft>): void {
    presenter.editWeek({ ...input, results: input.results.map(result => result.draftKey === draftKey ? { ...result, ...change } : result) });
  }
  function addResult(): void {
    if (input.results.length >= 3) return;
    presenter.editWeek({ ...input, results: [...input.results, { id: null, draftKey: crypto.randomUUID(), action: '', impact: '', proof: '', date: '', position: undefined, starred: false }] });
  }
  function remove(draftKey: string): void {
    presenter.editWeek({ ...input, results: input.results.filter(result => result.draftKey !== draftKey) });
    setRemoving(null);
  }
  return <div className="journal-stack journal-week">
    <JournalCard title="Weekly recap" hint="about 10 minutes" metadata={<span className="journal-position-badge"><Icon name="badge" size={14} />{input.position === undefined ? 'Set position in Year' : input.position?.title ?? 'Unassigned'}</span>} actions={<>
      <button type="button" onClick={() => { void presenter.save('week'); }}><Icon name="save" /> Save week</button>
    </>}>
      <details className="journal-context-controls"><summary>Change week</summary><div className="journal-grid journal-grid-two"><JournalField label="Choose week (normalized to Monday)" type="date" value={input.monday} onChange={value => { if (value) presenter.navigate('week', value); }} />
        <div className="journal-position-picker"><span className="journal-muted">Position is managed in Year.</span><button type="button" className="secondary" onClick={() => presenter.setTab('review')}>Manage in Year</button></div></div>
        <div className="journal-buttons journal-date-navigation"><button type="button" className="secondary" onClick={() => presenter.navigate('week', addJournalDays(input.monday, -7))}>Previous week</button>
<button type="button" className="secondary" onClick={() => presenter.navigate('week', addJournalDays(input.monday, 7))}>Next week</button>
<button type="button" className="secondary" onClick={() => presenter.navigate('week', journalMonday(todayDate()))}>This week</button></div></details>
      {input.position === undefined && <p className="journal-muted" role="status">Choose this week's position in the Year tab before saving. <button type="button" className="secondary" onClick={() => presenter.setTab('review')}>Open Year</button></p>}
    </JournalCard>
    <JournalCard title="Draft week from daily entries" hint="Summarize your daily notes into top results and promotion-ready proof.">
      <JournalSourceSummary kind="week" from={input.monday} to={addJournalDays(input.monday, 6)} refresh={presenter.refresh}
        onOpenJournal={() => presenter.navigate('day', todayDate() >= input.monday && todayDate() <= addJournalDays(input.monday, 6) ? todayDate() : input.monday)} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Top results">
      <div className="journal-row"><div className="journal-buttons"><h2>Top results</h2><span className="journal-pill" aria-live="polite">{input.results.length} / 3 max</span></div>
        <button type="button" className="secondary" disabled={input.results.length >= 3} aria-describedby="journal-results-cap" onClick={addResult}>+ Add result manually</button></div>
      <small id="journal-results-cap" className="journal-muted">Up to three results per week. Stars mark candidates only; they do not add anything to a review.</small>
      {!input.results.length && <p className="journal-empty">No top results added yet. Click "+ Add result manually".</p>}
      {input.results.map((result, index) => <article className="journal-card journal-result-card" key={result.draftKey}>
        <div className="journal-row"><h3 className="journal-accent">Result {index + 1}</h3><div className="journal-buttons journal-compact-actions">
          <button type="button" className="secondary journal-result-star" aria-pressed={result.starred} onClick={() => updateResult(result.draftKey, { starred: !result.starred })}><Icon name="star" size={16} className={result.starred ? 'journal-filled-star' : ''} /> In year-end summary</button>
          <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove result ' + (index + 1)} onClick={() => {
            if (result.action || result.impact || result.proof) setRemoving(result.draftKey); else remove(result.draftKey);
          }}><Icon name="trash" size={16} /></button></div></div>
        <div className="journal-grid journal-grid-three">
          <JournalField path={'results.' + index + '.action'} label="What I did" value={result.action} required placeholder="Action or project delivered..." autoFocus={result.id === null && index === input.results.length - 1} onChange={action => updateResult(result.draftKey, { action })} />
          <JournalField path={'results.' + index + '.impact'} label="What changed" value={result.impact} placeholder="Measurable outcome or impact..." onChange={impact => updateResult(result.draftKey, { impact })} />
          <JournalField path={'results.' + index + '.proof'} label="Proof" value={result.proof} placeholder="PR link, metric, or doc..." onChange={proof => updateResult(result.draftKey, { proof })} />
        </div>
        <div className="journal-grid journal-grid-two journal-evidence-context"><JournalField path={'results.' + index + '.date'} label="Evidence date" type="date" required value={result.date} onChange={date => updateResult(result.draftKey, { date, position: suggestedPosition(presenter.timeline.positions, date) })} />
          <div className="journal-position-picker"><span className="journal-position-badge"><Icon name="badge" size={14} />{result.position === undefined ? 'Set position in Year' : result.position?.title ?? 'Unassigned'}</span><button type="button" className="secondary" aria-label={'Manage position for result ' + (index + 1) + ' in Year'} onClick={() => presenter.setTab('review')}>Manage in Year</button></div></div>
        <small className="journal-muted">Evidence must be dated {input.monday} – {addJournalDays(input.monday, 6)}. Manual entry.</small>
      </article>)}
    </section>
    <JournalCard title="Weekly notes & growth"><div className="journal-grid journal-grid-two">{weekNoteFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder}
      path={'notes.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={input.notes[key]} onChange={value => presenter.editWeek({ ...input, notes: { ...input.notes, [key]: value } })} />)}</div></JournalCard>
    <JournalHistory kind="week" before={input.monday} immediate={addJournalDays(input.monday, -7)} refresh={presenter.refresh} onOpen={key => presenter.navigate('week', key)} />
      {removing && <Confirmation title="Remove result?" confirmLabel="Remove result" onCancel={() => setRemoving(null)} onConfirm={() => remove(removing)}><p>This stages removal from the recap. Save week to persist the change. Daily entries are not deleted.</p></Confirmation>}
  </div>;
}
