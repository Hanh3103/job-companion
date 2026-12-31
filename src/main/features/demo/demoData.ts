import type { DatabaseSync } from 'node:sqlite';
import { emptyApplication, type ApplicationInput } from '../../../shared/contracts/application';
import { ApplicationService } from '../applications/applicationService';
import { SqliteApplicationRepository } from '../applications/sqliteApplicationRepository';
import { ActivityService } from '../activity/activityService';
import { DemoActivityRepository } from './demoActivityRepository';
import { assertDemoDatabase, type DemoProfile } from './demoProfile';

type Definition = readonly [
  ApplicationInput['status'], ApplicationInput['interviewStage'], string, string,
  string, ApplicationInput['workMode'], ApplicationInput['locationCategory'], number | null,
];

const definitions: readonly Definition[] = [
  ['Backlog', '', 'Platform Reliability Engineer', 'Lotus Demo Infrastructure', 'Hà Nội', 'Remote', 'Domestic', 14],
  ['Backlog', '', 'Data Analyst', 'Maple Demo Analytics', 'Berlin', 'Hybrid', 'Overseas', null],
  ['Resume', '', 'Chuyên viên Kiểm thử Tự động (QA)', 'Phương Nam Demo Software', 'Đà Nẵng', 'Hybrid', 'Domestic', 7],
  ['Resume', '', 'Junior Frontend Developer', 'Aurora Demo Studio', 'Tokyo', 'Onsite', 'Overseas', 21],
  ['Interview', 'HR', 'Product Support Engineer', 'Cedar Demo Cloud', 'Hồ Chí Minh', 'Remote', 'Domestic', 10],
  ['Interview', 'Behavioral', 'Senior Product Designer', 'Northstar Demo Design', 'Berlin', 'Hybrid', 'Overseas', 5],
  ['Interview', 'Technical', 'Kỹ sư Phần mềm Backend (Node.js)', 'Ánh Dương Demo Technology', 'Hà Nội', 'Onsite', 'Domestic', 12],
  ['Offer', '', 'Frontend Engineer (Desktop Electron)', 'Mekong Demo Consulting', 'Remote', 'Remote', 'Domestic', 3],
  ['Offer', '', 'Quality Engineering Lead', 'Willow Demo Systems', 'Munich', 'Hybrid', 'Overseas', null],
  ['Rejected', '', 'Phân tích Nghiệp vụ (Business Analyst)', 'Đông Á Demo Services', 'Hồ Chí Minh', 'Hybrid', 'Domestic', -4],
  ['Rejected', '', 'Cloud Infrastructure Engineer', 'Pine Demo Networks', 'Tokyo', 'Onsite', 'Overseas', null],
  ['Discard', '', 'Technical Writer (Part-time)', 'Pacifica Demo Documentation', 'Remote', 'Remote', 'Overseas', null],
  ['Discard', '', 'Mobile Application Developer', 'Harbor Demo Apps', 'Đà Nẵng', 'Onsite', 'Domestic', -2],
];

function calendarDay(now: Date, offset: number): string {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function createDemoApplicationInput(definition: Definition, index: number, now: Date): ApplicationInput {
  const [status, interviewStage, position, company, location, workMode, locationCategory, due] = definition;
  return {
    ...emptyApplication(), position, company: '[Demo] ' + company, status, interviewStage,
    location, workMode, locationCategory,
    submissionRoute: index % 2 ? 'Third-party recruitment site' : 'Company HR portal',
    appliedDate: status === 'Backlog' || index === 2 ? '' : calendarDay(now, -7 - index),
    deadline: due === null ? '' : calendarDay(now, due),
    companyType: index % 2 ? 'Consulting' : 'In-house',
    employmentType: index === 11 ? 'Part-time' : 'Full-time',
    requiredLanguages: locationCategory === 'Domestic' ? ['Vietnamese', 'English'] : ['English'],
    positionRequirement: 'Fictional sample role. JavaScript, TypeScript, communication, and problem solving.',
    jobDescription: 'Fictional demo vacancy. Not a real company, application, assessment, or recruitment event.',
  };
}

interface DemoDataOptions {
  reset: boolean;
  now?: () => Date;
}

/** Only startup calls this, after selecting and validating the dedicated demo profile. */
export function initializeDemoData(
  database: DatabaseSync,
  profile: DemoProfile,
  options: DemoDataOptions,
): void {
  assertDemoDatabase(database, profile);
  const repository = new SqliteApplicationRepository(database);
  const history = new DemoActivityRepository(database);
  const now = (options.now ?? (() => new Date()))();
  const clock = { now: () => now.toISOString() };
  const applications = new ApplicationService(repository, history, clock);
  const activity = new ActivityService(repository, history, clock);
  history.transaction(() => {
    database.exec('CREATE TABLE IF NOT EXISTS demo_metadata (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)');
    const seeded = database.prepare('SELECT value FROM demo_metadata WHERE key=?').get('seed-version');
    if (seeded && seeded.value !== '1') throw new Error('Unsupported demo seed version.');
    if (seeded && !options.reset) return;
    if (!seeded && !options.reset && (repository.list().length > 0
      || database.prepare('SELECT COUNT(*) AS count FROM resume_files').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM resume_progress').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM master_resumes').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM interview_progress').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM interview_prep_notes').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM personal_questions').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM practice_answers').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM master_answers').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM answer_variants').get()?.count !== 0
      || database.prepare('SELECT COUNT(*) AS count FROM mock_answer_drafts').get()?.count !== 0)) {
      throw new Error('Unrecognized demo data. Explicitly reset this isolated profile to replace it.');
    }
    if (options.reset) {
      // This connection was verified against the marked demo profile, never a renderer-supplied path.
      // Foreign keys remove demo events, entries, interviews, and resume drafts together.
      database.exec(
        'DELETE FROM journal_review_evidence; DELETE FROM journal_review_positions; DELETE FROM journal_reviews; ' +
        'DELETE FROM journal_notes; DELETE FROM journal_records; DELETE FROM journal_operations; DELETE FROM journal_positions; ' +
        'UPDATE journal_timeline SET revision = 0 WHERE id = 1; ' +
        'DELETE FROM master_answers; DELETE FROM answer_variants; DELETE FROM mock_answer_drafts; ' +
        'DELETE FROM practice_answers; DELETE FROM interview_prep_notes; DELETE FROM interview_progress; ' +
        'DELETE FROM personal_questions; DELETE FROM applications; DELETE FROM master_resumes; ' +
        'DELETE FROM resume_files; DELETE FROM demo_metadata;',
      );
    }
    definitions.forEach((definition, index) => {
      const [status, interviewStage] = definition;
      const application = applications.create(createDemoApplicationInput(definition, index, now));
      activity.createEntry(application.id, {
        kind: 'note', title: '[Demo] Preparation notes',
        body: 'Fictional example. Prepare a short introduction and a STAR story. Edit or delete this note to practice.',
        dueDate: '', state: 'open',
      });
      if (status === 'Resume' || status === 'Interview') {
        const dueOffset = index === 2 ? -2 : 2;
        const dueDate = index === 3 ? '' : calendarDay(now, dueOffset);
        activity.createEntry(application.id, {
          kind: index % 2 ? 'followUp' : 'nextStep',
          title: status === 'Resume' ? '[Demo] Review tailored resume' : '[Demo] Prepare for the next round',
          body: 'Fictional follow-up for reviewing open, overdue, undated, and done entries.',
          dueDate,
          state: index === 5 ? 'done' : 'open',
        });
      }
      if (status === 'Interview') {
        activity.createInterview(application.id, {
          title: '[Demo] ' + interviewStage + ' interview',
          localDate: calendarDay(now, index - 2), localTime: '10:00',
          timeZone: 'UTC', utcOffset: '+00:00', status: 'scheduled', round: interviewStage,
          notes: 'Fictional interview, explicitly scheduled at 10:00 UTC.',
        });
      }
    });
    database.prepare('INSERT INTO demo_metadata(key,value) VALUES(?,?)').run('seed-version', '1');
  });
}
