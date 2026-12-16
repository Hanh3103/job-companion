import type { ApplicationApi } from '../../../shared/contracts/application';

/** The only frontend module that knows about the Electron application bridge. */
export const applicationClient: ApplicationApi = {
  list: (filter) => window.applications.list(filter),
  create: (input) => window.applications.create(input),
  update: (id, input) => window.applications.update(id, input),
  remove: (id) => window.applications.remove(id),
};
