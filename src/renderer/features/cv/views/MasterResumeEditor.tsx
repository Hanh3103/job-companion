import type { JSX, RefObject } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { ResumeLibraryPresenter } from '../presenters/useResumeLibraryPresenter';
import { fileDescription } from '../models/resumeLibraryPresentation';

export function MasterResumeEditor({ presenter, disabled, headingRef }: {
  presenter: ResumeLibraryPresenter; disabled: boolean; headingRef: RefObject<HTMLHeadingElement | null>;
}): JSX.Element | null {
  const editor = presenter.editor;
  if (!editor) return null;
  const file = editor.fileChange.action === 'clear' ? null : editor.staged?.file ?? editor.originalFile;
  const lineCount = editor.fields.latex ? editor.fields.latex.split('\n').length : 0;
  return <form className="master-resume-editor" onSubmit={event => { event.preventDefault(); void presenter.save(); }}>
    <header className="resume-library-heading">
      <div className="resume-library-line"><button type="button" className="secondary" disabled={disabled} onClick={presenter.back}><Icon name="arrowLeft" />Resume library</button><div><h2 ref={headingRef} tabIndex={-1}>{editor.revision === null ? 'Add master resume' : 'Edit master resume'}</h2><p>Attach a PDF, paste LaTeX source, or keep reviewed resume text.</p></div></div>
      <button type="submit" disabled={disabled}><Icon name="check" />{presenter.isBusy ? 'Working…' : 'Save master resume'}</button>
    </header>
    {presenter.canCheckSaved && <div className="notice"><p>If a save response was lost, check the saved copy without discarding your editor values.</p><button type="button" className="secondary" disabled={disabled} onClick={() => { void presenter.checkSaved(); }}>Check saved copy</button></div>}
    <fieldset disabled={disabled} className="resume-library-section master-metadata">
      <legend>Master resume details</legend>
      <label htmlFor="master-resume-title">Master resume title *<input id="master-resume-title" required maxLength={200} value={editor.fields.title} onChange={event => presenter.change('title', event.target.value)} /></label>
      <label htmlFor="master-resume-focus">Role focus / version note<input id="master-resume-focus" maxLength={200} value={editor.fields.focus} onChange={event => presenter.change('focus', event.target.value)} /></label>
    </fieldset>
    <div className="master-source-grid">
      <section className="resume-library-section" aria-labelledby="master-latex-heading">
        <header className="resume-library-heading"><h3 id="master-latex-heading"><Icon name="edit" />LaTeX source <span className="resume-source-pill is-neutral">{lineCount} {lineCount === 1 ? 'line' : 'lines'}</span></h3><div className="resume-library-actions"><button type="button" className="secondary" disabled={disabled || !editor.fields.latex} onClick={() => presenter.clearSource('latex')}><Icon name="trash" />Clear</button><button type="button" className="secondary" disabled={disabled || !editor.fields.latex.trim()} onClick={() => { void presenter.copyLatex(); }}><Icon name="file" />Copy LaTeX</button></div></header>
        <label htmlFor="master-resume-latex">LaTeX resume source<textarea id="master-resume-latex" className="master-latex-input" rows={18} spellCheck={false} maxLength={60000} disabled={disabled} value={editor.fields.latex} placeholder="Paste or edit your LaTeX source…" onChange={event => presenter.change('latex', event.target.value)} /></label>
        <p>Paste, save, and copy only. LaTeX is never compiled or executed in this app.</p>
      </section>
      <section className="resume-library-section" aria-labelledby="master-reviewed-heading">
        <header className="resume-library-heading">
          <h3 id="master-reviewed-heading"><Icon name="assessment" />PDF extraction</h3>
          <div className="resume-library-actions">
            <span className={'resume-source-pill' + (editor.fields.text.trim() ? '' : ' is-neutral')}>
              {editor.fields.text.trim() ? 'Text entered' : 'Text needed for fit'}
            </span>
            <button
              type="button"
              className="secondary"
              disabled={disabled}
              aria-describedby="pdf-import-disclosure"
              onClick={presenter.importPdf}
            >
              <Icon name="upload" />{presenter.isImportingPdf ? 'Importing PDF…' : 'Import from PDF…'}
            </button>
          </div>
        </header>
        <p id="pdf-import-disclosure">
          PDF text is processed locally to remove common emails, phone numbers, links, and confidently detected addresses and IDs.
          Detection is best effort: names and some personal details may remain. Review and edit before Save.
          Layout and columns may be imperfect; scanned or image-only PDFs may yield little or no text. No OCR or network service is used.
          Encrypted PDFs are not supported. Limits: 8 MiB and 50 pages.
        </p>
        <p>Only saved reviewed text is matched against job terms. For LaTeX, manually copy the plain resume text you want to keep and paste it here; .tex file import and compilation are not supported.</p>
        <label htmlFor="master-resume-text">Reviewed resume text<textarea id="master-resume-text" rows={9} maxLength={60000} disabled={disabled} value={editor.fields.text} onChange={event => presenter.change('text', event.target.value)} /></label>
        <button type="button" className="secondary" disabled={disabled || !editor.fields.text} onClick={() => presenter.clearSource('text')}><Icon name="trash" />Clear reviewed text</button>
        <label htmlFor="master-resume-notes">Notes<textarea id="master-resume-notes" rows={3} maxLength={10000} disabled={disabled} value={editor.fields.notes} onChange={event => presenter.change('notes', event.target.value)} /></label>
      </section>
    </div>
    <section className="resume-library-section" aria-labelledby="master-pdf-heading">
      <header className="resume-library-heading"><h3 id="master-pdf-heading"><Icon name="file" />PDF file</h3><span className={'resume-source-pill' + (file ? '' : ' is-neutral')}>{file ? editor.staged ? 'Staged · Not saved' : 'Saved file' : 'None'}</span></header>
      <div className="master-pdf-picker"><span className="resume-library-icon"><Icon name="upload" size={32} /></span><strong>Choose a master resume PDF</strong><p>PDF only · Up to 8 MiB · Stored locally after Save</p><button type="button" className="secondary" disabled={disabled} onClick={() => { void presenter.choosePdf(); }}><Icon name="folder" />{file ? 'Choose replacement PDF' : 'Choose PDF file'}</button></div>
      {file && <div className="resume-library-row"><div className="resume-library-copy"><strong>{file.name}</strong><p>{fileDescription(file)}</p></div>{/\.pdf$/i.test(file.name) && <button type="button" className="secondary" disabled={disabled} onClick={() => void presenter.openEditorPdf()}>Open PDF</button>}<button type="button" className="secondary danger" disabled={disabled} onClick={presenter.clearPdf}><Icon name="trash" />Clear</button></div>}
      <p>Open PDF launches the original, unsanitized PDF in your default viewer outside the app using a temporary copy. Copies are removed on app exit when possible. An attached file is stored unchanged and is not used directly for fit assessment. Use Import from PDF in the PDF extraction section to extract a separate draft. Previously saved DOC/DOCX files are retained unchanged.</p>
    </section>
    <footer className="resume-library-actions"><span>{presenter.isDirty ? 'Unsaved changes' : 'No unsaved changes'}</span><button type="button" className="secondary" disabled={disabled} onClick={presenter.back}>Cancel</button><button type="submit" disabled={disabled}><Icon name="check" />Save master resume</button></footer>
  </form>;
}
