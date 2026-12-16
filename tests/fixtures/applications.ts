import { emptyApplication, type Application } from '../../src/shared/contracts/application';

export function makeApplication(overrides: Partial<Application> = {}): Application {
  return {
    ...emptyApplication(),
    id: '00000000-0000-4000-8000-000000000001',
    position: 'Developer',
    company: 'Example Company',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}
