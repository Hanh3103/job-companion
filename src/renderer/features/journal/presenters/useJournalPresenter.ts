import { useCallback, useEffect, useRef, useState } from 'react';
import {
  dayInputSchema, weekInputSchema, reviewInputSchema,
  type JournalDay, type JournalWeek, type JournalReview, type JournalReceipt,
  type JournalResult, type PositionTimeline, type JournalKind,
} from '../../../../shared/contracts/journal';
import { todayDate, isJournalDate, journalMonday } from '../../../../shared/contracts/journalCalendar';
import {
  editor, initialWeek, isDirty, newDay, newWeek, newReview, savedDay, savedWeek, savedReview,
  serializeWeek, serializeReview, type JournalTab, type DayDraft, type WeekDraft, type ReviewDraft,
} from '../models/journalDrafts';
import { journalClient } from '../journalClient';

type Guard = { title: string; save: () => Promise<boolean>; discard: () => void; next: () => void };
type Conflict = { kind: JournalTab; saved: JournalDay | JournalWeek | JournalReview | null };

function requireData<T>(result: JournalResult<T>): T {
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

export function useJournalPresenter() {
  const [tab, setTab] = useState<JournalTab>('week');
  const [timeline, setTimeline] = useState<PositionTimeline>({ revision: 0, positions: [] });
  const [day, setDay] = useState(() => newDay(todayDate(), []));
  const [week, setWeek] = useState(() => newWeek(initialWeek(), []));
  const [review, setReview] = useState(newReview);
  const [reviewEpoch, setReviewEpoch] = useState(0);
  const [isLoading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [positionDirty, setPositionDirty] = useState(false);
  const [externalBusy, setExternalBusy] = useState(false);
  const lastReceipt = useRef<JournalReceipt | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [guard, setGuard] = useState<Guard | null>(null);
  const [continuation, setContinuation] = useState<{ run: () => void } | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [uncertain, setUncertain] = useState<{ retry: () => Promise<boolean> } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const lock = useRef(false);
  const allowClose = useRef(false);
  const mounted = useRef(true);
  const leaveRef = useRef<(action: () => void) => void>(() => undefined);

  useEffect(() => {
    if (!continuation || isBusy || externalBusy || uncertain) return;
    setContinuation(null);
    continuation.run();
  }, [continuation, isBusy, externalBusy, uncertain]);

  const reloadTimeline = useCallback(async (): Promise<PositionTimeline> => {
    const result = requireData(await journalClient.positions());
    setTimeline(result);
    return result;
  }, []);

  const initialize = useCallback(async (): Promise<void> => {
    if (lock.current) return;
    lock.current = true;
    setLoading(true);
    setLoadFailed(false);
    setError('');
    try {
      const currentTimeline = requireData(await journalClient.positions());
      const date = todayDate();
      const monday = initialWeek();
      const [daily, weekly, summaries] = await Promise.all([
        journalClient.get({ kind: 'day', key: date }),
        journalClient.get({ kind: 'week', key: monday }),
        journalClient.list({ kind: 'review', before: '', offset: 0 }),
      ]);
      const dayRecord = requireData(daily) as JournalDay | null;
      const weekRecord = requireData(weekly) as JournalWeek | null;
      const reviews = requireData(summaries);
      if (!mounted.current) return;
      setTimeline(currentTimeline);
      setDay(savedDay(dayRecord, date, currentTimeline.positions));
      setWeek(savedWeek(weekRecord, monday, currentTimeline.positions));
      const recent = reviews.records[0] as JournalReview | undefined;
      setReview(recent ? savedReview(recent) : newReview());
    } catch (failure) {
      setLoadFailed(true);
      setError(failure instanceof Error ? failure.message : 'Could not load the journal. Retry loading.');
    } finally {
      lock.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void initialize();
    return () => { mounted.current = false; };
  }, [initialize]);

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent): void {
      if (allowClose.current) return;
      if (lock.current || externalBusy || positionDirty || uncertain || isDirty(day) || isDirty(week) || isDirty(review)) {
        event.preventDefault();
        event.returnValue = '';
        if (!lock.current && !uncertain) leaveRef.current(() => { allowClose.current = true; window.close(); });
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [day, week, review, uncertain, positionDirty, externalBusy]);

  async function adopt(receipt: JournalReceipt): Promise<boolean> {
    if (receipt.kind === 'positions') {
      await reloadTimeline();
      setRefresh(value => value + 1);
      return true;
    }
    const record = requireData(await journalClient.get({ kind: receipt.kind, key: receipt.key }));
    if (!record || record.revision !== receipt.revision) {
      setConflict({ kind: receipt.kind, saved: record });
      setError('The operation committed, but the saved version changed afterwards. Compare it with your held draft.');
      return false;
    }
    if (receipt.kind === 'day' && receipt.key === day.key) setDay(savedDay(record as JournalDay, receipt.key, timeline.positions));
    if (receipt.kind === 'week') setWeek(savedWeek(record as JournalWeek, receipt.key, timeline.positions));
    if (receipt.kind === 'review') setReview(savedReview(record as JournalReview));
    setRefresh(value => value + 1);
    return true;
  }

  async function mutate(action: () => Promise<JournalResult<JournalReceipt>>, kind?: JournalTab): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    let completed = false;
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.message);
        if (result.code === 'CONFLICT' && kind) {
          const key = kind === 'day' ? day.key : kind === 'week' ? week.key : review.key;
          const saved = key ? requireData(await journalClient.get({ kind, key })) : null;
          setConflict({ kind, saved });
        }
        if (result.code !== 'STORAGE') {
          setUncertain(null);
          return false;
        }
        throw new Error(result.message);
      }
      lastReceipt.current = result.data;
      const adopted = await adopt(result.data);
      setUncertain(null);
      if (!adopted) return false;
      setNotice('Saved locally.');
      completed = true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The operation outcome is uncertain. Reconcile before continuing.');
      // Reuse the immutable request and operation ID. A receipt replay does not repeat a write.
      setUncertain({ retry: () => mutate(action, kind) });
    } finally {
      lock.current = false;
      setBusy(false);
    }
    return completed;
  }

  async function save(kind: JournalTab): Promise<boolean> {
    if (uncertain || lock.current) return false;
    const validation = kind === 'day' ? dayInputSchema.safeParse(day.input)
      : kind === 'week' ? weekInputSchema.safeParse(serializeWeek(week.input))
        : reviewInputSchema.safeParse(serializeReview(review.input));
    if (!validation.success) {
      setError(validation.error.issues.map(issue => issue.message).join(' '));
      document.querySelector<HTMLElement>('[data-journal-error]')?.focus();
      return false;
    }
    const operationId = crypto.randomUUID();
    if (kind === 'day') {
      const request = { operationId, expectedRevision: day.revision, input: dayInputSchema.parse(day.input) };
      return mutate(() => journalClient.saveDay(request), kind);
    }
    if (kind === 'week') {
      const request = { operationId, expectedRevision: week.revision, input: weekInputSchema.parse(serializeWeek(week.input)) };
      return mutate(() => journalClient.saveWeek(request), kind);
    }
    const request = { operationId, expectedRevision: review.revision, key: review.key, input: reviewInputSchema.parse(serializeReview(review.input)) };
    return mutate(() => journalClient.saveReview(request), kind);
  }

  function discard(kind: JournalTab): void {
    if (kind === 'day') setDay(value => ({ ...value, input: JSON.parse(value.baseline) as DayDraft }));
    if (kind === 'week') setWeek(value => ({ ...value, input: JSON.parse(value.baseline) as WeekDraft }));
    if (kind === 'review') setReview(value => ({ ...value, input: JSON.parse(value.baseline) as ReviewDraft }));
  }

  function protect(kind: JournalTab, next: () => void): void {
    if (lock.current || externalBusy || uncertain || isLoading) return;
    if (kind === 'review' && positionDirty) { setError('Save or cancel the new position form before changing the summary.'); return; }
    const value = kind === 'day' ? day : kind === 'week' ? week : review;
    if (JSON.stringify(value.input) !== value.baseline) {
      const title = kind === 'day' ? 'Day ' + day.input.date : kind === 'week' ? 'Week ' + week.input.monday : 'Review ' + review.input.from + ' – ' + review.input.to;
      setGuard({ title, save: () => save(kind), discard: () => discard(kind), next });
    } else next();
  }

  async function open(kind: JournalTab, key: string): Promise<void> {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const record = requireData(await journalClient.get({ kind, key }));
      if (kind === 'day') setDay(savedDay(record as JournalDay | null, key, timeline.positions));
      if (kind === 'week') setWeek(savedWeek(record as JournalWeek | null, key, timeline.positions));
      if (kind === 'review') {
        if (!record?.input) throw new Error('That saved summary is no longer available.');
        setReview(savedReview(record as JournalReview));
        setReviewEpoch(value => value + 1);
      }
      setTab(kind);
      setNotice('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load the selected record. Your editor was retained.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function navigate(kind: JournalTab, key: string): void {
    if (kind !== 'review' && !isJournalDate(key)) { setError('Enter a valid date.'); return; }
    protect(kind, () => { void open(kind, kind === 'week' ? journalMonday(key) : key); });
  }

  function requestExit(next: () => void): void {
    if (lock.current || externalBusy || uncertain || isLoading) return;
    if (positionDirty) { setTab('review'); setError('Save or cancel the new position form before leaving the journal.'); return; }
    const dirty: JournalTab[] = [];
    if (isDirty(day)) dirty.push('day');
    if (isDirty(week)) dirty.push('week');
    if (isDirty(review)) dirty.push('review');
    function resolve(index: number): void {
      const kind = dirty[index];
      if (!kind) { next(); return; }
      const title = kind === 'day' ? 'Day ' + day.input.date : kind === 'week' ? 'Week ' + week.input.monday : 'Review ' + review.input.from + ' – ' + review.input.to;
      setGuard({ title, save: () => save(kind), discard: () => discard(kind), next: () => resolve(index + 1) });
    }
    resolve(0);
  }
  leaveRef.current = requestExit;

  async function resolveGuard(choice: 'save' | 'discard' | 'cancel'): Promise<void> {
    const pending = guard;
    if (!pending || lock.current) return;
    if (choice === 'cancel') { setGuard(null); return; }
    if (choice === 'save' && !await pending.save()) return;
    if (choice === 'discard') pending.discard();
    setGuard(null);
    setContinuation({ run: pending.next });
  }

  function keepHeldConflict(): void {
    if (!conflict || lock.current || uncertain) return;
    const saved = conflict.saved;
    if (conflict.kind === 'day') {
      const canonical = savedDay(saved as JournalDay | null, day.input.date, timeline.positions);
      setDay({ ...canonical, input: day.input });
    }
    if (conflict.kind === 'week') {
      const canonical = savedWeek(saved as JournalWeek | null, week.input.monday, timeline.positions);
      const existingIds = new Set(canonical.input.results.map(result => result.id));
      setWeek({ ...canonical, input: { ...week.input, results: week.input.results.map(result => ({ ...result, id: result.id && existingIds.has(result.id) ? result.id : null })) } });
    }
    if (conflict.kind === 'review') {
      const canonical = saved ? savedReview(saved as JournalReview) : newReview();
      const existingIds = new Set(canonical.input.achievements.map(item => item.id));
      setReview({ ...canonical, input: { ...review.input, achievements: review.input.achievements.map(item => ({ ...item, id: item.id && existingIds.has(item.id) ? item.id : null })) } });
    }
    setGuard(null);
    setConflict(null);
    setError('Draft retained for a new, explicit save against the compared revision.');
  }

  function useSavedConflict(): void {
    if (!conflict || lock.current || uncertain) return;
    if (conflict.kind === 'day') setDay(savedDay(conflict.saved as JournalDay | null, day.input.date, timeline.positions));
    if (conflict.kind === 'week') setWeek(savedWeek(conflict.saved as JournalWeek | null, week.input.monday, timeline.positions));
    if (conflict.kind === 'review' && conflict.saved) setReview(savedReview(conflict.saved as JournalReview));
    setConflict(null);
    setGuard(null);
    setError('');
  }

  return {
    tab, setTab, timeline, day, week, review, reviewEpoch, setDay, setWeek, setReview,
    isLoading, loadFailed, isBusy: isBusy || externalBusy, isBlocked: isLoading || loadFailed || isBusy || externalBusy || Boolean(uncertain), error, notice, setError, setNotice,
    setPositionDirty, setExternalBusy, lastReceipt,
    guard, resolveGuard, conflict, setConflict, useSavedConflict, keepHeldConflict, uncertain, refresh, mutate, save, navigate,
    reconcile: async () => {
      if (await uncertain?.retry()) {
        const pending = guard;
        setGuard(null);
        if (pending) setContinuation({ run: pending.next });
      }
    },
    requestExit, protect, reloadTimeline, initialize,
    startReview: () => protect('review', () => { setReview(newReview()); setReviewEpoch(value => value + 1); setTab('review'); }),
    editDay: (input: DayDraft) => setDay(value => ({ ...value, input })),
    editWeek: (input: WeekDraft) => setWeek(value => ({ ...value, input })),
    editReview: (input: ReviewDraft) => setReview(value => ({ ...value, input })),
  };
}

export type JournalPresenter = ReturnType<typeof useJournalPresenter>;
