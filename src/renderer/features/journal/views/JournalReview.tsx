import { useEffect, useState, type JSX } from 'react';
import {
  reflectionFields, talkingFields,
  type ReviewInput,
} from '../../../../shared/contracts/journal';
import { isJournalDate } from '../../../../shared/contracts/journalCalendar';
import { Icon } from '../../../components/ui/Icon';
import type { AchievementDraft, DraftAchievementPoint } from '../models/journalDrafts';
import { appendDraftAchievements, newReviewAchievement } from '../models/journalDrafts';
import type { JournalPresenter } from '../presenters/useJournalPresenter';
import { JournalCard, JournalField, JournalHistory } from './JournalControls';
import { JournalPositions } from './JournalPositions';
import { JournalPositionEdit } from './JournalPositionEdit';
import { JournalYearDraft } from './JournalYearDraft';

export function JournalReview({ presenter }: { presenter: JournalPresenter }): JSX.Element {
  const input = presenter.review.input;
  const [filter, setFilter] = useState('all');
  const [showPositions, setShowPositions] = useState(false);
  const [editingPositionId, setEditingPositionId] = useState<string | null>(null);
  useEffect(() => {
    setFilter('all');
    setShowPositions(false);
    setEditingPositionId(null);
  }, [presenter.reviewEpoch]);
  const validRange = isJournalDate(input.from) && isJournalDate(input.to) && input.from <= input.to;
  const positions = presenter.timeline.positions.filter(position => validRange && position.start <= input.to && (position.end === null || position.end >= input.from));
  const knownFilter = filter === 'all' || positions.some(position => position.id === filter);
  useEffect(() => { if (!knownFilter) setFilter('all'); }, [knownFilter]);
  const selectedPosition = filter !== 'all' ? positions.find(position => position.id === filter) : undefined;
  const activePosition = [...presenter.timeline.positions].reverse().find(position => validRange && position.start <= input.to && (position.end === null || position.end >= input.to));
  const currentRole = selectedPosition?.title ?? (input.currentRole.trim() || activePosition?.title || '');
  const targetRole = selectedPosition?.targetRole ?? (input.targetRole.trim() || activePosition?.targetRole || '');
  const savedAchievements = (JSON.parse(presenter.review.baseline) as { achievements: AchievementDraft[] }).achievements;
  function changedOutsideWindow(item: AchievementDraft): boolean {
    if (!validRange || !isJournalDate(item.date) || (item.date >= input.from && item.date <= input.to)) return false;
    const saved = savedAchievements.find(candidate => (item.id && candidate.id === item.id) || (item.storageKey && candidate.storageKey === item.storageKey));
    return !saved || saved.date !== item.date;
  }
  const visible = input.achievements.filter((item, index) => Object.keys(presenter.fieldErrors ?? {}).some(path => path.startsWith('achievements.' + index + '.'))
    || !isJournalDate(item.date) || item.position === undefined || !validRange
    || changedOutsideWindow(item)
    || (validRange && item.date >= input.from && item.date <= input.to && (filter === 'all' || (filter === 'unassigned' ? item.position === null : item.position?.id === filter))));
  const hiddenCount = input.achievements.length - visible.length;

  function editAchievement(draftKey: string, change: Partial<AchievementDraft>): void {
    presenter.editReview({ ...input, achievements: input.achievements.map(item => item.draftKey === draftKey ? { ...item, ...change } : item) });
  }
  function beginAdd(): void {
    const achievement = newReviewAchievement(input, presenter.timeline.positions, filter, crypto.randomUUID());
    if (achievement) presenter.editReview({ ...input, achievements: [...input.achievements, achievement] });
  }
  function remove(draftKey: string): void {
    presenter.editReview({ ...input, achievements: input.achievements.filter(item => item.draftKey !== draftKey) });
  }
  function useDraft(points: DraftAchievementPoint[]): void {
    presenter.editReview(appendDraftAchievements(presenter.review.input, points));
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
      </div></div>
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
          <button type="button" className="journal-chip-edit" aria-label={'Adjust ' + position.title} title="Adjust position" disabled={showPositions || editingPositionId !== null} onClick={() => setEditingPositionId(position.id)}><Icon name="edit" size={12} /></button>
        </div>)}
      </div>}
      {showPositions && <JournalPositions presenter={presenter} onClose={() => setShowPositions(false)} />}
      {editingPositionId && presenter.timeline.positions.find(position => position.id === editingPositionId) && <JournalPositionEdit key={editingPositionId} presenter={presenter} position={presenter.timeline.positions.find(position => position.id === editingPositionId)!} onClose={() => setEditingPositionId(null)} />}
    </JournalCard>
    <JournalCard title="Draft year from weekly recaps" hint="Synthesize your weekly recaps into top achievements, proof, and next-level skills.">
      <JournalYearDraft from={input.from} to={input.to} filter={filter} refresh={presenter.refresh}
        positions={presenter.timeline.positions} capacity={Math.max(0, 5 - input.achievements.length)} onUseDraft={useDraft} />
    </JournalCard>
    <section className="journal-stack journal-section" aria-label="Top achievements">
      <div className="journal-row"><div className="journal-buttons"><h2>Top achievements</h2>
        <span className="journal-pill" aria-live="polite">{input.achievements.length} / 5 slots</span>
        {hiddenCount > 0 && <span className="journal-muted">{hiddenCount} hidden by filters</span>}</div>
        <button type="button" className="secondary" disabled={!validRange || input.achievements.length >= 5} onClick={beginAdd}>+ Add achievement manually</button></div>
      {input.achievements.map((item, index) => <article hidden={!visible.includes(item)} className="journal-card journal-achievement-card" key={item.draftKey}>
        <div className="journal-row"><div className="journal-buttons"><h3 className="journal-accent">Achievement {index + 1}</h3><span className="journal-pill journal-mono">{item.source || 'Manual entry · ' + item.date}</span>
          <span className="journal-pill journal-success">{item.position === undefined ? 'Choose position' : item.position?.title ?? 'Unassigned'}</span></div>
          <button type="button" className="danger secondary journal-icon-button" aria-label={'Remove achievement ' + (index + 1)} onClick={() => remove(item.draftKey)}><Icon name="trash" size={16} /></button></div>
        {changedOutsideWindow(item) && <p className="journal-required" role="status">This edited achievement is outside the review window. Adjust its evidence date or the review period before saving.</p>}
        <input type="hidden" data-journal-path={'achievements.' + index + '.date'} value={item.date} readOnly />
        <div className="journal-grid journal-grid-three">
          <JournalField path={'achievements.' + index + '.achievement'} label="Achievement" required value={item.achievement} autoFocus={item.id === null && index === input.achievements.length - 1} placeholder="Key outcome delivered..." onChange={achievement => editAchievement(item.draftKey, { achievement })} />
          <JournalField path={'achievements.' + index + '.impact'} label="Impact and proof" value={item.impact} placeholder="Metrics, PRs, or stakeholder quotes..." onChange={impact => editAchievement(item.draftKey, { impact })} />
          <JournalField path={'achievements.' + index + '.skill'} label="Next-level skill" value={item.skill} placeholder="e.g. System architecture, Mentorship..." onChange={skill => editAchievement(item.draftKey, { skill })} />
        </div>
      </article>)}
    </section>
    <JournalCard title="Promotion readiness & reflections"><div className="journal-grid journal-grid-two">{reflectionFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={'reflections.' + key} rows={index === 4 ? 2 : 3} wide={index === 4} limit={8000} value={input.reflections[key]} onChange={value => setReflection(key, value)} />)}</div></JournalCard>
    <JournalCard title="Meeting talking points" hint="Structured script for your promotion conversation"><div className="journal-grid journal-grid-two">{talkingFields.map(([key, label, placeholder], index) => <JournalField key={key} label={label} placeholder={placeholder} path={'talking.' + key} rows={2} wide={index === 4} limit={8000} value={input.talking[key]} onChange={value => setTalking(key, value)} />)}</div></JournalCard>
    <JournalHistory kind="review" excludeKey={presenter.review.key ?? ''} before={validRange ? input.from : ''} refresh={presenter.refresh} onOpen={() => undefined} />
  </div>;
}
