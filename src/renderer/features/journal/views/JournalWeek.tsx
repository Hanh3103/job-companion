import { useState, type JSX } from 'react';
import { weekNoteFields } from '../../../../shared/contracts/journal';
import { addJournalDays, todayDate } from '../../../../shared/contracts/journalCalendar';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import type { ResultDraft } from '../models/journalDrafts';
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
  return <div className="journal-stack journal-week">
    <JournalCard title="Weekly recap" hint="about 10 minutes" metadata={<span className="journal-position-badge"><Icon name="badge" size={14} />{input.position === undefined ? 'Set position in Year' : input.position?.title ?? 'Unassigned'}</span>} actions={<>
      <button type="button" onClick={() => { void presenter.save('week'); }}><Icon name="save" /> Save week</button>
    </>}>
      </JournalCard>
    <JournalCard title="Draft week from daily entries" hint="Summarize your daily notes into top results and promotion-ready proof.">
      <JournalSourceSummary kind="week" from={input.monday} to={addJournalDays(input.monday, 6)} refresh={presenter.refresh}
        onOpenJournal={() => presenter.navigate('day', todayDate() >= input.monday && todayDate() <= addJournalDays(input.monday, 6) ? todayDate() : input.monday)} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Top results">
      <div className="journal-row"><div className="journal-buttons"><h2>Top results</h2><span className="journal-pill" aria-live="polite">{input.results.length} / 3 max</span></div>
        <button type="button" className="secondary" disabled={input.results.length >= 3} aria-describedby="journal-results-cap" onClick={addResult}>+ Add result manually</button></div>
      <small id="journal-results-cap" className="journal-visually-hidden">Up to three results per week. Stars mark candidates only; they do not add anything to a review.</small>
      {!input.results.length && <p className="journal-empty">No top results added yet. Click "+ Add result manually".</p>}
      {input.results.map((result, index) => <article className="journal-card journal-result-card" key={result.draftKey}>
        <div className="journal-row"><h3 className="journal-accent">Result {index + 1}</h3><div className="journal-buttons journal-compact-actions">
          <button type="button" className="secondary journal-result-star" aria-pressed={result.starred} onClick={() => updateResult(result.draftKey, { starred: !result.starred })}><Icon name="star" size={16} className={result.starred ? 'journal-filled-star' : ''} /> In year-end summary</button>
          <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove result ' + (index + 1)} onClick={() => {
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
    <JournalHistory kind="week" before={input.monday} immediate={addJournalDays(input.monday, -7)} refresh={presenter.refresh} onOpen={key => presenter.navigate('week', key)} />
      {removing && <Confirmation title="Remove result?" confirmLabel="Remove result" onCancel={() => setRemoving(null)} onConfirm={() => remove(removing)}><p>This stages removal from the recap. Save week to persist the change. Daily entries are not deleted.</p></Confirmation>}
  </div>;
}
