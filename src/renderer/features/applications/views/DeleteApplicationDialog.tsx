import type { JSX } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import { Modal } from '../../../components/ui/Modal';

interface DeleteApplicationDialogProps {
  application: Application;
  isDeleting: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteApplicationDialog({
  application, isDeleting, error, onCancel, onConfirm,
}: DeleteApplicationDialogProps): JSX.Element {
  let deleteLabel = error ? 'Retry delete' : 'Delete application';
  if (isDeleting) deleteLabel = 'Deleting…';

  return (
    <Modal title="Delete application?" onCancel={onCancel}>
      <p>Delete {application.position} at {application.company}?</p>
      <p>This cannot be undone. All interviews, personal entries, and activity history for this application will be deleted, together with round status labels, prep notes, and practice answers. Unsaved edits will also be discarded.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" autoFocus disabled={isDeleting} onClick={onCancel}>Cancel</button>
        <button type="button" className="danger" disabled={isDeleting} onClick={onConfirm}>
          {deleteLabel}
        </button>
      </div>
    </Modal>
  );
}
