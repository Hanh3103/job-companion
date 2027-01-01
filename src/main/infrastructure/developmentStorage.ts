import { mkdirSync } from 'node:fs';
import path from 'node:path';

interface DevelopmentHost {
  isPackaged: boolean;
  getPath(name: 'userData'): string;
  setPath(name: 'userData' | 'sessionData', value: string): void;
}
export interface DevelopmentStorage {
  databasePath: string;
}

/** The source watcher gets separate storage; packaged and normal launches are unchanged. */
export function configureDevelopmentStorage(host: DevelopmentHost, argv: readonly string[]): DevelopmentStorage | null {
  if (host.isPackaged || !argv.includes('--dev-reload')) return null;
  const directory = path.join(host.getPath('userData'), 'development');
  const sessionDirectory = path.join(directory, 'session');
  const databasePath = path.join(directory, 'applications.sqlite');
  mkdirSync(sessionDirectory, { recursive: true });
  host.setPath('userData', directory);
  host.setPath('sessionData', sessionDirectory);
  return { databasePath };
}
