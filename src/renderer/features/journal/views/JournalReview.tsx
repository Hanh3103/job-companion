import { useEffect, useState, type JSX } from 'react';
import {
  reflectionFields, talkingFields, type ExportPreview,
  type JournalAssignment, type ReviewInput,
} from '../../../../shared/contracts/journal';
import { isJournalDate } from '../../../../shared/contracts/journalCalendar';
import { Modal } from '../../../components/ui/Modal';
import { Icon } from '../../../components/ui/Icon';
import type { AchievementDraft } from '../models/journalDrafts';
import { isDirty, suggestedPosition } from '../models/journalDrafts';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { journalClient } from '../journalClient';
import { Confirmation, JournalCard, JournalField, JournalHistory, PositionPicker, ReviewPicker } from './JournalControls';
import { JournalPositions } from './JournalPositions';
import { JournalExport } from './JournalExport';
import { JournalSourceSummary } from './JournalSourceSummary';

export function JournalReview({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.review.input;
  const [filter, setFilter] = useState('all');
  const [showPositions, setShowPositions] = useState(false);
  const [showLoad, setShowLoad] = useState(false);
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState('');
  const [position, setPosition] = useState<JournalAssignment | undefined>(undefined);
  const [addError, setAddError] = useState('');
  const [reveal, setReveal] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [exportPreview, setExportPreview] = useState<ExportPreview | null>(null);
  const [exportGuard, setExportGuard] = useState(false);
  const [previewPending, setPreviewPending] = useState(false);
  useEffect(() => {
    setFilter('all');
    setAdding(false);
    setDate('');
    setPosition(undefined);
    setShowPositions(false);
    setAddError('');
  }, [presenter.reviewEpoch]);
  const validRange = isJournalDate(input.from) && isJournalDate(input.to) && input.from <= input.to;
  const positions = presenter.timeline.positions.filter(position => validRange && position.start <= input.to && (position.end === null || position.end >= input.from));
  const capturedPositions = input.achievements.flatMap(item => item.position ? [item.position] : []);
  const knownFilter = filter === 'all' || filter === 'unassigned' || positions.some(position => position.id === filter) || capturedPositions.some(position => position.id === filter);
  const visible = input.achievements.filter(item => !isJournalDate(item.date) || item.position === undefined || (validRange && item.date >= input.from && item.date <= input.to
    && (filter === 'all' || (filter === 'unassigned' ? item.position === null : item.position?.id === filter))));

  useEffect(() => { setExportPreview(null); }, [presenter.review.key, presenter.review.revision, input.from, input.to, filter]);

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
  async function prepareExport(saveFirst: boolean): Promise<void> {
    if (previewPending) return;
    let key = presenter.review.key;
    let revision = presenter.review.revision;
    if (saveFirst) {
      if (!await presenter.save('review')) { setExportGuard(false); return; }
      const receipt = presenter.lastReceipt.current;
      if (!receipt || receipt.kind !== 'review') return;
      key = receipt.key;
      revision = receipt.revision;
    }
    setExportGuard(false);
    if (!key) { presenter.setError('Save summary before exporting a PDF.'); return; }
    setPreviewPending(true);
    presenter.setExternalBusy(true);
    try {
      const result = await journalClient.previewPdf({ key, expectedRevision: revision, filter });
      if (!result.ok) { presenter.setError(result.message); return; }
      setExportPreview(result.data);
    } catch { presenter.setError('Could not prepare the PDF preview. Retry without changing your saved summary.'); }
    finally { setPreviewPending(false); presenter.setExternalBusy(false); }
  }
  function requestExport(): void {
    if (isDirty(presenter.review)) setExportGuard(true);
    else void prepareExport(false);
  }
  function setReflection(key: keyof ReviewInput['reflections'], value: string): void {
    presenter.editReview({ ...input, reflections: { ...input.reflections, [key]: value } });
  }
  function setTalking(key: keyof ReviewInput['talking'], value: string): void {
    presenter.editReview({ ...input, talking: { ...input.talking, [key]: value } });
  }
  return <div className="journal-stack">
    <JournalCard title="Year-end summary" actions={<>
      <button type="button" className="secondary" onClick={presenter.startReview}>New summary</button>
      <button type="button" className="secondary" onClick={() => setShowLoad(true)}>Load summary</button>
      <button type="button" onClick={() => { void presenter.save('review'); }}><Icon name="save" /> Save summary</button>
      <button type="button" className="secondary" disabled={!validRange || previewPending} onClick={requestExport}>{previewPending ? 'Preparing preview…' : 'Export PDF'}</button>
    </>}>
      <div className="journal-role-progression">
        <JournalField label="Current role" limit={200} value={input.currentRole} placeholder="Current role" onChange={currentRole => presenter.editReview({ ...input, currentRole })} />
        <span className="journal-accent" aria-hidden="true">→</span>
        <JournalField label="Role I am asking for" limit={200} value={input.targetRole} placeholder="Role I am asking for" onChange={targetRole => presenter.editReview({ ...input, targetRole })} />
      </div><small className="journal-muted">{presenter.review.key ? 'Editing saved summary' : 'New unsaved summary'} · {isDirty(presenter.review) ? 'Unsaved changes' : 'No unsaved changes'}</small>
    </JournalCard>
    <JournalHistory kind="review" excludeKey={presenter.review.key ?? ''} before={validRange ? input.from : ''} refresh={presenter.refresh} onOpen={() => undefined} />
    <JournalCard title="Review period and position" hint="Custom review window (any start and end date). Each entry retains its saved position or explicit Unassigned attribution."
      actions={<button type="button" className="secondary" onClick={() => setShowPositions(true)}>+ New position</button>}>
      <div className="journal-grid journal-grid-three">
        <JournalField label="From" type="date" required value={input.from} onChange={from => presenter.editReview({ ...input, from })} />
        <JournalField label="To" type="date" required value={input.to} onChange={to => presenter.editReview({ ...input, to })} />
        <label>Show<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All positions{validRange ? ' (' + input.from + ' – ' + input.to + ')' : ''}</option><option value="unassigned">Unassigned</option>
          {positions.map(position => <option key={position.id} value={position.id}>{position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
          {capturedPositions.filter((position, index, values) => !positions.some(item => item.id === position.id) && values.findIndex(item => item.id === position.id) === index).map(position => <option key={position.id} value={position.id}>{position.title} (saved attribution)</option>)}
          {!knownFilter && <option value={filter}>Position outside current window</option>}
        </select></label>
      </div>
      {!validRange && <p className="journal-required" role="alert">Enter valid From and To dates, with From on or before To. Existing achievements are retained.</p>}
      <div className="journal-buttons"><button type="button" className="secondary journal-chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All positions</button>
        {positions.map(position => <button type="button" className="secondary journal-chip" key={position.id} aria-pressed={filter === position.id} onClick={() => setFilter(filter === position.id ? 'all' : position.id)}>{position.title} <span className="journal-mono">{position.start} – {position.end ?? 'Present'}</span></button>)}
        <button type="button" className="secondary journal-chip" aria-pressed={filter === 'unassigned'} onClick={() => setFilter(filter === 'unassigned' ? 'all' : 'unassigned')}>Unassigned</button>
      </div>
      {showPositions && <JournalPositions presenter={presenter} onClose={() => setShowPositions(false)} />}
    </JournalCard>
    <JournalCard title="Draft year from weekly recaps" hint="Synthesize your weekly recaps into top achievements, proof, and next-level skills.">
      <JournalSourceSummary kind="review" from={input.from} to={input.to} filter={filter} refresh={presenter.refresh} />
    </JournalCard>
    <section className="journal-stack" aria-label="Top achievements"><div className="journal-row"><div className="journal-buttons"><h2>Top achievements</h2>
      <span className="journal-pill" aria-live="polite">{input.achievements.length} / 5 slots</span><small>{visible.length} shown · {input.achievements.length - visible.length} hidden by filters</small></div>
      <button type="button" className="secondary" aria-describedby="journal-achievement-cap" disabled={!validRange || input.achievements.length >= 5} onClick={beginAdd}>+ Add achievement manually</button></div>
      <small className="journal-muted" id="journal-achievement-cap">Five slots per review, including hidden and out-of-range items. Filters never remove saved or staged achievements. Invalid items stay visible until corrected.</small>
      {adding && <div className="journal-inset journal-stack"><div className="journal-grid journal-grid-two">
        <JournalField label="Evidence date" type="date" required autoFocus value={date} onChange={value => { setDate(value); setPosition(suggestedPosition(presenter.timeline.positions, value)); }} />
        <PositionPicker label="Position" from={date} positions={presenter.timeline.positions} value={position} onChange={setPosition} /></div>
        {addError && <p role="alert" className="journal-required">{addError}</p>}<div className="journal-buttons"><button type="button" className="secondary" onClick={() => setAdding(false)}>Cancel adding</button>
          <button type="button" onClick={() => finishAdd()}>Add achievement</button></div>
      </div>}
      {!visible.length && <p className="journal-empty">{!validRange ? 'Enter a valid review window to show achievements.' : input.achievements.length ? 'No achievements match this review period or position filter. Adjust From/To dates or switch "Show".' : 'No achievements added yet. Click "+ Add achievement manually".'}</p>}
      {input.achievements.map((item, index) => <article hidden={!visible.includes(item)} className="journal-card" key={item.draftKey}>
        <div className="journal-row"><div className="journal-buttons"><h3 className="journal-accent">Achievement {index + 1}</h3><span className="journal-pill journal-mono">Manual entry · {item.date}</span>
          <span className="journal-pill journal-success">{item.position?.title ?? 'Unassigned'}</span></div>
          <button type="button" className="danger secondary" aria-label={'Remove achievement ' + (index + 1)} onClick={() => {
            if (item.achievement || item.impact || item.skill) setRemoving(item.draftKey); else remove(item.draftKey);
          }}><Icon name="trash" size={16} /></button></div>
        <div className="journal-grid journal-grid-three">
          <JournalField path={'achievements.' + index + '.achievement'} label="Achievement" required value={item.achievement} autoFocus={item.id === null && index === input.achievements.length - 1} placeholder="Key outcome delivered..." onChange={achievement => editAchievement(item.draftKey, { achievement })} />
          <JournalField path={'achievements.' + index + '.impact'} label="Impact and proof" value={item.impact} placeholder="Metrics, PRs, or stakeholder quotes..." onChange={impact => editAchievement(item.draftKey, { impact })} />
          <JournalField path={'achievements.' + index + '.skill'} label="Next-level skill" value={item.skill} placeholder="e.g. System architecture, Mentorship..." onChange={skill => editAchievement(item.draftKey, { skill })} />
        </div>
        <div className="journal-grid journal-grid-two">
          <JournalField label="Evidence date" path={'achievements.' + index + '.date'} type="date" value={item.date} onChange={date => editAchievement(item.draftKey, { date, position: suggestedPosition(presenter.timeline.positions, date) })} />
          <PositionPicker label="Position" path={'achievements.' + index + '.position'} from={item.date} positions={presenter.timeline.positions} value={item.position} onChange={position => editAchievement(item.draftKey, { position })} />
        </div>
      </article>)}
    </section>
    <JournalCard title="Promotion readiness & reflections"><div className="journal-grid journal-grid-two">{reflectionFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={'reflections.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={input.reflections[key]} onChange={value => setReflection(key, value)} />)}</div></JournalCard>
    <JournalCard title="Meeting talking points" hint="Structured script for your promotion conversation"><div className="journal-grid journal-grid-two">{talkingFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={'talking.' + key} rows={2} wide={index === 4} limit={8000} value={input.talking[key]} onChange={value => setTalking(key, value)} />)}</div></JournalCard>
    {showLoad && <ReviewPicker onCancel={() => setShowLoad(false)} onSelect={key => { setShowLoad(false); presenter.navigate('review', key); }} />}
    {removing && <Confirmation title="Remove achievement?" confirmLabel="Remove achievement" onCancel={() => setRemoving(null)} onConfirm={() => remove(removing)}><p>This stages removal. Save summary to persist the change. Source records are not deleted.</p></Confirmation>}
    {reveal && <Confirmation title="Reveal new achievement?" confirmLabel="Show all positions and add" onCancel={() => setReveal(false)} onConfirm={() => finishAdd(true)}><p>{date} · {position?.title ?? 'Unassigned'} is hidden by the current Show filter. Switch Show to All positions and add it?</p></Confirmation>}
    {exportGuard && <Modal title="Save summary before export?" onCancel={() => setExportGuard(false)}><p>PDF export uses the saved summary. Save these changes before reviewing the export preview.</p><div className="actions"><button type="button" className="secondary" disabled={presenter.isBusy} onClick={() => setExportGuard(false)}>Cancel</button>
      <button type="button" disabled={presenter.isBusy} onClick={() => { void prepareExport(true); }}>Save and continue</button></div></Modal>}
    {exportPreview && <JournalExport preview={exportPreview} onClose={() => setExportPreview(null)} onNotice={presenter.setNotice} onBusyChange={presenter.setExternalBusy} />}
  </div>;
}
