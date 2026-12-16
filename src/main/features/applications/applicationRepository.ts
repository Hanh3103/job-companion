import type { Application } from '../../../shared/contracts/application';

/** Storage contract. No Electron, React, SQL, or provider details belong here. */
export interface ApplicationRepository {
  list(): Application[];
  findById(id: string): Application | null;
  create(application: Application): void;
  update(application: Application): boolean;
  remove(id: string): boolean;
}
