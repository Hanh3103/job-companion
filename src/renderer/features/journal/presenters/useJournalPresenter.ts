import { reconcileJournalItem } from '../models/journalDrafts';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  dayInputSchema, savedDayInputSchema, weekInputSchema, reviewInputSchema,
  type JournalDay, type JournalWeek, type JournalReview, type JournalReceipt,
  type JournalResult, type PositionTimeline, type JournalKind,
} from '../../../../shared/contracts/journal';
import { todayDate, isJournalDate, journalMonday, addJournalDays } from '../../../../shared/contracts/journalCalendar';
import {
  editor, initialWeek, isDirty, newDay, newWeek, newReview, savedDay, savedWeek, savedReview, toggleDayPromotionInput,
  serializeWeek, serializeReview, suggestedPosition, currentActivePosition, type JournalTab, type DayDraft, type WeekDraft, type ReviewDraft,
} from '../models/journalDrafts';
import { journalClient } from '../journalClient';

type Guard = { title: string; save: () => Promise<boolean>; discard: () => void; next: (choice?: 'save' | 'discard') => void };
type Conflict = { kind: JournalTab; key?: string; saved: JournalDay | JournalWeek | JournalReview | null };

function requireData<T>(result: JournalResult<T>): T {
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

export function useJournalPresenter() {
  const [tab, setTab] = useState<JournalTab>('review');
  const [timeline, setTimeline] = useState<PositionTimeline>({ revision: 0, positions: [] });
  const [day, setDay] = useState(() => newDay(todayDate(), []));
  const [week, setWeek] = useState(() => newWeek(initialWeek(), []));
  const [review, setReview] = useState(newReview);
  const [reviewEpoch, setReviewEpoch] = useState(0);
  const [isLoading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [positionDirty, setPositionDirty] = useState(false);
  const [deletionHold, setDeletionHold] = useState<typeof day | null>(null);
  const [validationTab, setValidationTab] = useState<JournalTab>('week');
  const [externalBusy, setExternalBusy] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [guard, setGuard] = useState<Guard | null>(null);
  const [continuation, setContinuation] = useState<{ run: () => void } | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [uncertain, setUncertain] = useState<{ retry: () => Promise<boolean>; label: string; canCancel: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const lock = useRef(false);
  const allowClose = useRef(false);
  const mounted = useRef(true);
  const leaveRef = useRef<(action: () => void) => void>(() => undefined);
  const pendingWindowToken = useRef<string | null>(null);
  const pickedWeekPosition = useRef(false);

  useEffect(() => {
    if (!continuation || isBusy || externalBusy || uncertain) return;
    setContinuation(null);
    continuation.run();
  }, [continuation, isBusy, externalBusy, uncertain]);

  const reloadTimeline = useCallback(async (): Promise<PositionTimeline> => {
    const result = requireData(await journalClient.positions());
    setTimeline(result);
    setDay(value => {
      if (value.revision) return value;
      const input = { ...value.input, position: suggestedPosition(result.positions, value.input.date) ?? null };
      const baseline = { ...JSON.parse(value.baseline), position: input.position };
      return { ...value, input, baseline: JSON.stringify(baseline) };
    });
    setWeek(value => {
      if (value.revision || pickedWeekPosition.current) return value;
      const input = { ...value.input, position: suggestedPosition(result.positions, value.input.monday, addJournalDays(value.input.monday, 6)) };
      const baseline = { ...JSON.parse(value.baseline), position: input.position };
      return { ...value, input, baseline: JSON.stringify(baseline) };
    });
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
      const active = currentActivePosition(currentTimeline.positions);
      if (active && recent?.input) {
        const loaded = savedReview(recent);
        const input = { ...loaded.input, from: active.start, to: active.end ?? todayDate() };
        setReview({ ...loaded, input, baseline: JSON.stringify(input) });
      } else {
        setReview(recent ? savedReview(recent) : newReview(active));
      }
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
    void journalClient.setWindowState({ active: true, dirty: Boolean(deletionHold) || positionDirty || isDirty(day) || isDirty(week) || isDirty(review), busy: isLoading || isBusy || externalBusy || Boolean(uncertain) });
  }, [day, week, review, positionDirty, isLoading, isBusy, externalBusy, uncertain, deletionHold]);
  useEffect(() => {
    const remove = journalClient.onWindowAction(action => {
      if (pendingWindowToken.current === action.token) return;
      pendingWindowToken.current = action.token;
      leaveRef.current(() => {
        void journalClient.resolveWindowAction({ token: action.token, allow: true }).then(result => {
          if (result.accepted) { allowClose.current = true; pendingWindowToken.current = null; }
          else { pendingWindowToken.current = null; setError('The window action was not accepted. Try again after pending writes finish.'); }
        }).catch(() => { pendingWindowToken.current = null; setError('Could not confirm the window action. Your journal remains open.'); });
      });
    });
    function beforeUnload(event: BeforeUnloadEvent): void {
      if (allowClose.current) { allowClose.current = false; return; }
      if (lock.current || externalBusy || positionDirty || deletionHold || uncertain || isDirty(day) || isDirty(week) || isDirty(review)) {
        event.preventDefault();
        event.returnValue = '';
        // Main already intercepts Close. An otherwise prevented unload is a reload request.
        void journalClient.requestReload();
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => { remove(); window.removeEventListener('beforeunload', beforeUnload); };
  }, [day, week, review, uncertain, positionDirty, externalBusy, deletionHold]);
  useEffect(() => () => { void journalClient.setWindowState({ active: false, dirty: false, busy: false }); }, []);

  function cancelWindowAction(): void {
    const token = pendingWindowToken.current;
    pendingWindowToken.current = null;
    if (token) void journalClient.resolveWindowAction({ token, allow: false });
  }

  async function adopt(receipt: JournalReceipt, options?: { preserveDayDraft?: boolean }): Promise<boolean> {
    if (receipt.kind === 'positions') {
      await reloadTimeline();
      setRefresh(value => value + 1);
      return true;
    }
    const record = receipt.record === undefined ? requireData(await journalClient.get({ kind: receipt.kind, key: receipt.key })) : receipt.record;
    if (!record || record.revision !== receipt.revision) {
      setConflict({ kind: receipt.kind, key: receipt.key, saved: record });
      setError('The operation committed, but the saved version changed afterwards. Compare it with your held draft.');
      return false;
    }
    if (receipt.kind === 'day' && receipt.key === day.key) {
      const next = savedDay(record as JournalDay, receipt.key, timeline.positions);
      setDay(options?.preserveDayDraft && isDirty(day)
        ? { ...next, input: { ...day.input, promotionPoint: next.input.promotionPoint } }
        : next);
    }
    if (receipt.kind === 'week') setWeek(savedWeek(record as JournalWeek, receipt.key, timeline.positions));
    if (receipt.kind === 'review') setReview(savedReview(record as JournalReview));
    setRefresh(value => value + 1);
    return true;
  }

  async function mutate(action: () => Promise<JournalResult<JournalReceipt>>, kind?: JournalTab, operationId?: string, targetKey?: string | null, afterCommit?: () => void, options?: { preserveDayDraft?: boolean }): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    let committed: JournalReceipt | null = null;
    async function reconcileOnly(): Promise<boolean> {
      if (!operationId) { setError('No operation identity is available. Keep the held draft and reload saved records.'); return false; }
      const state = requireData(await journalClient.operation({ operationId }));
      if (state.status === 'absent') {
        setError('No commit was recorded. Your held input is unchanged. Retry the write explicitly or cancel the pending operation.');
        setUncertain({ retry: () => mutate(action, kind, operationId, targetKey, afterCommit, options), label: 'Retry uncommitted write', canCancel: true });
        return false;
      }
      const adopted = await adopt(state.receipt, options);
      setUncertain(null);
      return adopted;
    }
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.message);
        if (result.code === 'CONFLICT' && kind && targetKey) {
          const comparison = await journalClient.get({ kind, key: targetKey }).catch(() => ({ ok: false as const, code: 'READ_FAILED' as const, message: 'Comparison read failed.' }));
          if (comparison.ok) setConflict({ kind, key: targetKey, saved: comparison.data });
          else setError(result.message + ' Could not read the comparison. Retry Save to request the comparison again; no overwrite was attempted.');
        }
        if (result.code !== 'UNKNOWN' && result.code !== 'STORAGE') { setUncertain(null); return false; }
        throw new Error(result.message);
      }
      committed = result.data;
      const adopted = await adopt(committed, options);
      setUncertain(null);
      if (!adopted) return false;
      afterCommit?.();
      setNotice('Saved locally.');
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The outcome could not be confirmed. Reconcile before continuing.');
      // A known commit needs only canonical rereads; an unknown outcome first uses the read-only receipt lookup.
      const receipt = committed;
      setUncertain({ label: 'Reconcile operation', canCancel: false, retry: async () => {
        if (lock.current) return false;
        lock.current = true;
        setBusy(true);
        try {
          const adopted = receipt ? await adopt(receipt, options) : await reconcileOnly();
          if (adopted) { setUncertain(null); setError(''); setNotice('Saved operation reconciled.'); afterCommit?.(); }
          return adopted;
        } catch { setError('Could not reconcile saved storage. Your held input is retained. Retry reconciliation.'); return false; }
        finally { lock.current = false; setBusy(false); }
      } });
      return false;
    } finally { lock.current = false; setBusy(false); }
  }

  async function save(kind: JournalTab): Promise<boolean> {
    if (uncertain || lock.current) return false;
    if (kind === 'week') {
      const missing: Record<string, string> = {};
      if (week.input.position === undefined) missing['weekly.position'] = 'Choose the weekly recap position here, or explicitly choose Unassigned.';
      week.input.results.forEach((result, index) => {
        if (!isJournalDate(result.date) || result.date < week.input.monday || result.date > addJournalDays(week.input.monday, 6)) missing['weekly.results.' + index + '.date'] = 'Choose a valid evidence date within this week.';
        if (result.position === undefined) missing['weekly.results.' + index + '.position'] = 'Choose this result’s position here, or explicitly choose Unassigned.';
      });
      const path = Object.keys(missing)[0];
      if (path) {
        setError('Check the weekly positions and evidence dates in Year, then return to Week to save. Your draft is retained.');
        setValidationTab('review');
        setFieldErrors(missing);
        setTab('review');
        requestAnimationFrame(() => {
          const controls = document.querySelectorAll<HTMLElement>('#journal-panel-review [data-journal-path]');
          const control = Array.from(controls).find(control => control.dataset.journalPath === path);
          control?.closest('details')?.setAttribute('open', '');
          control?.focus();
        });
        return false;
      }
    }
    const validation = kind === 'day' ? dayInputSchema.safeParse(day.input)
      : kind === 'week' ? weekInputSchema.safeParse(serializeWeek(week.input))
        : reviewInputSchema.safeParse(serializeReview(review.input));
    if (!validation.success) {
      setError(validation.error.issues.map(issue => issue.message).join(' '));
      setTab(kind);
      setValidationTab(kind);
      const errors: Record<string, string> = {};
      for (const issue of validation.error.issues) errors[issue.path.join('.')] = issue.message;
      setFieldErrors(errors);
      requestAnimationFrame(() => {
        const path = validation.error.issues[0]?.path.join('.');
        const controls = document.querySelectorAll<HTMLElement>('#journal-panel-' + kind + ' [data-journal-path]');
        const control = Array.from(controls).find(element => element.dataset.journalPath === path);
        control?.closest('details')?.setAttribute('open', '');
        (control && !control.closest('[hidden]') ? control : document.querySelector<HTMLElement>('[data-journal-error]'))?.focus();
      });
      return false;
    }
    const operationId = crypto.randomUUID();
    if (kind === 'day') {
      const request = { operationId, expectedRevision: day.revision, input: dayInputSchema.parse(day.input) };
      return mutate(() => journalClient.saveDay(request), kind, operationId, day.key);
    }
    if (kind === 'week') {
      const request = { operationId, expectedRevision: week.revision, input: weekInputSchema.parse(serializeWeek(week.input)) };
      return mutate(() => journalClient.saveWeek(request), kind, operationId, week.key);
    }
    const request = { operationId, expectedRevision: review.revision, key: review.key, input: reviewInputSchema.parse(serializeReview(review.input)) };
    return mutate(() => journalClient.saveReview(request), kind, operationId, review.key);
  }

  async function toggleDayPromotion(date: string): Promise<boolean> {
    if (uncertain || lock.current || externalBusy || isLoading) return false;
    const operationId = crypto.randomUUID();
    let nextPromotion = false;
    const saved = await mutate(async () => {
      const current = await journalClient.get({ kind: 'day', key: date });
      if (!current.ok) return current;
      const record = current.data as JournalDay | null;
      const change = toggleDayPromotionInput(date, timeline.positions, record);
      if (!change) return { ok: false as const, code: 'VALIDATION' as const, message: 'Choose a position before marking a promotion point.' };
      nextPromotion = change.input.promotionPoint;
      // Keep the selected day's draft revision so a concurrent change conflicts instead of silently rebasing it.
      const expectedRevision = date === day.key ? day.revision : record?.revision ?? 0;
      if (change.action === 'delete') return journalClient.deleteDay({ operationId, expectedRevision, date });
      return journalClient.saveDay({ operationId, expectedRevision, input: savedDayInputSchema.parse(change.input) });
    }, 'day', operationId, date, undefined, { preserveDayDraft: true });
    if (saved) setNotice(nextPromotion ? 'Promotion point added.' : 'Promotion point removed.');
    return saved;
  }

  function discard(kind: JournalTab): void {
    if (kind === 'day') setDay(value => ({ ...value, input: JSON.parse(value.baseline) as DayDraft }));
    if (kind === 'week') setWeek(value => ({ ...value, input: JSON.parse(value.baseline) as WeekDraft }));
    if (kind === 'review') setReview(value => ({ ...value, input: JSON.parse(value.baseline) as ReviewDraft }));
  }

  function protect(kind: JournalTab, next: (choice?: 'save' | 'discard') => void): void {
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
      if (kind === 'week') { pickedWeekPosition.current = false; setWeek(savedWeek(record as JournalWeek | null, key, timeline.positions)); }
      if (kind === 'review') {
        if (!record?.input) throw new Error('That saved summary is no longer available.');
        setReview(savedReview(record as JournalReview));
        setReviewEpoch(value => value + 1);
      }
      setTab(kind);
      setNotice('');
      setFieldErrors({});
      requestAnimationFrame(() => { if (kind === 'day') document.querySelector<HTMLElement>('[data-journal-path="done"]')?.focus(); });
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
    if (deletionHold) { cancelWindowAction(); setTab('day'); setError('Finish or cancel the daily deletion confirmation before leaving. Your held draft is retained.'); return; }
    if (positionDirty) { cancelWindowAction(); setTab('review'); setError('Save or cancel the new position form before leaving the journal.'); return; }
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
    if (choice === 'cancel') { cancelWindowAction(); setGuard(null); return; }
    if (choice === 'save' && !await pending.save()) return;
    if (choice === 'discard') pending.discard();
    setGuard(null);
    setContinuation({ run: () => pending.next(choice) });
  }

  function keepHeldConflict(): void {
    if (!conflict || lock.current || uncertain) return;
    if (conflict.key && conflict.kind === 'day' && conflict.key !== day.key) { setConflict(null); setRefresh(value => value + 1); return; }
    const saved = conflict.saved;
    if (conflict.kind === 'day') {
      const canonical = savedDay(saved as JournalDay | null, day.input.date, timeline.positions);
      setDay({ ...canonical, input: day.input });
    }
    if (conflict.kind === 'week') {
      const canonical = savedWeek(saved as JournalWeek | null, week.input.monday, timeline.positions);
      setWeek({ ...canonical, input: { ...week.input, results: week.input.results.map(result => reconcileJournalItem(result, canonical.input.results)) } });
    }
    if (conflict.kind === 'review') {
      const canonical = saved ? savedReview(saved as JournalReview) : newReview();
      setReview({ ...canonical, input: { ...review.input, achievements: review.input.achievements.map(item => reconcileJournalItem(item, canonical.input.achievements)) } });
    }
    setGuard(null);
    setConflict(null);
    setError('Draft retained for a new, explicit save against the compared revision.');
  }

  function useSavedConflict(): void {
    if (!conflict || lock.current || uncertain) return;
    if (conflict.kind === 'day' && (!conflict.key || conflict.key === day.key)) setDay(savedDay(conflict.saved as JournalDay | null, day.input.date, timeline.positions));
    setRefresh(value => value + 1);
    if (conflict.kind === 'week') setWeek(savedWeek(conflict.saved as JournalWeek | null, week.input.monday, timeline.positions));
    if (conflict.kind === 'review' && conflict.saved) setReview(savedReview(conflict.saved as JournalReview));
    setConflict(null);
    setGuard(null);
    setError('');
  }

  return {
    tab, setTab, timeline, day, week, review, reviewEpoch, setDay, setWeek, setReview,
    isLoading, loadFailed, isBusy: isBusy || externalBusy, isBlocked: isLoading || loadFailed || isBusy || externalBusy || Boolean(uncertain), error, notice, setError, setNotice,
    setPositionDirty, setExternalBusy, fieldErrors, validationTab, deletionHold, setDeletionHold,
    cancelUncommitted: () => { if (uncertain?.canCancel) { setUncertain(null); setError('Pending write canceled. Held edits are retained.'); } },
    guard, resolveGuard, conflict, setConflict, useSavedConflict, keepHeldConflict, uncertain, refresh, mutate, save, toggleDayPromotion, navigate,
    reconcile: async () => {
      if (await uncertain?.retry()) {
        const pending = guard;
        setGuard(null);
        if (pending) setContinuation({ run: pending.next });
      }
    },
    requestExit, protect, reloadTimeline, initialize,
    startReview: () => protect('review', () => { setReview(newReview()); setReviewEpoch(value => value + 1); setTab('review'); }),
    chooseWeekPosition: (position: WeekDraft['position']) => { pickedWeekPosition.current = true; setFieldErrors({}); setWeek(value => ({ ...value, input: { ...value.input, position } })); },
    editDay: (input: DayDraft) => { setFieldErrors({}); setDay(value => ({ ...value, input })); },
    editWeek: (input: WeekDraft) => { setFieldErrors({}); setWeek(value => ({ ...value, input })); },
    editReview: (input: ReviewDraft) => { setFieldErrors({}); setReview(value => ({ ...value, input })); },
  };
}

export type JournalPresenter = ReturnType<typeof useJournalPresenter>;
