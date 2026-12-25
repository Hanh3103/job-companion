import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { currentDatabaseVersion } from '../../infrastructure/database/openDatabase';

const marker = 'Job Companion isolated demo profile v1';

interface ProfileApplication {
  getPath(name: 'userData' | 'sessionData'): string;
  setPath(name: 'userData' | 'sessionData', value: string): void;
}

export interface DemoProfile {
  directory: string;
  databasePath: string;
  productionDatabasePath: string;
}

function rejectLink(filename: string): void {
  if (lstatSync(filename, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error('Demo profile links are not allowed.');
  }
}

function assertPrivateFile(filename: string): void {
  const entry = lstatSync(filename, { throwIfNoEntry: false });
  if (entry && (!entry.isFile() || entry.nlink !== 1)) {
    throw new Error('Demo database files must be regular, unlinked files.');
  }
}

export function assertDemoProfile(profile: DemoProfile): void {
  rejectLink(profile.directory);
  const realDirectory = realpathSync(profile.directory);
  const productionDirectory = realpathSync(path.dirname(profile.productionDatabasePath));
  if (path.dirname(realDirectory) !== productionDirectory
    || path.basename(realDirectory) !== 'demo-profile-v1'
    || path.resolve(profile.databasePath) !== path.join(path.resolve(profile.directory), 'applications.sqlite')) {
    throw new Error('Invalid isolated demo directory.');
  }
  const markerPath = path.join(profile.directory, 'demo-profile.marker');
  assertPrivateFile(markerPath);
  if (!existsSync(markerPath) || readFileSync(markerPath, 'utf8') !== marker) {
    throw new Error('Unrecognized demo profile.');
  }
  for (const suffix of ['', '-wal', '-shm', '-journal']) assertPrivateFile(profile.databasePath + suffix);
  if (existsSync(profile.databasePath) && existsSync(profile.productionDatabasePath)) {
    const demo = statSync(profile.databasePath);
    const production = statSync(profile.productionDatabasePath);
    if (demo.dev === production.dev && demo.ino === production.ino) {
      throw new Error('Demo and normal databases must be different files.');
    }
  }
}

/** Called before app readiness and before the single-instance lock/session is created. */
export function configureDemoProfile(application: ProfileApplication): DemoProfile {
  const productionDirectory = application.getPath('userData');
  const directory = path.join(productionDirectory, 'demo-profile-v1');
  const databasePath = path.join(directory, 'applications.sqlite');
  rejectLink(directory);
  mkdirSync(directory, { recursive: true });
  const markerPath = path.join(directory, 'demo-profile.marker');
  rejectLink(markerPath);
  if (!existsSync(markerPath)) {
    if (existsSync(databasePath)) throw new Error('An unmarked demo database will not be opened or reset.');
    writeFileSync(markerPath, marker, { flag: 'wx', mode: 0o600 });
  }
  const profile: DemoProfile = {
    directory, databasePath, productionDatabasePath: path.join(productionDirectory, 'applications.sqlite'),
  };
  assertDemoProfile(profile);
  const sessionDirectory = path.join(directory, 'session');
  rejectLink(sessionDirectory);
  mkdirSync(sessionDirectory, { recursive: true });
  if (path.dirname(realpathSync(sessionDirectory)) !== realpathSync(directory)) {
    throw new Error('Demo session must remain in the demo profile.');
  }
  application.setPath('userData', directory);
  application.setPath('sessionData', sessionDirectory);
  return profile;
}

export function assertDemoDatabase(database: DatabaseSync, profile: DemoProfile): void {
  assertDemoProfile(profile);
  if (database.prepare('PRAGMA user_version').get()?.user_version !== currentDatabaseVersion
    || database.prepare('PRAGMA foreign_keys').get()?.foreign_keys !== 1) {
    throw new Error('Demo operations require the current schema and enabled foreign keys.');
  }
  const main = database.prepare('PRAGMA database_list').all().find((row) => row.name === 'main');
  if (typeof main?.file !== 'string' || realpathSync(main.file) !== realpathSync(profile.databasePath)) {
    throw new Error('Demo operation refused outside the isolated database.');
  }
}
