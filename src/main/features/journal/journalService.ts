import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  type JournalAssignment, type JournalPosition, type PositionPlan,
  type DayInput, type WeekInput, type ReviewInput,
  type saveDaySchema, type saveWeekSchema, type saveReviewSchema, type deleteDaySchema,
  type positionPreviewSchema, type positionConfirmSchema,
} from '../../../shared/contracts/journal';
import { addJournalDays, inJournalRange } from '../../../shared/contracts/journalCalendar';
import { JournalError, JournalRepository } from './journalRepository';

export class JournalService {
  private readonly plans = new Map<string, { plan: PositionPlan; expires: number }>();
  constructor(readonly repository: JournalRepository) {}

  private validateAssignment(position: JournalAssignment, date: string, previous?: { position: JournalAssignment; date: string }): JournalAssignment {
    if (previous && date === previous.date && JSON.stringify(position) === JSON.stringify(previous.position)) return position;
    if (position === null) return null;
    const actual = this.repository.positions().positions.find(item => item.id === position.id);
    if (!actual || !inJournalRange(date, actual.start, actual.end ?? '9998-12-31')) {
      throw new JournalError('VALIDATION', 'Choose a position active on the evidence date, or explicitly choose Unassigned.');
    }
    return { id: actual.id, title: actual.title };
  }

  saveDay(request: z.infer<typeof saveDaySchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const previous = this.repository.get('day', request.input.date)?.input as DayInput | null | undefined;
      const input = { ...request.input, position: this.validateAssignment(request.input.position, request.input.date, previous ?? undefined) };
      return this.repository.write('day', input.date, input, request.expectedRevision);
    });
  }

  saveWeek(request: z.infer<typeof saveWeekSchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const input = structuredClone(request.input);
      const previous = this.repository.get('week', input.monday)?.input as WeekInput | null | undefined;
      const positions = this.repository.positions().positions;
      if (input.position && JSON.stringify(input.position) !== JSON.stringify(previous?.position)) {
        const active = positions.find(position => position.id === input.position?.id
          && position.start <= addJournalDays(input.monday, 6) && (position.end === null || position.end >= input.monday));
        if (!active) throw new JournalError('VALIDATION', 'Choose a position intersecting this week, or Unassigned.');
        input.position = { id: active.id, title: active.title };
      }
      const ids = new Set<string>();
      input.results = input.results.map(result => {
        const old = result.id ? previous?.results.find(item => item.id === result.id) : undefined;
        if (result.id && (!old || ids.has(result.id))) throw new JournalError('VALIDATION', 'Invalid or duplicate result identity.');
        const id = result.id ?? randomUUID();
        ids.add(id);
        return { ...result, id, position: this.validateAssignment(result.position, result.date, old) };
      });
      return this.repository.write('week', input.monday, input, request.expectedRevision);
    });
  }

  saveReview(request: z.infer<typeof saveReviewSchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const key = request.key ?? randomUUID();
      const saved = this.repository.get('review', key);
      if (request.key && !saved) throw new JournalError('NOT_FOUND', 'That summary is no longer available. Start a new summary explicitly.');
      const previous = saved?.input as ReviewInput | null | undefined;
      const input = structuredClone(request.input);
      const ids = new Set<string>();
      input.achievements = input.achievements.map(achievement => {
        const old = achievement.id ? previous?.achievements.find(item => item.id === achievement.id) : undefined;
        if (achievement.id && (!old || ids.has(achievement.id))) throw new JournalError('VALIDATION', 'Invalid or duplicate achievement identity.');
        if ((!old || old.date !== achievement.date) && !inJournalRange(achievement.date, input.from, input.to)) {
          throw new JournalError('VALIDATION', 'New evidence must be inside the review window. Existing hidden evidence is retained.');
        }
        const id = achievement.id ?? randomUUID();
        ids.add(id);
        return { ...achievement, id, position: this.validateAssignment(achievement.position, achievement.date, old) };
      });
      return this.repository.write('review', key, input, request.expectedRevision);
    });
  }

  deleteDay(request: z.infer<typeof deleteDaySchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const previous = this.repository.get('day', request.date);
      if (!previous?.input) throw new JournalError('NOT_FOUND', 'That daily entry is no longer saved. Refresh to compare.');
      return this.repository.write('day', request.date, null, request.expectedRevision);
    });
  }

  previewPosition(request: z.infer<typeof positionPreviewSchema>): PositionPlan {
    const timeline = this.repository.positions();
    if (timeline.revision !== request.expectedRevision) throw new JournalError('CONFLICT', 'The position timeline changed. Refresh and preview again.');
    const predecessor = request.closeId ? timeline.positions.find(item => item.id === request.closeId) : undefined;
    if (request.closeId && (!predecessor || predecessor.end !== null || predecessor.start >= request.input.start)) {
      throw new JournalError('VALIDATION', 'Only an explicitly selected earlier open position can be closed.');
    }
    const close = predecessor ? { id: predecessor.id, title: predecessor.title, end: addJournalDays(request.input.start, -1) } : null;
    const overlaps = timeline.positions.filter(position => position.id !== close?.id && (position.end === null || position.end >= request.input.start));
    const plan: PositionPlan = { token: randomUUID(), revision: timeline.revision, input: request.input, close, overlaps };
    const now = Date.now();
    for (const [token, saved] of this.plans) if (saved.expires < now) this.plans.delete(token);
    if (this.plans.size >= 20) this.plans.delete(this.plans.keys().next().value ?? '');
    this.plans.set(plan.token, { plan, expires: now + 10 * 60 * 1000 });
    return plan;
  }

  confirmPosition(request: z.infer<typeof positionConfirmSchema>) {
    return this.repository.mutate(request.operationId, request, () => {
      const pending = this.plans.get(request.token);
      if (!pending || pending.expires < Date.now()) throw new JournalError('CONFLICT', 'The position preview expired. Preview the plan again.');
      const { plan } = pending;
      const timeline = this.repository.positions();
      if (timeline.revision !== plan.revision) throw new JournalError('CONFLICT', 'The position timeline changed. Review a new preview before confirming.');
      if (plan.close) {
        const previous = timeline.positions.find(item => item.id === plan.close?.id);
        if (!previous) throw new JournalError('CONFLICT', 'The selected predecessor changed. Preview again.');
        this.repository.database.prepare('UPDATE journal_positions SET data=? WHERE id=?')
          .run(JSON.stringify({ ...previous, end: plan.close.end }), previous.id);
      }
      const position: JournalPosition = { ...plan.input, id: randomUUID(), end: null };
      this.repository.database.prepare('INSERT INTO journal_positions(id,data) VALUES(?,?)').run(position.id, JSON.stringify(position));
      this.repository.database.prepare('UPDATE journal_timeline SET revision=revision+1 WHERE id=1').run();
      this.plans.delete(request.token);
      return { kind: 'positions', key: position.id, revision: timeline.revision + 1 };
    });
  }
}
