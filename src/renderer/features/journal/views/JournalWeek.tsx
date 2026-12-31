import { useState, type JSX } from 'react';
import { weekNoteFields } from '../../../../shared/contracts/journal';
import { resolveJournalWeekPosition, resolveJournalPosition, journalWeekPositionLabel } from '../../../../shared/contracts/journalPositions';
import { addJournalDays, journalMonday, todayDate } from '../../../../shared/contracts/journalCalendar';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { appendDraftPoints, type DraftSnapshotPoint, type ResultDraft } from '../models/journalDrafts';
import { Confirmation, JournalCard, JournalField, formatJournalWeekRange } from './JournalControls';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import { JournalWeekDraft } from './JournalWeekDraft';

type SnapshotModalState = { mode: 'add' | 'edit'; draftKey: string; value: ResultDraft; error: string };

export function JournalWeek({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.week.input;
  const weekPosition = resolveJournalWeekPosition(input.monday, presenter.timeline.positions, input.position);
  const [removing, setRemoving] = useState<string | null>(null);
  const [modal, setModal] = useState<SnapshotModalState | null>(null);
  const today = todayDate();
  const currentMonday = journalMonday(today);
  const nextWeekDisabled = input.monday >= currentMonday;
  const targetDay = today >= input.monday && today <= addJournalDays(input.monday, 6) ? today : input.monday;

  function updateResult(draftKey: string, change: Partial<ResultDraft>): void {
    presenter.editWeek({ ...input, results: input.results.map(result => result.draftKey === draftKey ? { ...result, ...change } : result) });
  }

  function addResult(): void {
    const end = addJournalDays(input.monday, 6);
    const role = weekPosition && presenter.timeline.positions.find(role => role.id === weekPosition.id && role.start <= end && (role.end === null || role.end >= input.monday));
    const date = role && role.start > input.monday ? role.start : input.monday;
    const position = resolveJournalPosition(date, presenter.timeline.positions) ?? undefined;
    const value: ResultDraft = { id: null, draftKey: crypto.randomUUID(), action: '', impact: '', proof: '', date, position, starred: false };
    setModal({ mode: 'add', draftKey: value.draftKey, value, error: '' });
  }

  function beginEdit(result: ResultDraft): void {
    setModal({ mode: 'edit', draftKey: result.draftKey, value: { ...result }, error: '' });
  }

  function saveModal(): void {
    if (!modal) return;
    if (!modal.value.action.trim()) {
      setModal({ ...modal, error: 'What I did is required.' });
      return;
    }
    if (modal.value.positionOverride && !modal.value.position) {
      setModal({ ...modal, error: 'Choose a saved position for this snapshot.' });
      return;
    }
    if (modal.mode === 'add') {
      presenter.editWeek({ ...input, results: [...input.results, modal.value] });
    } else {
      presenter.editWeek({ ...input, results: input.results.map(result => result.draftKey === modal.draftKey ? modal.value : result) });
    }
    setModal(null);
  }

  function remove(draftKey: string): void {
    presenter.editWeek({ ...input, results: input.results.filter(result => result.draftKey !== draftKey) });
    setRemoving(null);
    if (modal?.draftKey === draftKey) setModal(null);
  }

  function useDraft(points: DraftSnapshotPoint[]): void {
    presenter.editWeek(appendDraftPoints(presenter.week.input, points, presenter.timeline.positions));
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
      secondaryMetadata={<span className="journal-position-badge"><Icon name="badge" size={14} />{journalWeekPositionLabel(input.monday, presenter.timeline.positions)}</span>}
      actions={<button type="button" onClick={() => { void presenter.save('week'); }}><Icon name="save" /> Save week</button>}>
    </JournalCard>
    <JournalCard title="Draft week from daily entries" hint="Summarize your daily notes into top results and promotion-ready proof.">
      <JournalWeekDraft monday={input.monday} refresh={presenter.refresh} positions={presenter.timeline.positions} onOpenJournal={() => presenter.navigate('day', targetDay)} onUseDraft={useDraft} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Snapshots">
      <div className="journal-row"><div className="journal-buttons"><h2>Snapshots</h2><span className="journal-pill" aria-live="polite">{input.results.length} {input.results.length === 1 ? 'snapshot' : 'snapshots'}</span></div>
        <button type="button" className="secondary" onClick={addResult}>+ Add snapshot</button></div>
      {!input.results.length && <p className="journal-empty">No snapshots added yet. Draft from daily entries or click "+ Add snapshot".</p>}
      <div className="journal-achievements-grid">
        {input.results.map((result, index) => <article className={'journal-card journal-result-card journal-rich-card' + (result.starred ? ' journal-rich-card-starred' : ' journal-rich-card-neutral')} key={result.draftKey} onClick={() => beginEdit(result)}>
          <div className="journal-row journal-rich-card-header">
            <div className="journal-buttons"><span className="journal-pill journal-accent-pill">Snapshot {index + 1}</span></div>
            <div className="journal-buttons journal-compact-actions">
              <button type="button" className="secondary journal-result-star" aria-pressed={result.starred} onClick={event => { event.stopPropagation(); updateResult(result.draftKey, { starred: !result.starred }); }}><Icon name="star" size={16} className={result.starred ? 'journal-filled-star' : ''} /> In year-end summary</button>
              <button type="button" className="secondary" onClick={event => { event.stopPropagation(); beginEdit(result); }}><Icon name="edit" size={14} />Edit</button>
              <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove snapshot ' + (index + 1)} onClick={event => {
                event.stopPropagation();
                if (result.action || result.impact || result.proof) setRemoving(result.draftKey); else remove(result.draftKey);
              }}><Icon name="trash" size={16} /></button>
            </div>
          </div>
          <p className="journal-rich-title">{result.action || <span className="journal-muted">Untitled snapshot</span>}</p>
          <div className="journal-rich-callout">
            <div className="journal-rich-callout-head"><Icon name="trendingUp" size={16} /><span>What changed:</span></div>
            <p>{result.impact || <span className="journal-muted">No impact added yet.</span>}</p>
          </div>
          <div className="journal-rich-footer"><Icon name="verified" size={16} className="journal-skill-icon" /><div className="journal-rich-footer-copy"><span className="journal-rich-label">Proof:</span><p className="journal-mono">{result.proof || <span className="journal-muted">No proof added yet.</span>}</p></div></div>
        </article>)}
      </div>
    </section>
    <JournalCard title="Weekly notes & growth"><div className="journal-grid journal-grid-two">{weekNoteFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder}
      path={'notes.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={input.notes[key]} onChange={value => presenter.editWeek({ ...input, notes: { ...input.notes, [key]: value } })} />)}</div></JournalCard>
      {removing && <Confirmation title="Remove snapshot?" confirmLabel="Remove snapshot" onCancel={() => setRemoving(null)} onConfirm={() => remove(removing)}><p>This stages removal from the recap. Save week to persist the change. Daily entries are not deleted.</p></Confirmation>}
      {modal && <Modal title={modal.mode === 'add' ? 'Add snapshot' : 'Edit Snapshot ' + (input.results.findIndex(result => result.draftKey === modal.draftKey) + 1)} onCancel={() => setModal(null)}>
        <label>
          <span className="journal-field-label">What I did <span className="journal-required">*</span></span>
          <textarea rows={4} value={modal.value.action} maxLength={1000} placeholder="Action or project delivered..." onChange={event => setModal({ ...modal, value: { ...modal.value, action: event.target.value }, error: '' })} />
        </label>
        <label>
          <span className="journal-field-label">What changed</span>
          <textarea rows={4} value={modal.value.impact} maxLength={1000} placeholder="Measurable outcome or impact..." onChange={event => setModal({ ...modal, value: { ...modal.value, impact: event.target.value } })} />
        </label>
        <label>
          <span className="journal-field-label">Proof</span>
          <textarea rows={3} value={modal.value.proof} maxLength={1000} placeholder="PR link, metric, or doc..." onChange={event => setModal({ ...modal, value: { ...modal.value, proof: event.target.value } })} />
        </label>
          <label>
            <span className="journal-field-label">Position</span>
            <select value={modal.value.positionOverride ? modal.value.position?.id ?? '' : 'automatic'} onChange={event => {
              const selected = presenter.timeline.positions.find(position => position.id === event.target.value);
              setModal({ ...modal, value: { ...modal.value, positionOverride: Boolean(selected), position: selected ? { id: selected.id, title: selected.title } : resolveJournalPosition(modal.value.date, presenter.timeline.positions, modal.value.position) }, error: '' });
            }}>
              <option value="automatic">Automatic (by date): {resolveJournalPosition(modal.value.date, presenter.timeline.positions, modal.value.position)?.title ?? 'No position'}</option>
              {modal.value.positionOverride && modal.value.position && !presenter.timeline.positions.some(position => position.id === modal.value.position?.id) && <option value={modal.value.position.id}>{modal.value.position.title} (historical)</option>}
              {presenter.timeline.positions.map(position => <option key={position.id} value={position.id}>{position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
            </select>
            <small className="journal-muted">Evidence date: {modal.value.date}</small>
          </label>
        <label className="journal-check"><input type="checkbox" checked={modal.value.starred} onChange={event => setModal({ ...modal, value: { ...modal.value, starred: event.target.checked } })} /> Include in year-end summary</label>
        {modal.error && <p className="journal-required" role="alert">{modal.error}</p>}
        <div className="actions">
          <button type="button" className="secondary" onClick={() => setModal(null)}>Cancel</button>
          <button type="button" onClick={saveModal}>Save snapshot</button>
        </div>
      </Modal>}
  </div>;
}
