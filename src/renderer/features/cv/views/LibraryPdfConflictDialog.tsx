import { useId, type JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { useLibraryPdfConflictPresenter, type PdfConflictProps } from '../presenters/useLibraryPdfConflictPresenter';

export function LibraryPdfConflictDialog(props: PdfConflictProps): JSX.Element {
  const presenter = useLibraryPdfConflictPresenter(props);
  const id = useId();
  const selected = presenter.selected;
  return <Modal title="A matching PDF already exists" onCancel={presenter.cancel}>
    <p>The library already has this filename and byte size, including active masters, archived masters, and application uploads. Matching metadata does not prove identical contents.</p>
    <p><strong>{presenter.stage.file.name}</strong> · {presenter.stage.file.size.toLocaleString()} bytes</p>
    <label htmlFor={id + '-owner'}>Saved file to replace
      <select id={id + '-owner'} value={presenter.selection} disabled={presenter.busy || Boolean(presenter.retry)} onChange={event => presenter.setSelection(event.target.value)}>
        {presenter.matches.map((match, index) => <option key={index} value={String(index)}>
          {match.owner.kind === 'master' ? match.archived ? 'Archived master' : 'Master' : 'Application upload'}: {match.label} · {match.file.name} · {match.file.size} bytes
        </option>)}
      </select>
    </label>
    {selected && <p>{presenter.replaceOnSave
      ? 'This replaces the PDF in the current editor only after Save. Existing text, notes, and application links are kept.'
      : 'Replace saved file now changes only the selected entry’s PDF immediately, even if you later discard the current editor. It does not attach this PDF to the current editor, merge resumes, move application links, or change text, dates, or statuses.'}</p>}
    <label htmlFor={id + '-name'}>New filename, including .pdf
      <input id={id + '-name'} maxLength={200} value={presenter.name} disabled={presenter.busy || Boolean(presenter.retry)} onChange={event => presenter.setName(event.target.value)} />
    </label>
    <p>Rename changes only the incoming file’s library filename, not its original file on disk or the master resume title.</p>
    {presenter.busy && <p role="status">Applying PDF choice…</p>}
    {presenter.error && <p className="alert" role="alert">{presenter.error}</p>}
    <div className="actions">
      <button type="button" className="secondary" disabled={presenter.busy} onClick={presenter.cancel}>Cancel upload</button>
      {presenter.retry ? <button type="button" disabled={presenter.busy} onClick={() => void presenter.retry?.()}>Retry same action</button> : <>
        <button type="button" className="secondary" disabled={presenter.busy} onClick={() => void presenter.rename()}>Use new filename</button>
        <button type="button" className="danger" disabled={presenter.busy || !selected} onClick={() => void presenter.replace()}>{presenter.replaceOnSave ? 'Replace on Save' : 'Replace saved file now'}</button>
      </>}
    </div>
  </Modal>;
}
