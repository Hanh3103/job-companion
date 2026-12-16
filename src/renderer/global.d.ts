import type { ApplicationApi } from '../shared/contracts/application';

declare global {
  interface Window {
    applications: ApplicationApi;
  }
}

export {};
