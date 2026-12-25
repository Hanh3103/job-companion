import { useEffect, useRef, type JSX } from 'react';
import type { MasterSummary, TailoredSummary } from '../../../../shared/contracts/resumeLibrary';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { useResumeLibraryPresenter } from '../presenters/useResumeLibraryPresenter';
import { MasterResumeEditor } from './MasterResumeEditor';
import { LibraryPdfConflictDialog } from './LibraryPdfConflictDialog';
import { ResumeDuplicateDialog } from './ResumeDuplicateDialog';
import { fileDescription } from '../models/resumeLibraryPresentation';
import './resumeLibrary.css';

export function MasterResumeRow({ master, disabled, onEdit, onRemove, onRestore, onOpen }: {
  master: MasterSummary; disabled: boolean; onEdit: () => void; onRemove: () => void; onRestore: () => void; onOpen?: () => void;
}): JSX.Element {
  return <article className="resume-library-row">
    <span className="resume-library-icon"><Icon name="file" size={24} /></span>
    <div className="resume-library-copy">
      <div className="resume-library-line"><strong>{master.title}</strong><span className="resume-source-pill">{master.archived ? 'Archived' : 'Master'}</span></div>
      {master.focus && <p>{master.focus}</p>}
      <p>Updated {new Date(master.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      <p>{master.file ? master.file.name + ' · ' + fileDescription(master.file) : 'Source/text only · No attached file'}</p>
      <div className="resume-library-line"><span className={'resume-source-pill' + (master.hasLatex ? '' : ' is-neutral')}>{master.hasLatex ? 'LaTeX saved' : 'No LaTeX'}</span><span className={'resume-source-pill' + (master.hasText ? '' : ' is-neutral')}>{master.hasText ? 'Reviewed text available' : 'Reviewed text needed for fit'}</span></div>
    </div>
    <div className="resume-library-actions">
      <span>Used in {master.usageCount} {master.usageCount === 1 ? 'app' : 'apps'}</span>
      {master.file && /\.pdf$/i.test(master.file.name) && onOpen && <button type="button" className="secondary" disabled={disabled} onClick={onOpen} aria-label={'Open PDF for ' + master.title}>Open PDF</button>}
      <button type="button" className="secondary" disabled={disabled} onClick={onEdit} aria-label={'Edit ' + master.title}><Icon name="edit" />Edit</button>
      {master.archived && <button type="button" className="secondary" disabled={disabled} onClick={onRestore} aria-label={'Restore ' + master.title}><Icon name="replace" />Restore</button>}
      {(!master.archived || master.usageCount === 0) && <button type="button" className="secondary danger" disabled={disabled} onClick={onRemove} aria-label={(master.usageCount > 0 ? 'Archive ' : 'Delete ') + master.title}><Icon name="trash" />{master.usageCount > 0 ? 'Archive' : 'Remove'}</button>}
    </div>
  </article>;
}
export function TailoredResumeRow({ item, disabled, onCopy, onRemove, onOpen }: {
  item: TailoredSummary; disabled: boolean; onCopy: () => void; onRemove: () => void; onOpen?: () => void;
}): JSX.Element {
  return <article className="resume-library-row">
    <span className="resume-library-icon"><Icon name="file" size={24} /></span>
    <div className="resume-library-copy">
      <div className="resume-library-line"><strong>{item.file.name}</strong><span className={'pipeline-stage-label status-' + item.status.toLowerCase()}>{item.status}</span></div>
      <p>{item.position} · {item.company}</p>
      <p>{fileDescription(item.file)}</p>
    </div>
    <div className="resume-library-actions">
      {/\.pdf$/i.test(item.file.name) && onOpen && <button type="button" className="secondary" disabled={disabled} onClick={onOpen} aria-label={'Open ' + item.file.name}>Open PDF</button>}
      <button type="button" className="secondary" disabled={disabled} onClick={onCopy} aria-label={'Copy ' + item.file.name + ' to Master'}><Icon name="folder" />Copy to Master</button>
      <button type="button" className="secondary danger" disabled={disabled} onClick={onRemove} aria-label={'Remove ' + item.file.name}><Icon name="trash" />Remove</button>
    </div>
  </article>;
}
export function ResumeLibraryPage({ isDisabled, onGuardChange }: {
  isDisabled: boolean; onGuardChange: (guard: ActivityGuard) => void;
}): JSX.Element {
  const presenter = useResumeLibraryPresenter(onGuardChange);
  const heading = useRef<HTMLHeadingElement>(null);
  const editing = Boolean(presenter.editor);
  useEffect(() => { heading.current?.focus(); }, [editing]);
  const disabled = isDisabled || presenter.isBusy || presenter.isLoading;
  const active = presenter.snapshot.masters.filter(master => !master.archived);
  const archived = presenter.snapshot.masters.filter(master => master.archived);
  function renderMaster(master: MasterSummary): JSX.Element {
    return <MasterResumeRow key={master.id} master={master} disabled={disabled || Boolean(presenter.loadError)}
      onOpen={() => { void presenter.openPdf({ kind: 'master', id: master.id, revision: master.revision }); }}
      onEdit={() => { void presenter.edit(master.id); }} onRemove={() => presenter.requestRemoveMaster(master)} onRestore={() => presenter.restore(master)} />;
  }
  return <div className="resume-library" aria-busy={presenter.isLoading || (presenter.isBusy && !presenter.pendingPdf)}>
    {presenter.notice && <div className="notice" role="status"><span><Icon name="check" />{presenter.notice}</span><button type="button" className="secondary" onClick={presenter.dismissNotice}>Dismiss</button></div>}
    {presenter.error && !presenter.confirmation && <p className="alert" role="alert">{presenter.error}</p>}
    {presenter.loadError && <div className="alert" role="alert"><p>{presenter.loadError}</p><button type="button" disabled={presenter.isBusy || presenter.isLoading} onClick={() => { void presenter.refresh(); }}>Retry loading library</button></div>}
    {presenter.isLoading && <p role="status">Loading resume library…</p>}
    {presenter.editor ? <MasterResumeEditor presenter={presenter} disabled={disabled} headingRef={heading} /> : <>
      <header className="resume-library-heading">
        <div><div className="resume-library-line"><h2 ref={heading} tabIndex={-1}>Resume library</h2><span className="resume-source-pill">{active.length} master · {presenter.snapshot.tailored.length} tailored</span></div><p>Manage reusable master resumes and application-specific uploads, stored locally. Open PDF sends an original, unsanitized temporary copy to your default viewer outside the app. Copies are removed when the app closes when possible.</p></div>
        <div className="resume-library-actions"><button type="button" className="secondary" disabled={disabled} onClick={presenter.refreshLibrary}><Icon name="replace" />Refresh library</button><button type="button" className="secondary" disabled={disabled} onClick={presenter.detectDuplicates}><Icon name="duplicate" />Detect duplicates</button><button type="button" disabled={disabled || Boolean(presenter.loadError)} onClick={presenter.add}><Icon name="upload" />Add master resume</button></div>
      </header>
      <section className="resume-library-section" aria-labelledby="master-library-heading">
        <header><h3 id="master-library-heading"><Icon name="folder" />Saved master resumes <span className="resume-source-pill">{active.length}</span></h3></header>
        {!presenter.isLoading && !presenter.loadError && active.length === 0 && <p className="resume-library-empty">No master resumes yet. Add a PDF, paste LaTeX or reviewed text, or copy a tailored upload.</p>}
        {active.map(renderMaster)}
      </section>
      <section className="resume-library-section" aria-labelledby="tailored-library-heading">
        <header><h3 id="tailored-library-heading"><Icon name="file" />Saved tailored uploads <span className="resume-source-pill is-neutral">{presenter.snapshot.tailored.length}</span></h3><p>Current files linked to their applications. Copy to Master keeps the application upload unchanged.</p></header>
        {!presenter.isLoading && !presenter.loadError && presenter.snapshot.tailored.length === 0 && <p className="resume-library-empty">No tailored uploads saved yet.</p>}
        {presenter.snapshot.tailored.map(item => <TailoredResumeRow key={item.applicationId} item={item} disabled={disabled || Boolean(presenter.loadError)} onOpen={() => { void presenter.openPdf({ kind: 'tailored', applicationId: item.applicationId, version: item.file.version }); }} onCopy={() => presenter.copyTailored(item)} onRemove={() => presenter.requestRemoveTailored(item)} />)}
      </section>
      {archived.length > 0 && <section className="resume-library-section" aria-labelledby="archived-master-heading"><header><h3 id="archived-master-heading">Archived masters <span className="resume-source-pill is-neutral">{archived.length}</span></h3><p>Existing links are retained. Restore a master to make it selectable again.</p></header>{archived.map(renderMaster)}</section>}
    </>}
    {presenter.pendingPdf && <LibraryPdfConflictDialog key={presenter.pendingPdf.token} stage={presenter.pendingPdf} currentOwner={presenter.currentFileOwner} onAccept={presenter.acceptPdf} onReplaced={presenter.replacedPdf} onCancel={presenter.cancelPendingPdf} />}
    {presenter.confirmation && !presenter.pendingPdf && <Modal title={presenter.confirmation.title} onCancel={presenter.cancelConfirmation}>
      <p>{presenter.confirmation.message}</p>
      {presenter.error && <p className="alert" role="alert">{presenter.error}</p>}
      <div className="actions">{presenter.error && !presenter.editor && <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.refreshLibrary}>Refresh library</button>}<button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.cancelConfirmation}>Keep unchanged</button><button type="button" className="danger" disabled={presenter.isBusy} onClick={presenter.confirmation.execute}>{presenter.isBusy ? 'Saving…' : presenter.confirmation.label}</button></div>
    </Modal>}
    {presenter.duplicates.isOpen && <ResumeDuplicateDialog presenter={presenter.duplicates} />}
  </div>;
}
