import {
  applicationInput,
  type Application,
  type ApplicationApi,
  type Result,
} from '../../../shared/contracts/application';

/** Reuse the narrow update API without putting record metadata into its strict payload. */
export async function updateApplicationStatus(
  client: ApplicationApi,
  application: Application,
  status: Application['status'],
): Promise<Result<Application>> {
  const { id, createdAt: _createdAt, updatedAt: _updatedAt, ...input } = application;
  const validation = applicationInput.safeParse({ ...input, status });

  if (!validation.success) {
    return { ok: false, code: 'VALIDATION', message: 'Select a valid application status.' };
  }
  if (application.status === status) {
    return { ok: true, data: application };
  }

  return client.update(id, validation.data);
}
