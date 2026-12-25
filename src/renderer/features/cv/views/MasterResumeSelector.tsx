import type { JSX } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { CvDraftPresenter } from '../presenters/useCvDraftPresenter';
import './resumeLibrary.css';

export function MasterResumeSelector({ presenter, disabled, onOpenLibrary }: {
  presenter: CvDraftPresenter; disabled: boolean; onOpenLibrary: () => void;
}): JSX.Element {
  const options = presenter.masterOptions.filter(master => !master.archived || master.id === presenter.selectedMaster?.id);
  return <div className="resume-master-selector">
    <label htmlFor="application-master-resume">Saved master resume<select id="application-master-resume" value={presenter.selectedMaster?.id ?? ''}
      disabled={disabled || presenter.isLoadingMaster || presenter.isSelectingMaster || presenter.isEditing || presenter.isMasterUnconfirmed || Boolean(presenter.selectionError || presenter.masterOptionsError)}
      onChange={event => { void presenter.selectMaster(event.target.value || null); }}>
      <option value="">No master selected</option>
      {options.map(master => <option key={master.id} value={master.id}>{master.title}{master.archived ? ' (archived, retained selection)' : ''}{master.hasText ? '' : ' — reviewed text needed'}</option>)}
    </select></label>
    {presenter.isSelectingMaster && <p role="status">Saving master selection…</p>}
    {(presenter.selectionError || presenter.masterOptionsError) && <div className="alert" role="alert"><p>{presenter.selectionError || presenter.masterOptionsError}</p><button type="button" className="secondary" disabled={presenter.isSelectingMaster || presenter.isSaving || presenter.isDeleting || presenter.isLoadingMaster} onClick={() => { void presenter.reloadMasterSelection(); }}>Reload saved selection</button></div>}
    <button type="button" className="secondary" disabled={disabled || presenter.isSelectingMaster} onClick={onOpenLibrary}><Icon name="folder" />Manage resume library</button>
    {presenter.selectedMaster && !presenter.selectedMaster.hasText && <p>This master has no reviewed text. Add it in the library before assessing fit or copying text into a draft.</p>}
  </div>;
}
