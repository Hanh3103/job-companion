import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { emptyApplication } from '../src/shared/contracts/application';
import { getEntryInput, getInterviewInput, type InterviewInput } from '../src/shared/contracts/activity';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { ActivityService } from '../src/main/features/activity/activityService';
import { OperationError } from '../src/main/infrastructure/ipc/operationError';

const input = { ...emptyApplication(), position: 'Developer', company: 'Example Company' };
const interviewInput: InterviewInput = {
  title: 'Technical round', localDate: '2027-01-15', localTime: '10:00',
  timeZone: 'UTC', utcOffset: '+00:00', status: 'scheduled', notes: '',
};

function services(database: DatabaseSync) {
  const repository = new SqliteApplicationRepository(database);
  const history = new SqliteActivityRepository(database);
  const applications = new ApplicationService(repository, history);
  const activity = new ActivityService(repository, history);
  return { repository, history, applications, activity };
}

function withDatabase(run: (database: DatabaseSync) => void): void {
  const database = openDatabase(':memory:');
  try { run(database); } finally { database.close(); }
}

function rejectEvents(database: DatabaseSync): void {
  database.exec("CREATE TRIGGER reject_events BEFORE INSERT ON application_events BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
}

test('fresh databases have the current version and enabled foreign keys', () => {
  withDatabase((database) => {
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.equal(database.prepare('PRAGMA foreign_keys').get()?.foreign_keys, 1);
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  });
});

test('version-one upgrade preserves exact application data and creates no invented events', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-upgrade-'));
  const filename = path.join(directory, 'applications.sqlite');
  const id = '00000000-0000-4000-8000-000000000001';
  let database: DatabaseSync | undefined;
  try {
    database = new DatabaseSync(filename);
    database.exec('CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL); PRAGMA user_version=1;');
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run(id, JSON.stringify(input), 'original-created', 'original-updated');
    database.close();
    database = undefined;
    database = openDatabase(filename);
    assert.deepEqual({ ...database.prepare('SELECT * FROM applications WHERE id=?').get(id) }, {
      id, data: JSON.stringify(input), created_at: 'original-created', updated_at: 'original-updated',
    });
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM application_events').get()?.count, 0);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    database.close();
    database = undefined;
    database = openDatabase(filename);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM applications').get()?.count, 1);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a failed migration rolls back its tables and version without resetting applications', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-migration-failure-'));
  const filename = path.join(directory, 'applications.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = new DatabaseSync(filename);
    database.exec('CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE TABLE interviews(conflict TEXT); PRAGMA user_version=1;');
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('preserved', '{}', 'created', 'updated');
    database.close();
    database = undefined;
    assert.throws(() => openDatabase(filename));
    database = new DatabaseSync(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 1);
    assert.equal(database.prepare('SELECT id FROM applications').get()?.id, 'preserved');
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='application_events'").get()?.count, 0);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('application writes create history atomically; no-op saves create no event', () => {
  withDatabase((database) => {
    const { applications, history } = services(database);
    const record = applications.create(input);
    assert.equal(history.events(record.id).length, 1);
    const updated = applications.update(record.id, { ...input, status: 'Resume', location: 'Hà Nội' });
    assert.equal(history.events(record.id).length, 3);
    assert.equal(updated.createdAt, record.createdAt);
    applications.update(record.id, { ...input, status: 'Resume', location: 'Hà Nội' });
    assert.equal(history.events(record.id).length, 3);
  });
});

test('an audit failure rolls back application create and update', () => {
  withDatabase((database) => {
    const { applications, repository, history } = services(database);
    rejectEvents(database);
    assert.throws(() => applications.create(input));
    assert.deepEqual(repository.list(), []);
    database.exec('DROP TRIGGER reject_events');
    const record = applications.create(input);
    rejectEvents(database);
    assert.throws(() => applications.update(record.id, { ...input, status: 'Offer' }));
    assert.deepEqual(repository.findById(record.id), record);
    assert.equal(history.events(record.id).length, 1);
  });
});

test('multiple interviews can be rescheduled or completed without rewriting their creation time', () => {
  withDatabase((database) => {
    const { applications, activity } = services(database);
    const application = applications.create(input);
    const first = activity.createInterview(application.id, interviewInput);
    activity.createInterview(application.id, { ...interviewInput, title: 'Second round' });
    const updated = activity.updateInterview(application.id, first.id, {
      ...getInterviewInput(first), localDate: '2027-01-16', status: 'completed',
    });
    assert.equal(updated.createdAt, first.createdAt);
    assert.equal(updated.startsAt, '2027-01-16T10:00:00.000Z');
    const bundle = activity.forApplication(application.id);
    assert.equal(bundle.interviews.length, 2);
    assert.ok(bundle.events.some((event) => event.summary.includes('Rescheduled from')));
    const eventCount = bundle.events.length;
    activity.updateInterview(application.id, updated.id, getInterviewInput(updated));
    assert.equal(activity.forApplication(application.id).events.length, eventCount);
  });
});

test('entry ownership is enforced; edits and deletions retain immutable system events', () => {
  withDatabase((database) => {
    const { applications, activity } = services(database);
    const first = applications.create(input);
    const second = applications.create({ ...input, company: 'Second Example' });
    const entry = activity.createEntry(first.id, {
      kind: 'followUp', title: 'Ask about the next round', body: '', dueDate: '2027-01-18', state: 'open',
    });
    assert.throws(() => activity.updateEntry(second.id, entry.id, getEntryInput(entry)), OperationError);
    assert.throws(() => activity.removeEntry(second.id, entry.id), OperationError);
    const interview = activity.createInterview(first.id, interviewInput);
    assert.throws(() => activity.updateInterview(second.id, interview.id, getInterviewInput(interview)), OperationError);
    assert.throws(() => activity.updateEntry(first.id, entry.id, { ...getEntryInput(entry), kind: 'nextStep' }), OperationError);
    const updated = activity.updateEntry(first.id, entry.id, { ...getEntryInput(entry), state: 'done' });
    assert.equal(updated.createdAt, entry.createdAt);
    const before = activity.forApplication(first.id).events;
    activity.removeEntry(first.id, entry.id);
    const after = activity.forApplication(first.id);
    assert.equal(after.entries.length, 0);
    assert.equal(after.events.length, before.length + 1);
    for (const event of before) assert.ok(after.events.some((saved) => saved.id === event.id && saved.summary === event.summary));
  });
});

test('audit failure restores deleted entries and prevents orphan interview writes', () => {
  withDatabase((database) => {
    const { applications, activity } = services(database);
    const application = applications.create(input);
    const entry = activity.createEntry(application.id, { kind: 'note', title: 'Prepare', body: 'Retain me', dueDate: '', state: 'open' });
    rejectEvents(database);
    assert.throws(() => activity.removeEntry(application.id, entry.id));
    assert.throws(() => activity.createInterview(application.id, interviewInput));
    const after = activity.forApplication(application.id);
    assert.deepEqual(after.entries, [entry]);
    assert.equal(after.interviews.length, 0);
  });
});

test('deleting an application cascades all its data but leaves another application intact', () => {
  withDatabase((database) => {
    const { applications, activity } = services(database);
    const first = applications.create(input);
    const second = applications.create(input);
    activity.createInterview(first.id, interviewInput);
    activity.createEntry(first.id, { kind: 'nextStep', title: 'Prepare examples', body: '', dueDate: '', state: 'open' });
    applications.remove(first.id);
    const snapshot = activity.dashboard();
    assert.deepEqual(snapshot.applications.map((record) => record.id), [second.id]);
    assert.deepEqual(snapshot.interviews, []);
    assert.deepEqual(snapshot.entries, []);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM application_events WHERE application_id=?').get(first.id)?.count, 0);
    assert.equal(activity.forApplication(second.id).events.length, 1);
  });
});

test('a failure during a deletion cascade rolls back the entire application deletion', () => {
  withDatabase((database) => {
    const { applications, activity, repository } = services(database);
    const application = applications.create(input);
    activity.createInterview(application.id, interviewInput);
    const before = activity.forApplication(application.id);
    database.exec("CREATE TRIGGER stop_cascade BEFORE DELETE ON interviews BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
    assert.throws(() => applications.remove(application.id));
    assert.deepEqual(repository.findById(application.id), application);
    assert.deepEqual(activity.forApplication(application.id), before);
  });
});

test('interviews, entries, history, and dashboard data survive a file-backed reopen', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-activity-reopen-'));
  const filename = path.join(directory, 'applications.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = openDatabase(filename);
    const first = services(database);
    const application = first.applications.create(input);
    first.activity.createInterview(application.id, interviewInput);
    first.activity.createEntry(application.id, {
      kind: 'note', title: 'Research', body: 'Personal notes', dueDate: '', state: 'open',
    });
    first.activity.createEntry(application.id, {
      kind: 'followUp', title: 'Send a follow-up', body: '', dueDate: '2027-01-18', state: 'open',
    });
    const bundle = first.activity.forApplication(application.id);
    const dashboard = first.activity.dashboard();
    database.close();
    database = undefined;
    database = openDatabase(filename);
    const reopened = services(database);
    assert.deepEqual(reopened.activity.forApplication(application.id), bundle);
    assert.deepEqual(reopened.activity.dashboard(), dashboard);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('saved schedules remain readable without reinterpreting current timezone rules', () => {
  withDatabase((database) => {
    const { applications, activity } = services(database);
    const application = applications.create(input);
    const interview = activity.createInterview(application.id, interviewInput);
    const savedInput = { ...getInterviewInput(interview), timeZone: 'Retired/Timezone' };
    database.prepare('UPDATE interviews SET data=? WHERE id=?').run(JSON.stringify(savedInput), interview.id);
    const saved = activity.forApplication(application.id).interviews[0];
    assert.equal(saved?.startsAt, interview.startsAt);
    assert.ok(saved);
    const updated = activity.updateInterview(application.id, interview.id, {
      ...getInterviewInput(saved), notes: 'Retain saved instant', status: 'completed',
    });
    assert.equal(updated.startsAt, interview.startsAt);
    assert.throws(() => activity.updateInterview(application.id, interview.id, {
      ...getInterviewInput(updated), localDate: '2027-01-16',
    }), OperationError);
  });
});

test('audit failure rolls back interview edits as well as their history', () => {
  withDatabase((database) => {
    const { applications, activity } = services(database);
    const application = applications.create(input);
    const interview = activity.createInterview(application.id, interviewInput);
    const before = activity.forApplication(application.id);
    rejectEvents(database);
    assert.throws(() => activity.updateInterview(application.id, interview.id, {
      ...getInterviewInput(interview), localDate: '2027-01-16',
    }));
    assert.deepEqual(activity.forApplication(application.id), before);
  });
});
