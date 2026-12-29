import { useEffect, useState, type JSX } from 'react';
import {
  reflectionFields, talkingFields,
  type JournalAssignment, type ReviewInput,
} from '../../../../shared/contracts/journal';
import { addJournalDays, isJournalDate, journalMonday, todayDate } from '../../../../shared/contracts/journalCalendar';
import { Icon } from '../../../components/ui/Icon';
import type { AchievementDraft } from '../models/journalDrafts';
import { isDirty, suggestedPosition } from '../models/journalDrafts';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { Confirmation, JournalCard, JournalField, JournalHistory, PositionPicker, ReviewPicker } from './JournalControls';
import { JournalPositions } from './JournalPositions';
import { JournalPositionEdit } from './JournalPositionEdit';
import { JournalSourceSummary } from './JournalSourceSummary';

export function JournalReview({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.review.input;
  const [filter, setFilter] = useState('all');
  const [notesScope, setNotesScope] = useState('review-wide');
  const [showPositions, setShowPositions] = useState(false);
  const [editingPositionId, setEditingPositionId] = useState<string | null>(null);
  const [showLoad, setShowLoad] = useState(false);
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState('');
  const [position, setPosition] = useState<JournalAssignment | undefined>(undefined);
  const [addError, setAddError] = useState('');
  const [reveal, setReveal] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  useEffect(() => {
    setFilter('all');
    setNotesScope('review-wide');
    setAdding(false);
    setDate('');
    setPosition(undefined);
    setShowPositions(false);
    setEditingPositionId(null);
    setAddError('');
  }, [presenter.reviewEpoch]);
  const validRange = isJournalDate(input.from) && isJournalDate(input.to) && input.from <= input.to;
  const positions = presenter.timeline.positions.filter(position => validRange && position.start <= input.to && (position.end === null || position.end >= input.from));
  const capturedPositions = [...input.achievements.flatMap(item => item.position ? [item.position] : []), ...(input.positionSections ?? []).flatMap(section => section.position ? [section.position] : [])];
  const savedNotePositions = (input.positionSections ?? []).flatMap(section => section.position ? [section.position] : []);
  const notePositions = [...positions, ...savedNotePositions.filter(position => !positions.some(item => item.id === position.id))].filter((position, index, values) => values.findIndex(item => item.id === position.id) === index);
  const notesScopeIsAvailable = notesScope === 'review-wide' || notesScope === 'unassigned' || notePositions.some(position => position.id === notesScope);
  useEffect(() => { if (!notesScopeIsAvailable) setNotesScope('review-wide'); }, [notesScopeIsAvailable]);
  const scopedSection = input.positionSections?.find(section => (section.position?.id ?? 'unassigned') === notesScope);
  const scopePath = 'positionSections.' + (scopedSection ? input.positionSections!.indexOf(scopedSection) : (input.positionSections?.length ?? 0));
  const shownReflections = notesScope === 'review-wide' ? input.reflections : scopedSection?.reflections ?? { previousGoals: '', nextResponsibilities: '', feedback: '', improving: '', nextGoals: '' };
  const shownTalking = notesScope === 'review-wide' ? input.talking : scopedSection?.talking ?? { open: '', evidence: '', ask: '', ifNotYet: '', close: '' };
  function savePositionNotes(reflections: ReviewInput['reflections'], talking: ReviewInput['talking']): void {
    const selected = notesScope === 'unassigned' ? null : scopedSection?.position ?? notePositions.find(position => position.id === notesScope);
    if (selected === undefined) return;
    const section = { position: selected === null ? null : { id: selected.id, title: selected.title }, reflections, talking };
    const old = input.positionSections ?? [];
    presenter.editReview({ ...input, positionSections: scopedSection ? old.map(item => item === scopedSection ? section : item) : [...old, section] });
  }
  const knownFilter = filter === 'all' || filter === 'unassigned' || positions.some(position => position.id === filter) || capturedPositions.some(position => position.id === filter);
  const selectedRole = positions.find(position => position.id === filter);
  const savedAchievements = (JSON.parse(presenter.review.baseline) as { achievements: AchievementDraft[] }).achievements;
  function changedOutsideWindow(item: AchievementDraft): boolean {
    const saved = savedAchievements.find(previous => previous.draftKey === item.draftKey);
    return (!validRange || item.date < input.from || item.date > input.to) && (!saved || saved.date !== item.date);
  }
  const visible = input.achievements.filter((item, index) => Object.keys(presenter.fieldErrors ?? {}).some(path => path.startsWith('achievements.' + index + '.')) || !isJournalDate(item.date) || item.position === undefined || changedOutsideWindow(item) || (validRange && item.date >= input.from && item.date <= input.to
    && (filter === 'all' || (filter === 'unassigned' ? item.position === null : item.position?.id === filter))));


  function editAchievement(draftKey: string, change: Partial<AchievementDraft>): void {
    presenter.editReview({ ...input, achievements: input.achievements.map(item => item.draftKey === draftKey ? { ...item, ...change } : item) });
  }
  function beginAdd(): void {
    setDate('');
    setPosition(undefined);
    setAddError('');
    setAdding(true);
  }
  function finishAdd(revealFilter = false): void {
    if (!validRange || !isJournalDate(date) || date < input.from || date > input.to || position === undefined) {
      setAddError('Choose an evidence date within the review window and confirm a position or Unassigned.');
      return;
    }
    if (input.achievements.length >= 5) { setAddError('All five review slots are occupied, including hidden achievements.'); return; }
    const hidden = filter !== 'all' && (filter === 'unassigned' ? position !== null : position?.id !== filter);
    if (hidden && !revealFilter) { setReveal(true); return; }
    if (revealFilter) setFilter('all');
    const achievement: AchievementDraft = { id: null, draftKey: crypto.randomUUID(), date, position, achievement: '', impact: '', skill: '' };
    presenter.editReview({ ...input, achievements: [...input.achievements, achievement] });
    setAdding(false);
    setReveal(false);
  }
  function remove(draftKey: string): void {
    presenter.editReview({ ...input, achievements: input.achievements.filter(item => item.draftKey !== draftKey) });
    setRemoving(null);
  }
  function setReflection(key: keyof ReviewInput['reflections'], value: string): void {
    if (notesScope === 'review-wide') presenter.editReview({ ...input, reflections: { ...input.reflections, [key]: value } });
    else savePositionNotes({ ...shownReflections, [key]: value }, shownTalking);
  }
  function setTalking(key: keyof ReviewInput['talking'], value: string): void {
    if (notesScope === 'review-wide') presenter.editReview({ ...input, talking: { ...input.talking, [key]: value } });
    else savePositionNotes(shownReflections, { ...shownTalking, [key]: value });
  }
  return <div className="journal-stack journal-year">
    <section className="journal-card journal-title-card journal-review-title" aria-label="Year-end summary header">
        <div className="journal-row"><div className="journal-title-copy"><h2>Year-end summary</h2>
          <div className="journal-role-progression" aria-label="Review role progression">
            <span className={'journal-role-badge' + (!input.currentRole ? ' journal-muted' : '')}>{selectedRole?.title || input.currentRole || 'Current role'}</span>
            <span className="journal-accent" aria-hidden="true">→</span>
            <span className={'journal-role-badge journal-accent' + (!input.targetRole ? ' journal-muted' : '')}>{selectedRole ? selectedRole.targetRole || 'Target role not set' : input.targetRole || 'Role I am asking for'}</span>
            <span className="journal-role-hint"><Icon name="lock" size={14} /> Managed in Review period and position</span>
          </div>
        </div></div>
      </section>
    <JournalCard title="Review period and position" hint="Custom review window (any start and end date). Each entry keeps its saved position attribution."
      actions={<button type="button" className="secondary" disabled={showPositions || editingPositionId !== null} onClick={() => setShowPositions(true)}>+ New position</button>}>
      <div className="journal-grid journal-grid-three">
        <JournalField label="From" type="date" value={input.from} onChange={from => presenter.editReview({ ...input, from })} />
        <JournalField label="To" type="date" value={input.to} onChange={to => presenter.editReview({ ...input, to })} />
        <label>Show<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All positions</option><option value="unassigned">Unassigned</option>
          {positions.map(position => <option key={position.id} value={position.id}>{position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
          {capturedPositions.filter((position, index, values) => !positions.some(item => item.id === position.id) && values.findIndex(item => item.id === position.id) === index).map(position => <option key={position.id} value={position.id}>{position.title} (saved attribution)</option>)}
          {!knownFilter && <option value={filter}>Position outside current window</option>}
        </select></label>
      </div>
      {!validRange && <p className="journal-required" role="alert">This summary has an invalid saved period. Reload a saved summary or start a new summary. Existing achievements are retained.</p>}
      <div className="journal-position-chips" aria-label="Position filters">
          <button type="button" className="secondary journal-chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All positions</button>
          {positions.map(position => <div className={'journal-position-chip' + (filter === position.id ? ' journal-active' : '')} key={position.id}>
            <button type="button" className="journal-chip-filter" aria-pressed={filter === position.id} onClick={() => setFilter(filter === position.id ? 'all' : position.id)}>{position.title} <span className="journal-mono">{position.start} – {position.end ?? 'Present'}</span></button>
            <button type="button" className="journal-chip-edit" aria-label={'Adjust ' + position.title} title="Adjust position" disabled={showPositions || editingPositionId !== null} onClick={() => setEditingPositionId(position.id)}><Icon name="edit" size={16} /></button>
          </div>)}
          <button type="button" className="secondary journal-chip" aria-pressed={filter === 'unassigned'} onClick={() => setFilter('unassigned')}>Unassigned</button>
        </div>
        <details className="journal-summary-settings"><summary>Summary settings</summary><div className="journal-stack">
          <div className="journal-row"><small className="journal-muted">{presenter.review.key ? 'Editing saved summary' : 'New unsaved summary'} · {isDirty(presenter.review) ? 'Unsaved changes' : 'No unsaved changes'}</small><div className="journal-buttons"><button type="button" className="secondary" onClick={presenter.startReview}>New summary</button><button type="button" className="secondary" onClick={() => setShowLoad(true)}>Load summary</button><button type="button" onClick={() => { void presenter.save('review'); }}><Icon name="save" /> Save summary</button></div></div>
          <div className="journal-grid journal-grid-two journal-review-roles">
          <JournalField label="Current role" limit={200} value={input.currentRole} placeholder="Current role" onChange={currentRole => presenter.editReview({ ...input, currentRole })} />
          <JournalField label="Role I am asking for" limit={200} value={input.targetRole} placeholder="Role I am asking for" onChange={targetRole => presenter.editReview({ ...input, targetRole })} />
        </div><small className="journal-muted">Review roles are independent of your position timeline. Editing a position does not rewrite this summary.</small>
        
          {presenter.timeline.positions.length > 0 && <label className="journal-manage-positions">Adjust a saved position <span className="journal-muted">(all dates)</span><select value={editingPositionId ?? ''} disabled={showPositions || editingPositionId !== null} onChange={event => { if (event.target.value) setEditingPositionId(event.target.value); }}>
          <option value="">Choose saved position…</option>{presenter.timeline.positions.map(position => <option key={position.id} value={position.id}>{position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
        </select></label>}
        
          <label className="journal-manage-positions">Notes belong to<select value={notesScope} onChange={event => setNotesScope(event.target.value)}>
        <option value="review-wide">Review-wide notes (not assigned)</option><option value="unassigned">Unassigned</option>
        {notePositions.map(position => <option key={position.id} value={position.id}>{position.title}</option>)}
      </select></label>
          <section className="journal-stack" aria-label="Weekly recap position"><h3>Weekly recap position</h3><p className="journal-muted">Changes stay in the open weekly draft until you save the week. Existing result attributions are not reassigned automatically.</p>
      <JournalField label="Choose week (normalized to Monday)" type="date" value={presenter.week.input.monday} onChange={value => { if (value) presenter.navigate('week', value); }} />
      <div className="journal-buttons"><button type="button" className="secondary" onClick={() => presenter.navigate('week', addJournalDays(presenter.week.input.monday, -7))}>Previous week</button><button type="button" className="secondary" onClick={() => presenter.navigate('week', addJournalDays(presenter.week.input.monday, 7))}>Next week</button><button type="button" className="secondary" onClick={() => presenter.navigate('week', journalMonday(todayDate()))}>This week</button></div>
      <PositionPicker label="Position for this week" positions={presenter.timeline.positions} from={presenter.week.input.monday} to={addJournalDays(presenter.week.input.monday, 6)} value={presenter.week.input.position} path="weekly.position" onChange={presenter.chooseWeekPosition} />
      {!presenter.timeline.positions.some(position => position.start <= addJournalDays(presenter.week.input.monday, 6) && (position.end === null || position.end >= presenter.week.input.monday)) && <small className="journal-muted">No saved position overlaps this week. Add or adjust a position above, or explicitly choose Unassigned.</small>}
      {presenter.week.input.results.map((result, index) => <div className="journal-grid journal-grid-two" key={result.draftKey}>
          <JournalField label={'Result ' + (index + 1) + ' evidence date'} type="date" value={result.date} path={'weekly.results.' + index + '.date'} onChange={date => presenter.editWeek({ ...presenter.week.input, results: presenter.week.input.results.map(item => item.draftKey === result.draftKey ? { ...item, date, position: suggestedPosition(presenter.timeline.positions, date) } : item) })} />
          <PositionPicker label={'Position for result ' + (index + 1)} positions={presenter.timeline.positions} from={result.date} value={result.position} path={'weekly.results.' + index + '.position'} onChange={position => presenter.editWeek({ ...presenter.week.input, results: presenter.week.input.results.map(item => item.draftKey === result.draftKey ? { ...item, position } : item) })} />
        </div>)}
        <button type="button" className="secondary" onClick={() => presenter.setTab('week')}>Return to Week</button>
    </section>
    
        </div></details>
        {showPositions && <JournalPositions presenter={presenter} onClose={() => setShowPositions(false)} />}
        {editingPositionId && presenter.timeline.positions.find(position => position.id === editingPositionId) && <JournalPositionEdit key={editingPositionId} presenter={presenter} position={presenter.timeline.positions.find(position => position.id === editingPositionId)!} onClose={() => setEditingPositionId(null)} />}
    </JournalCard>
    <JournalCard title="Draft year from weekly recaps" hint="Synthesize your weekly recaps into top achievements, proof, and next-level skills.">
      <JournalSourceSummary kind="review" from={input.from} to={input.to} filter={filter} refresh={presenter.refresh} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Top achievements"><div className="journal-row"><div className="journal-buttons"><h2>Top achievements</h2>
      <span className="journal-pill" aria-live="polite">{input.achievements.length} / 5 slots</span>{input.achievements.length !== visible.length && <small>{input.achievements.length - visible.length} hidden by filters</small>}</div>
      <button type="button" className="secondary" aria-describedby="journal-achievement-cap" disabled={!validRange || input.achievements.length >= 5} onClick={beginAdd}>+ Add achievement manually</button></div>
      <small className="journal-visually-hidden" id="journal-achievement-cap">Five slots per review, including hidden and out-of-range items. Filters never remove saved or staged achievements. Invalid items stay visible until corrected.</small>
      {adding && <div className="journal-inset journal-stack"><div className="journal-grid journal-grid-two">
        <JournalField label="Evidence date" type="date" required autoFocus value={date} onChange={value => { setDate(value); setPosition(suggestedPosition(presenter.timeline.positions, value)); }} />
        <PositionPicker label="Position" from={date} positions={presenter.timeline.positions} value={position} onChange={setPosition} /></div>
        {addError && <p role="alert" className="journal-required">{addError}</p>}<div className="journal-buttons"><button type="button" className="secondary" onClick={() => setAdding(false)}>Cancel adding</button>
          <button type="button" onClick={() => finishAdd()}>Add achievement</button></div>
      </div>}
      {!visible.length && <p className="journal-empty">{!validRange ? 'Enter a valid review window to show achievements.' : input.achievements.length ? 'No achievements match this summary period or position filter. Switch "Show" to All positions.' : 'No achievements added yet. Click "+ Add achievement manually".'}</p>}
      {input.achievements.map((item, index) => <article hidden={!visible.includes(item)} className="journal-card journal-achievement-card" key={item.draftKey}>
        <div className="journal-row"><div className="journal-buttons"><h3 className="journal-accent">Achievement {index + 1}</h3><span className="journal-pill journal-mono">Manual entry · {item.date}</span>
          <span className="journal-pill journal-success">{item.position?.title ?? 'Unassigned'}</span></div>
          <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove achievement ' + (index + 1)} onClick={() => {
            if (item.achievement || item.impact || item.skill) setRemoving(item.draftKey); else remove(item.draftKey);
          }}><Icon name="trash" size={16} /></button></div>
        <div className="journal-grid journal-grid-three">
          <JournalField path={'achievements.' + index + '.achievement'} label="Achievement" required value={item.achievement} autoFocus={item.id === null && index === input.achievements.length - 1} placeholder="Key outcome delivered..." onChange={achievement => editAchievement(item.draftKey, { achievement })} />
          <JournalField path={'achievements.' + index + '.impact'} label="Impact and proof" value={item.impact} placeholder="Metrics, PRs, or stakeholder quotes..." onChange={impact => editAchievement(item.draftKey, { impact })} />
          <JournalField path={'achievements.' + index + '.skill'} label="Next-level skill" value={item.skill} placeholder="e.g. System architecture, Mentorship..." onChange={skill => editAchievement(item.draftKey, { skill })} />
        </div>
        {changedOutsideWindow(item) && <p className="journal-required" role="alert">This edited achievement is outside the review window. Adjust its evidence date or the review period before saving.</p>}
        <details className="journal-achievement-metadata"><summary>Evidence details</summary><div className="journal-grid journal-grid-two">
          <JournalField label="Evidence date" path={'achievements.' + index + '.date'} type="date" value={item.date} onChange={date => editAchievement(item.draftKey, { date, position: suggestedPosition(presenter.timeline.positions, date) })} />
          <PositionPicker label="Position" path={'achievements.' + index + '.position'} from={item.date} positions={presenter.timeline.positions} value={item.position} onChange={position => editAchievement(item.draftKey, { position })} />
        </div>
      </details>
      </article>)}
    </section>
    <JournalCard title="Annual review reflections"><div className="journal-grid journal-grid-two">{reflectionFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={notesScope === 'review-wide' ? 'reflections.' + key : scopePath + '.reflections.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={shownReflections[key]} onChange={value => setReflection(key, value)} />)}</div></JournalCard>
    <JournalCard title="Meeting talking points" hint="Structured script for your promotion conversation"><div className="journal-grid journal-grid-two">{talkingFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={notesScope === 'review-wide' ? 'talking.' + key : scopePath + '.talking.' + key} rows={2} wide={index === 4} limit={8000} value={shownTalking[key]} onChange={value => setTalking(key, value)} />)}</div></JournalCard>
    <JournalHistory kind="review" excludeKey={presenter.review.key ?? ''} before={validRange ? input.from : ''} refresh={presenter.refresh} onOpen={() => undefined} />
      {showLoad && <ReviewPicker onCancel={() => setShowLoad(false)} onSelect={key => { setShowLoad(false); presenter.navigate('review', key); }} />}
    {removing && <Confirmation title="Remove achievement?" confirmLabel="Remove achievement" onCancel={() => setRemoving(null)} onConfirm={() => remove(removing)}><p>This stages removal. Save summary to persist the change. Source records are not deleted.</p></Confirmation>}
    {reveal && <Confirmation title="Reveal new achievement?" confirmLabel="Show all positions and add" onCancel={() => setReveal(false)} onConfirm={() => finishAdd(true)}><p>{date} · {position?.title ?? 'Unassigned'} is hidden by the current Show filter. Switch Show to All positions and add it?</p></Confirmation>}
    
  </div>;
}
