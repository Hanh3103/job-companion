import { useEffect, useRef, useState, type JSX } from 'react';
import {
  reflectionFields, talkingFields,
  type JournalAssignment,
  type JournalPosition,
  type ReviewInput,
} from '../../../../shared/contracts/journal';
import { isJournalDate } from '../../../../shared/contracts/journalCalendar';
import { resolveJournalPosition, resolveJournalEvidencePosition, matchesJournalPosition } from '../../../../shared/contracts/journalPositions';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import type { AchievementDraft, DraftAchievementPoint } from '../models/journalDrafts';
import { appendDraftAchievements, currentActivePosition, newReviewAchievement } from '../models/journalDrafts';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { JournalCard, JournalField, JournalHistory } from './JournalControls';
import { JournalPositions } from './JournalPositions';
import { JournalPositionEdit } from './JournalPositionEdit';
import { JournalYearDraft } from './JournalYearDraft';

type AchievementModalState = { mode: 'add' | 'edit'; draftKey: string; value: AchievementDraft; error: string };

function positionValue(position: JournalAssignment | undefined): string {
  if (!position) return '';
  return position.id;
}

function positionFromValue(value: string, positions: JournalPosition[]): JournalAssignment | undefined {
  if (!value) return undefined;
  const position = positions.find(item => item.id === value);
  return position ? { id: position.id, title: position.title } : undefined;
}

const MAX_SLOT_OPTIONS = [
  { value: '3', label: '3 slots', limit: 3 },
  { value: '5', label: '5 slots', limit: 5 },
  { value: '8', label: '8 slots', limit: 8 },
  { value: '10', label: '10 slots', limit: 10 },
  { value: 'unlimited', label: 'Unlimited', limit: 0 },
] as const;

export function JournalReview({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.review.input;
  const [filter, setFilter] = useState(() => {
    const active = currentActivePosition(presenter.timeline.positions);
    return active?.id ?? 'all';
  });
  const [showPositions, setShowPositions] = useState(false);
  const [editingPositionId, setEditingPositionId] = useState<string | null>(null);
  const [modal, setModal] = useState<AchievementModalState | null>(null);
  const [maxSlots, setMaxSlots] = useState('5');
  const slotLimit = MAX_SLOT_OPTIONS.find(option => option.value === maxSlots)?.limit ?? 5;
  const atCapacity = slotLimit > 0 && input.achievements.length >= slotLimit;
  const epochInitialized = useRef(false);
  useEffect(() => {
    if (!epochInitialized.current) {
      epochInitialized.current = true;
      return;
    }
    setFilter(currentActivePosition(presenter.timeline.positions)?.id ?? 'all');
    setShowPositions(false);
    setEditingPositionId(null);
    setModal(null);
  }, [presenter.reviewEpoch]);
  const validRange = isJournalDate(input.from) && isJournalDate(input.to) && input.from <= input.to;
  const positions = presenter.timeline.positions;
  const knownFilter = filter === 'all' || positions.some(position => position.id === filter);
  useEffect(() => { if (!knownFilter) setFilter(currentActivePosition(positions)?.id ?? 'all'); }, [knownFilter, positions]);
  const lastTab = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!positions.length) return;
    if (presenter.tab === 'review' && lastTab.current !== 'review') setFilter(currentActivePosition(positions)?.id ?? 'all');
    lastTab.current = presenter.tab;
  }, [presenter.tab, positions]);

  useEffect(() => {
    if (presenter.timeline.positions.length === 0) return;
    const section = document.querySelector<HTMLElement>('[aria-label="Review period and position"]');
    if (!(section instanceof HTMLElement)) return;
    section.tabIndex = -1;
    section.focus({ preventScroll: false });
  }, [presenter.timeline.positions.length]);
  const selectedPosition = filter !== 'all' ? positions.find(position => position.id === filter) : undefined;
  const activePosition = currentActivePosition(positions.filter(position => validRange && position.start <= input.to && (position.end === null || position.end >= input.from)));
  const currentRole = selectedPosition?.title ?? activePosition?.title ?? input.currentRole.trim();
  const targetRole = selectedPosition
    ? selectedPosition.targetRole
    : (activePosition ? activePosition.targetRole : input.targetRole.trim());
  const savedAchievements = (JSON.parse(presenter.review.baseline) as { achievements: AchievementDraft[] }).achievements;
  function changedOutsideWindow(item: AchievementDraft): boolean {
    if (!validRange || !isJournalDate(item.date) || (item.date >= input.from && item.date <= input.to)) return false;
    const saved = savedAchievements.find(candidate => (item.id && candidate.id === item.id) || (item.storageKey && candidate.storageKey === item.storageKey));
    return !saved || saved.date !== item.date;
  }
  const visible = input.achievements.filter((item, index) => Object.keys(presenter.fieldErrors ?? {}).some(path => path.startsWith('achievements.' + index + '.'))
    || !isJournalDate(item.date) || !validRange
    || changedOutsideWindow(item)
    || (validRange && item.date >= input.from && item.date <= input.to && matchesJournalPosition(resolveJournalEvidencePosition(item, positions), filter)));
  const hiddenCount = input.achievements.length - visible.length;

  function remove(draftKey: string): void {
    presenter.editReview({ ...input, achievements: input.achievements.filter(item => item.draftKey !== draftKey) });
    if (modal?.draftKey === draftKey) setModal(null);
  }
  function beginAdd(): void {
    const achievement = newReviewAchievement(input, presenter.timeline.positions, filter, crypto.randomUUID(), slotLimit);
    if (!achievement) return;
    setModal({ mode: 'add', draftKey: achievement.draftKey, value: achievement, error: '' });
  }
  function beginEdit(item: AchievementDraft): void {
    setModal({ mode: 'edit', draftKey: item.draftKey, value: { ...item }, error: '' });
  }
  function saveModal(): void {
    if (!modal) return;
    if (!modal.value.achievement.trim()) {
      setModal({ ...modal, error: 'Achievement is required.' });
      return;
    }
    if (modal.value.positionOverride && !modal.value.position) {
      setModal({ ...modal, error: 'Choose a saved position for this achievement.' });
      return;
    }
    if (modal.mode === 'add') {
      if (slotLimit > 0 && input.achievements.length >= slotLimit) {
        setModal({ ...modal, error: 'Only ' + slotLimit + ' achievement slots are available.' });
        return;
      }
      presenter.editReview({ ...input, achievements: [...input.achievements, modal.value] });
    } else {
      presenter.editReview({ ...input, achievements: input.achievements.map(item => item.draftKey === modal.draftKey ? modal.value : item) });
    }
    setModal(null);
  }
  function useDraft(points: DraftAchievementPoint[]): void {
    presenter.editReview(appendDraftAchievements(presenter.review.input, points, slotLimit === 0 ? Number.POSITIVE_INFINITY : slotLimit, positions));
  }
  function setReflection(key: keyof ReviewInput['reflections'], value: string): void {
    presenter.editReview({ ...input, reflections: { ...input.reflections, [key]: value } });
  }
  function setTalking(key: keyof ReviewInput['talking'], value: string): void {
    presenter.editReview({ ...input, talking: { ...input.talking, [key]: value } });
  }
  return <div className="journal-stack journal-year">
    <section className="journal-card journal-title-card journal-review-title" aria-label="Year-end summary header">
      <div className="journal-row"><div className="journal-title-copy"><h2>Year-end summary</h2>
        <div className="journal-role-progression" aria-label="Review role progression">
          <span className={'journal-role-badge' + (!currentRole ? ' journal-muted' : '')}>{currentRole || 'Current role'}</span>
          <span className="journal-accent" aria-hidden="true">→</span>
          <span className={'journal-role-badge' + (targetRole ? ' journal-accent' : ' journal-muted')}>{targetRole || 'Role I am asking for'}</span>
          <span className="journal-role-hint"><Icon name="lock" size={14} /> Managed in Review period and position</span>
        </div>
      </div>
      <div className="journal-buttons journal-header-actions">
        <button type="button" onClick={() => { void presenter.save('review'); }}>
          <Icon name="save" /> Save year summary
        </button>
      </div>
    </div>
    </section>
    <JournalCard className="journal-review-position" title="Review period and position" hint="Custom review window (any start and end date). Each entry uses the position active on its date."
      actions={<button type="button" className="secondary journal-accent" disabled={showPositions || editingPositionId !== null} onClick={() => setShowPositions(true)}>+ New position</button>}>
      <div className="journal-review-filter-row">
        <label className="journal-show-filter">Show<select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">All positions{validRange ? ' (' + input.from + ' – ' + input.to + ')' : ''}</option>
          {positions.map(position => <option key={position.id} value={position.id}>{position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
        </select></label>
      </div>

      {positions.length > 0 && <div className="journal-position-chips" aria-label="Position filters">
        {positions.map(position => <div className={'journal-position-chip' + (filter === position.id ? ' journal-active' : '')} key={position.id}>
          <button type="button" className="journal-chip-filter" aria-pressed={filter === position.id} onClick={() => setFilter(filter === position.id ? 'all' : position.id)}>{position.title} <span className="journal-mono">{position.start} – {position.end ?? 'Present'}</span></button>
          <button type="button" className="journal-chip-edit" aria-label={'Adjust ' + position.title} title="Adjust position" disabled={showPositions || editingPositionId !== null} onClick={() => setEditingPositionId(position.id)}><Icon name="edit" size={14} /></button>
        </div>)}
      </div>}
      {showPositions && <JournalPositions presenter={presenter} onClose={() => setShowPositions(false)} onCreated={id => setFilter(id)} />}
      {editingPositionId && presenter.timeline.positions.find(position => position.id === editingPositionId) && <JournalPositionEdit key={editingPositionId} presenter={presenter} position={presenter.timeline.positions.find(position => position.id === editingPositionId)!} onClose={() => setEditingPositionId(null)} />}
    </JournalCard>
    <JournalCard title="Draft year from weekly recaps" hint="Synthesize your weekly recaps into top achievements, proof, and next-level skills.">
      <JournalYearDraft from={input.from} to={input.to} filter={filter} refresh={presenter.refresh}
        positions={presenter.timeline.positions} capacity={slotLimit === 0 ? Number.POSITIVE_INFINITY : Math.max(0, slotLimit - input.achievements.length)} onUseDraft={useDraft} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Top achievements">
      <div className="journal-row"><div className="journal-buttons"><h2>Top achievements</h2>
        <span className="journal-pill" aria-live="polite">{input.achievements.length} / {slotLimit === 0 ? 'Unlimited' : slotLimit + ' slots'}</span>
        {hiddenCount > 0 && <span className="journal-muted">{hiddenCount} hidden by filters</span>}</div>
        <div className="journal-buttons">
          <label className="journal-max-select">Max
            <select aria-label="Max achievement slots" value={maxSlots} onChange={event => setMaxSlots(event.target.value)}>
              {MAX_SLOT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <button type="button" className="secondary" disabled={!validRange || atCapacity} onClick={beginAdd}>+ Add achievement</button>
        </div></div>
      <div className="journal-achievements-grid">
        {input.achievements.map((item, index) => <article hidden={!visible.includes(item)} className="journal-card journal-achievement-card journal-rich-card" key={item.draftKey} onClick={() => beginEdit(item)}>
        <div className="journal-row journal-rich-card-header">
          <div className="journal-buttons"><span className="journal-pill journal-accent-pill">Achievement {index + 1}</span><span className="journal-pill journal-mono">{item.source || 'Manual entry · ' + item.date}</span>
            <span className="journal-pill journal-success">{resolveJournalEvidencePosition(item, positions)?.title ?? 'No position on this date'}</span></div>
          <div className="journal-buttons">
            <button type="button" className="secondary" onClick={event => { event.stopPropagation(); beginEdit(item); }}><Icon name="edit" size={14} />Edit</button>
            <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove achievement ' + (index + 1)} onClick={event => { event.stopPropagation(); remove(item.draftKey); }}><Icon name="trash" size={16} /></button>
          </div>
        </div>
        {changedOutsideWindow(item) && <p className="journal-required" role="status">This edited achievement is outside the review window. Adjust its evidence date or the review period before saving.</p>}
        <input type="hidden" data-journal-path={'achievements.' + index + '.date'} value={item.date} readOnly />
        <p className="journal-rich-title">{item.achievement || <span className="journal-muted">Untitled achievement</span>}</p>
        <div className="journal-rich-callout">
          <div className="journal-rich-callout-head"><Icon name="trendingUp" size={16} /><span>Impact and proof</span></div>
          <p>{item.impact || <span className="journal-muted">No impact and proof added yet.</span>}</p>
        </div>
        <div className="journal-rich-footer"><Icon name="workspacePremium" size={16} className="journal-skill-icon" /><div className="journal-rich-footer-copy"><span className="journal-rich-label">Next-level skill</span><p>{item.skill || <span className="journal-muted">No next-level skill added yet.</span>}</p></div></div>
      </article>)}
      </div>
    </section>
    <JournalCard title="Promotion readiness & reflections"><div className="journal-grid journal-grid-two">{reflectionFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={'reflections.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={input.reflections[key]} onChange={value => setReflection(key, value)} />)}</div></JournalCard>
    <JournalCard title="Meeting talking points" hint="Structured script for your promotion conversation"><div className="journal-grid journal-grid-two">{talkingFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={'talking.' + key} rows={2} wide={index === 4} limit={8000} value={input.talking[key]} onChange={value => setTalking(key, value)} />)}</div></JournalCard>
    <JournalHistory positions={positions} kind="review" excludeKey={presenter.review.key ?? ''} before={validRange ? input.from : ''} refresh={presenter.refresh} onOpen={() => undefined} />

    {modal && <Modal title={modal.mode === 'add' ? 'Add achievement' : 'Edit Achievement ' + (input.achievements.findIndex(item => item.draftKey === modal.draftKey) + 1)} onCancel={() => setModal(null)}>
      <label>
        <span className="journal-field-label">Achievement <span className="journal-required">*</span></span>
        <textarea rows={4} value={modal.value.achievement} maxLength={1000} placeholder="Key outcome delivered..." onChange={event => setModal({ ...modal, value: { ...modal.value, achievement: event.target.value }, error: '' })} />
      </label>
      <label>
        <span className="journal-field-label">Impact and proof</span>
        <textarea rows={4} value={modal.value.impact} maxLength={1000} placeholder="Metrics, PRs, or stakeholder quotes..." onChange={event => setModal({ ...modal, value: { ...modal.value, impact: event.target.value } })} />
      </label>
      <label>
        <span className="journal-field-label">Next-level skill</span>
        <textarea rows={3} value={modal.value.skill} maxLength={1000} placeholder="e.g. System architecture, Mentorship..." onChange={event => setModal({ ...modal, value: { ...modal.value, skill: event.target.value } })} />
      </label>
      <label>
        <span className="journal-field-label">Position</span>
        <select value={modal.value.positionOverride ? positionValue(modal.value.position) : 'automatic'} onChange={event => setModal({ ...modal, value: { ...modal.value, positionOverride: event.target.value !== 'automatic', position: event.target.value === 'automatic' ? resolveJournalPosition(modal.value.date, positions, modal.value.position) : positionFromValue(event.target.value, positions) }, error: '' })}>
          <option value="automatic">Automatic (by date): {resolveJournalPosition(modal.value.date, positions, modal.value.position)?.title ?? 'No position'}</option>
          {modal.value.positionOverride && modal.value.position && !positions.some(position => position.id === modal.value.position?.id) && <option value={modal.value.position.id}>{modal.value.position.title} (historical)</option>}
          {positions.map(position => <option key={position.id} value={position.id}>{position.title} ({position.start} – {position.end ?? 'Present'})</option>)}
        </select>
        <small className="journal-muted">Evidence date: {modal.value.date}</small>
      </label>
      {modal.error && <p className="journal-required" role="alert">{modal.error}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => setModal(null)}>Cancel</button>
        <button type="button" onClick={saveModal}>Save achievement</button>
      </div>
    </Modal>}
  </div>;
}
