import { useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import { addJournalDays, journalMonday } from '../../../../shared/contracts/journalCalendar';
import { Modal } from '../../../components/ui/Modal';
import { Icon, type IconName } from '../../../components/ui/Icon';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { useJournalPresenter } from '../presenters/useJournalPresenter';
import { isDirty, type JournalTab } from '../models/journalDrafts';
import { JournalValidationContext } from './JournalControls';
import { JournalDay } from './JournalDay';
import { JournalWeek } from './JournalWeek';
import { JournalReview } from './JournalReview';
import { JournalOnboarding } from './JournalOnboarding';
import './journal.css';

export function WorkJournalPage({ onGuardChange, onRegisterNavigation }: {
  onGuardChange: (guard: ActivityGuard) => void;
  onRegisterNavigation: (guard: ((action: () => void) => void) | null) => void;
}): JSX.Element {
  const presenter = useJournalPresenter();
  const navigation = useRef(presenter.requestExit);
  navigation.current = presenter.requestExit;
  const tabs: { key: JournalTab; label: string; icon: IconName }[] = [{ key: 'review', label: 'Year', icon: 'assessment' }, { key: 'week', label: 'Week', icon: 'calendar' }, { key: 'day', label: 'Day', icon: 'calendarToday' }];
  useEffect(() => {
    onRegisterNavigation(action => navigation.current(action));
    return () => onRegisterNavigation(null);
  }, [onRegisterNavigation]);
  useLayoutEffect(() => {
    // Update the parent's synchronous busy ref before any deferred navigation runs.
    // Journal navigation resolves its own per-identity drafts with Save/Discard/Cancel.
    onGuardChange({ isBusy: presenter.isBusy || presenter.isLoading || Boolean(presenter.uncertain), isDirty: false });
  }, [onGuardChange, presenter.isBusy, presenter.isLoading, presenter.uncertain]);
  useEffect(() => () => onGuardChange({ isBusy: false, isDirty: false }), [onGuardChange]);
  const validReviewRange = /^\d{4}-\d{2}-\d{2}$/.test(presenter.review.input.from) && /^\d{4}-\d{2}-\d{2}$/.test(presenter.review.input.to) && presenter.review.input.from <= presenter.review.input.to;
  const period = presenter.tab === 'day' ? 'Week of ' + journalMonday(presenter.day.input.date) : presenter.tab === 'week'
    ? presenter.week.input.monday + ' – ' + addJournalDays(presenter.week.input.monday, 6)
    : validReviewRange ? presenter.review.input.from + ' – ' + presenter.review.input.to : 'Choose a valid review period';
  const noPositions = !presenter.isLoading && !presenter.loadFailed && presenter.timeline.positions.length === 0;
  return <JournalValidationContext.Provider value={presenter.fieldErrors}><div className="journal-page">
    <header className="journal-page-header"><div>
      <div className="journal-title-row"><h1>Work Journal</h1>{noPositions && <span className="journal-pill journal-lock-badge"><Icon name="lock" size={14} />Position required</span>}</div>
      <p>Collect weekly achievements, measurable proof, and growth notes for your promotion meeting.</p></div>
      <div className="journal-header-meta">{noPositions && <span className="journal-muted">0 positions added</span>}<span className="journal-mono">{period}</span></div></header>
    <div role="tablist" aria-label="Work Journal views" className="journal-tabs">{tabs.map(({ key, label, icon }, index) => <button type="button" role="tab" key={key}
      id={'journal-tab-' + key} aria-controls={'journal-panel-' + key} aria-selected={presenter.tab === key} tabIndex={presenter.tab === key ? 0 : -1}
      disabled={presenter.isBlocked} onClick={() => presenter.setTab(key)} onKeyDown={event => {
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        presenter.setTab(tabs[next].key);
        document.getElementById('journal-tab-' + tabs[next].key)?.focus();
      }}><Icon name={icon} />{label}{noPositions && <Icon name="lock" size={14} className="journal-tab-lock" />}{!noPositions && (key === 'day' ? isDirty(presenter.day) : key === 'week' ? isDirty(presenter.week) : isDirty(presenter.review)) && <span aria-label="unsaved changes"> *</span>}</button>)}</div>
    {presenter.notice && <div className="journal-banner" role="status"><span className="journal-buttons"><Icon name="check" />{presenter.notice}</span><button type="button" className="secondary journal-icon-button" aria-label="Dismiss notification" onClick={() => presenter.setNotice('')}><Icon name="close" size={16} /></button></div>}
    {presenter.error && <div className="alert" role="alert" data-journal-error tabIndex={-1}>{presenter.error}{!presenter.isLoading && presenter.loadFailed && <button type="button" onClick={() => { void presenter.initialize(); }}>Retry loading</button>}</div>}
    {presenter.uncertain && <div className="journal-inset" role="status"><p>Navigation is paused until the pending write is reconciled. Your draft is retained.</p><button type="button" disabled={presenter.isBusy} onClick={() => { void presenter.reconcile(); }}>{presenter.uncertain?.label}</button></div>}
    {presenter.uncertain?.canCancel && <button type="button" className="secondary" onClick={presenter.cancelUncommitted}>Cancel uncommitted operation</button>}
    {presenter.isLoading && <p role="status" className="journal-content">Loading journal…</p>}
    {noPositions && <div className="journal-content"><JournalOnboarding presenter={presenter} /></div>}
    {!presenter.isLoading && !presenter.loadFailed && !noPositions && <fieldset className="journal-fieldset journal-content" disabled={presenter.isBlocked} aria-busy={presenter.isBusy}>
      <div role="tabpanel" id="journal-panel-day" aria-labelledby="journal-tab-day" hidden={presenter.tab !== 'day'}><JournalValidationContext.Provider value={presenter.validationTab === 'day' ? presenter.fieldErrors : {}}><JournalDay presenter={presenter} /></JournalValidationContext.Provider></div>
      <div role="tabpanel" id="journal-panel-week" aria-labelledby="journal-tab-week" hidden={presenter.tab !== 'week'}><JournalValidationContext.Provider value={presenter.validationTab === 'week' ? presenter.fieldErrors : {}}><JournalWeek presenter={presenter} /></JournalValidationContext.Provider></div>
      <div role="tabpanel" id="journal-panel-review" aria-labelledby="journal-tab-review" hidden={presenter.tab !== 'review'}><JournalValidationContext.Provider value={presenter.validationTab === 'review' ? presenter.fieldErrors : {}}><JournalReview presenter={presenter} /></JournalValidationContext.Provider></div>
    </fieldset>}
    {presenter.guard && <Modal title="Unsaved changes" onCancel={() => { if (!presenter.isBusy) void presenter.resolveGuard('cancel'); }}>
      <p>{presenter.guard.title} has unsaved changes. Save or discard this draft before continuing.</p>
      {presenter.error && <p role="alert">{presenter.error}</p>}
      <div className="actions"><button type="button" className="secondary" disabled={presenter.isBusy} onClick={() => { void presenter.resolveGuard('cancel'); }}>Cancel</button>
        <button type="button" className="secondary" disabled={presenter.isBlocked} onClick={() => { void presenter.resolveGuard('discard'); }}>Discard changes</button>
        <button type="button" disabled={presenter.isBlocked} onClick={() => { void presenter.resolveGuard('save'); }}>Save and continue</button></div>
      {presenter.uncertain && <button type="button" disabled={presenter.isBusy} onClick={() => { void presenter.reconcile(); }}>{presenter.uncertain?.label}</button>}
    </Modal>}
    {presenter.conflict && <Modal title="Saved record changed" onCancel={() => presenter.setConflict(null)}>
      <p>Your held draft has not been overwritten. Compare it with the current saved version below. Choosing the saved version discards the draft. Keeping the draft for a new save uses this compared revision; your next Save explicitly replaces that version and may restore a deleted daily entry. A newer concurrent change will be checked again.</p>
      <div className="journal-conflict"><h3>Current saved version</h3><pre>{JSON.stringify(presenter.conflict.saved?.input ?? 'No saved entry', null, 2)}</pre>
        <h3>Held draft</h3><pre>{JSON.stringify(presenter.conflict.kind === 'day' ? presenter.day.input : presenter.conflict.kind === 'week' ? presenter.week.input : presenter.review.input, null, 2)}</pre></div>
      <div className="actions"><button type="button" className="secondary" onClick={() => presenter.setConflict(null)}>Keep held draft</button>
        <button type="button" className="secondary" disabled={Boolean(presenter.uncertain)} onClick={presenter.keepHeldConflict}>Keep draft for a new save</button>
        <button type="button" disabled={Boolean(presenter.uncertain)} onClick={presenter.useSavedConflict}>Discard draft and use saved version</button></div>
    </Modal>}
  </div></JournalValidationContext.Provider>;
}
