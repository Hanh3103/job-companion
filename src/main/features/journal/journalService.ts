import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  type JournalAssignment, type JournalPosition, type PositionPlan,
  type DayInput, type WeekInput, type ReviewInput,
  type saveDaySchema, type saveWeekSchema, type saveReviewSchema, type deleteDaySchema,
  type positionPreviewSchema, type positionConfirmSchema, type positionUpdateSchema,
} from '../../../shared/contracts/journal';
import { addJournalDays, inJournalRange } from '../../../shared/contracts/journalCalendar';
import { JournalError, JournalRepository } from './journalRepository';
import { resolveJournalWeekPosition, resolveJournalPosition } from '../../../shared/contracts/journalPositions';

export class JournalService {
  private readonly plans = new Map<string, { plan: PositionPlan; expires: number }>();
  constructor(readonly repository: JournalRepository) {}

  private assertRevision(actual: number, expected: number): void {
    if (actual !== expected) throw new JournalError('CONFLICT', 'The saved record changed. Compare it with the held draft before continuing.');
  }

  private validateAssignment(position: JournalAssignment | undefined, date: string, previous?: { position: JournalAssignment; date: string }): JournalAssignment {
    // Existing stored attribution is an audit snapshot. Live views resolve it without rewriting it.
    if (previous && date === previous.date && JSON.stringify(position) === JSON.stringify(previous.position)) return previous.position;
    const resolved = resolveJournalPosition(date, this.repository.positions().positions, position);
    if (resolved) return resolved;
    throw new JournalError('VALIDATION', 'Add or adjust a position active on the evidence date in Year. Overlapping positions need an unambiguous assignment.');
  }

  private validateEvidenceAssignment(item: { position: JournalAssignment; date: string; positionOverride?: boolean }, previous?: { position: JournalAssignment; date: string; positionOverride?: boolean }): JournalAssignment {
    if (item.positionOverride) {
      // Text-only edits must also preserve historical explicit choices that left the timeline.
      if (previous?.positionOverride && item.date === previous.date && JSON.stringify(item.position) === JSON.stringify(previous.position)) return previous.position;
      const selected = this.repository.positions().positions.find(position => position.id === item.position?.id);
      if (!selected) throw new JournalError('VALIDATION', 'Choose a saved position for the evidence override.');
      return { id: selected.id, title: selected.title };
    }
    // Clearing an override must re-resolve by date, even if the selected ID did not change.
    return this.validateAssignment(item.position, item.date, previous?.positionOverride ? undefined : previous);
  }

  saveDay(request: z.infer<typeof saveDaySchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const saved = this.repository.get('day', request.input.date);
      this.assertRevision(saved?.revision ?? 0, request.expectedRevision);
      const previous = saved?.input as DayInput | null | undefined;
      const input = { ...request.input, position: this.validateAssignment(request.input.position, request.input.date, previous ?? undefined) };
      return this.repository.write('day', input.date, input, request.expectedRevision);
    });
  }

  saveWeek(request: z.infer<typeof saveWeekSchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const input = structuredClone(request.input);
      const saved = this.repository.get('week', input.monday);
      this.assertRevision(saved?.revision ?? 0, request.expectedRevision);
      const previous = saved?.input as WeekInput | null | undefined;
      const recapPosition = resolveJournalWeekPosition(input.monday, this.repository.positions().positions, input.position);
      if (!previous || JSON.stringify(input.position) !== JSON.stringify(previous.position)) {
        if (!recapPosition) throw new JournalError('VALIDATION', 'Add or adjust a position intersecting this weekly recap.');
        input.position = recapPosition;
      }
      const ids = new Set<string>();
      input.results = input.results.map(result => {
        const old = result.storageKey ? previous?.results.find(item => item.storageKey === result.storageKey)
          : result.id ? previous?.results.find(item => item.id === result.id && !item.storageKey) : undefined;
        if ((result.storageKey && (!old || old.id !== result.id)) || (result.id && !old)) throw new JournalError('VALIDATION', 'Invalid result identity.');
        const id = old ? old.id : randomUUID();
        const identity = result.storageKey ?? id!;
        if (ids.has(identity)) throw new JournalError('VALIDATION', 'Duplicate result identity.');
        ids.add(identity);
        const position = this.validateEvidenceAssignment(result, old);
        return { ...result, id, position };
      });
      return this.repository.write('week', input.monday, input, request.expectedRevision);
    });
  }

  saveReview(request: z.infer<typeof saveReviewSchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const key = request.key ?? randomUUID();
      const saved = this.repository.get('review', key);
      this.assertRevision(saved?.revision ?? 0, request.expectedRevision);
      if (request.key && !saved) throw new JournalError('NOT_FOUND', 'That summary is no longer available. Start a new summary explicitly.');
      const previous = saved?.input as ReviewInput | null | undefined;
      if (!previous && !this.repository.positions().positions.length) throw new JournalError('VALIDATION', 'Add your first position before logging a year summary.');
      const input = structuredClone(request.input);
      input.positionSections?.forEach(section => {
        if (!section.position) return;
        const savedSection = previous?.positionSections?.find(old => old.position?.id === section.position?.id);
        if (savedSection && JSON.stringify(savedSection.position) === JSON.stringify(section.position)) return;
        const actual = this.repository.positions().positions.find(position => position.id === section.position?.id
          && position.start <= input.to && (position.end === null || position.end >= input.from));
        if (!actual) throw new JournalError('VALIDATION', 'Choose a position intersecting the review window for new position notes. Existing historical notes are retained.');
        section.position = { id: actual.id, title: actual.title };
      });
      const ids = new Set<string>();
      input.achievements = input.achievements.map(achievement => {
        const old = achievement.storageKey ? previous?.achievements.find(item => item.storageKey === achievement.storageKey)
          : achievement.id ? previous?.achievements.find(item => item.id === achievement.id && !item.storageKey) : undefined;
        if ((achievement.storageKey && (!old || old.id !== achievement.id)) || (achievement.id && !old)) throw new JournalError('VALIDATION', 'Invalid achievement identity.');
        if ((!old || old.date !== achievement.date) && !inJournalRange(achievement.date, input.from, input.to)) {
          throw new JournalError('VALIDATION', 'New evidence must be inside the review window. Existing hidden evidence is retained.');
        }
        const id = old ? old.id : randomUUID();
        const identity = achievement.storageKey ?? id!;
        if (ids.has(identity)) throw new JournalError('VALIDATION', 'Duplicate achievement identity.');
        ids.add(identity);
        const position = this.validateEvidenceAssignment(achievement, old);
        return { ...achievement, id, position };
      });
      return this.repository.write('review', key, input, request.expectedRevision);
    });
  }

  deleteDay(request: z.infer<typeof deleteDaySchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const previous = this.repository.get('day', request.date);
      this.assertRevision(previous?.revision ?? 0, request.expectedRevision);
      if (!previous?.input) throw new JournalError('NOT_FOUND', 'That daily entry is no longer saved. Refresh to compare.');
      return this.repository.write('day', request.date, null, request.expectedRevision);
    });
  }

  previewPosition(request: z.infer<typeof positionPreviewSchema>): PositionPlan {
    const timeline = this.repository.positions();
    if (timeline.revision !== request.expectedRevision) throw new JournalError('CONFLICT', 'The position timeline changed. Refresh and preview again.');
    const open = timeline.positions.filter(position => position.end === null);
    if (open.length > 1) throw new JournalError('VALIDATION', 'Adjust the overlapping open positions before adding another position.');
    const predecessor = open[0];
    if (predecessor && predecessor.start >= request.input.start) throw new JournalError('VALIDATION', 'The new position must start after the current open position.');
    if (request.closeId && request.closeId !== predecessor?.id) throw new JournalError('CONFLICT', 'The open predecessor changed. Preview the position again.');
    const close = predecessor ? { id: predecessor.id, title: predecessor.title, start: predecessor.start, end: addJournalDays(request.input.start, -1) } : null;
    const overlaps = timeline.positions.filter(position => position.id !== close?.id && (position.end === null || position.end >= request.input.start));
    if (overlaps.length) throw new JournalError('VALIDATION', 'The new position overlaps an existing position. Adjust its dates first.');
    const plan: PositionPlan = { token: randomUUID(), revision: timeline.revision, input: request.input, close, overlaps };
    const now = Date.now();
    for (const [token, saved] of this.plans) if (saved.expires < now) this.plans.delete(token);
    if (this.plans.size >= 20) this.plans.delete(this.plans.keys().next().value ?? '');
    this.plans.set(plan.token, { plan, expires: now + 10 * 60 * 1000 });
    return plan;
  }

  updatePosition(request: z.infer<typeof positionUpdateSchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const timeline = this.repository.positions();
      this.assertRevision(timeline.revision, request.expectedRevision);
      const previous = timeline.positions.find(position => position.id === request.id);
      if (!previous) throw new JournalError('NOT_FOUND', 'That saved position is no longer available.');
      const overlaps = timeline.positions.some(position => position.id !== previous.id
        && position.start <= (request.input.end ?? '9998-12-31') && (position.end === null || position.end >= request.input.start));
      if (overlaps) throw new JournalError('VALIDATION', 'These dates overlap another position. Adjust the date range so each entry resolves unambiguously.');
      const data = { ...request.input, id: previous.id };
      this.repository.database.prepare('UPDATE journal_positions SET data=?,updated_at=? WHERE id=?')
        .run(JSON.stringify(data), this.repository.now(), previous.id);
      this.repository.database.prepare('UPDATE journal_timeline SET revision=revision+1 WHERE id=1').run();
      return { kind: 'positions', key: previous.id, revision: timeline.revision + 1 };
    });
  }

  confirmPosition(request: z.infer<typeof positionConfirmSchema>) {
    const receipt = this.repository.mutate(request.operationId, request, () => {
      const pending = this.plans.get(request.token);
      if (!pending || pending.expires < Date.now()) throw new JournalError('CONFLICT', 'The position preview expired. Preview the plan again.');
      const { plan } = pending;
      const timeline = this.repository.positions();
      if (timeline.revision !== plan.revision) throw new JournalError('CONFLICT', 'The position timeline changed. Review a new preview before confirming.');
      if (plan.close) {
        const previous = timeline.positions.find(item => item.id === plan.close?.id);
        if (!previous) throw new JournalError('CONFLICT', 'The selected predecessor changed. Preview again.');
        this.repository.database.prepare('UPDATE journal_positions SET data=?,updated_at=? WHERE id=?')
          .run(JSON.stringify({ title: previous.title, start: previous.start, targetRole: previous.targetRole, id: previous.id, end: plan.close.end }), this.repository.now(), previous.id);
      }
      const now = this.repository.now();
      const position: JournalPosition = { ...plan.input, id: randomUUID(), end: null, createdAt: now, updatedAt: now };
      this.repository.database.prepare('INSERT INTO journal_positions(id,data,created_at,updated_at) VALUES(?,?,?,?)').run(position.id, JSON.stringify({ ...plan.input, id: position.id, end: null }), now, now);
      this.repository.database.prepare('UPDATE journal_timeline SET revision=revision+1 WHERE id=1').run();
      // Receipt replay fences duplicate confirmation; consume only after a confirmed commit.
      return { kind: 'positions', key: position.id, revision: timeline.revision + 1 };
    });
    this.plans.delete(request.token);
    return receipt;
  }
}
