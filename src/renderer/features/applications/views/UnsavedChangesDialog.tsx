import type { JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';

interface UnsavedChangesDialogProps {
  onKeepEditing: () => void;
  onDiscard: () => void;
}

export function UnsavedChangesDialog({ onKeepEditing, onDiscard }: UnsavedChangesDialogProps): JSX.Element {
  return (
    <Modal title="Discard unsaved changes?" onCancel={onKeepEditing}>
      <p>Your unsaved edits will be lost.</p>
      <div className="actions">
        <button type="button" className="secondary" autoFocus onClick={onKeepEditing}>Keep editing</button>
        <button type="button" className="danger" onClick={onDiscard}>Discard changes</button>
      </div>
    </Modal>
  );
}
