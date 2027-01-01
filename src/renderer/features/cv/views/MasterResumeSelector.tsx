import type { JSX } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { CvDraftPresenter } from '../presenters/useCvDraftPresenter';
import './resumeLibrary.css';

export function MasterResumeSelector({ presenter, disabled, onOpenLibrary, compact = false, onSelectMaster }: {
  presenter: CvDraftPresenter; disabled: boolean; onOpenLibrary: () => void; compact?: boolean; onSelectMaster?: (id: string | null) => void;
}): JSX.Element {
  const options = presenter.masterOptions.filter(master => !master.archived || master.id === presenter.selectedMaster?.id);
  return <div className={'resume-master-selector' + (compact ? ' resume-master-selector-compact' : '')}>
    <label htmlFor="application-master-resume"><span className="resume-master-label">Saved master resume</span><select id="application-master-resume" value={presenter.selectedMaster?.id ?? ''}
      disabled={disabled || presenter.isLoadingMaster || presenter.isSelectingMaster || presenter.isEditing || presenter.isMasterUnconfirmed || Boolean(presenter.selectionError || presenter.masterOptionsError)}
      onChange={event => { const id = event.target.value || null; if (onSelectMaster) onSelectMaster(id); else void presenter.selectMaster(id); }}>
      <option value="">No master selected</option>
      {options.map(master => <option key={master.id} value={master.id}>{master.title}{master.archived ? ' (archived, retained selection)' : ''}{master.hasText ? '' : ' — reviewed text needed'}</option>)}
    </select></label>
    {presenter.isSelectingMaster && <p role="status">Saving master selection…</p>}
    {(presenter.selectionError || presenter.masterOptionsError) && <div className="alert" role="alert"><p>{presenter.selectionError || presenter.masterOptionsError}</p><button type="button" className="secondary" disabled={presenter.isSelectingMaster || presenter.isSaving || presenter.isDeleting || presenter.isLoadingMaster} onClick={() => { void presenter.reloadMasterSelection(); }}>Reload saved selection</button></div>}
    <button type="button" className="secondary" disabled={disabled || presenter.isSelectingMaster} title={compact ? 'Open Resume Library to upload or manage master resumes' : undefined} onClick={onOpenLibrary}><Icon name={compact ? 'upload' : 'folder'} />{compact ? 'Upload master' : 'Manage resume library'}</button>
    {presenter.selectedMaster && !presenter.selectedMaster.hasText && <p>This master has no reviewed text. Add it in the library before assessing fit or copying text into a draft.</p>}
  </div>;
}
