import type { DatabaseSync } from 'node:sqlite';
import { applicationId } from '../../../shared/contracts/application';
import {
  resumeProgressInput,
  type ResumeProgress,
} from '../../../shared/contracts/resumeProgress';
import { OperationError } from '../../infrastructure/ipc/operationError';

export function getResumeProgress(db: DatabaseSync, id: string): ResumeProgress {
  applicationId.parse(id);

  if (!db.prepare('SELECT id FROM applications WHERE id=?').get(id)) {
    throw new OperationError('NOT_FOUND', 'This application no longer exists.');
  }

  const row = db.prepare('SELECT data FROM resume_progress WHERE application_id=?').get(id);
  return row ? resumeProgressInput.parse(JSON.parse(String(row.data))) : {};
}

export function saveResumeProgress(
  db: DatabaseSync,
  id: string,
  input: ResumeProgress,
): ResumeProgress {
  const validated = resumeProgressInput.parse(input);
  const merged = resumeProgressInput.parse({
    ...getResumeProgress(db, id),
    ...validated,
  });

  if (merged.master == null) delete merged.master;
  if (merged.fit == null) delete merged.fit;
  if (merged.tailored == null) delete merged.tailored;
  if (merged.apply == null) delete merged.apply;

  db.prepare(
    'INSERT INTO resume_progress(application_id,data,updated_at) VALUES(?,?,?) '
      + 'ON CONFLICT(application_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at',
  ).run(id, JSON.stringify(merged), new Date().toISOString());

  return merged;
}
