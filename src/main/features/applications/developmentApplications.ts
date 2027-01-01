import { applicationInput, emptyApplication, type ApplicationInput } from '../../../shared/contracts/application';
import type { DevelopmentStorage } from '../../infrastructure/developmentStorage';
import type { ApplicationService } from './applicationService';

export function developmentApplicationInputs(): ApplicationInput[] {
  return [
    {
      ...emptyApplication(), position: 'Backend Developer', company: '[Dev sample] Example Software',
      status: 'Resume', employmentType: 'Full-time', workMode: 'Remote', requiredLanguages: ['English'],
      positionRequirement: 'TypeScript, Node.js, SQL, API design, and automated testing.',
      jobDescription: 'Fictional development sample. Build and maintain backend services, review code, and improve reliability.',
    },
    {
      ...emptyApplication(), position: 'QA Automation Engineer', company: '[Dev sample] Example Quality',
      status: 'Interview', interviewStage: 'Technical', employmentType: 'Full-time', workMode: 'Hybrid', requiredLanguages: ['English'],
      positionRequirement: 'Test planning, browser automation, API testing, and continuous integration.',
      jobDescription: 'Fictional development sample. Develop automated checks and collaborate with engineers on release quality.',
    },
    {
      ...emptyApplication(), position: 'Product Designer', company: '[Dev sample] Example Studio',
      status: 'Backlog', employmentType: 'Full-time', workMode: 'Hybrid', requiredLanguages: ['English'],
      positionRequirement: 'Interaction design, accessible interfaces, prototyping, and user research.',
      jobDescription: 'Fictional development sample. Design application workflows and communicate decisions through prototypes.',
    },
  ].map(input => applicationInput.parse(input));
}

/** Seed only a newly created, empty development DB. Never refill deleted samples. */
export function seedDevelopmentApplications(service: ApplicationService, storage: DevelopmentStorage | null, databaseWasMissing = false): number {
  if (!storage || !databaseWasMissing || service.list('All').length > 0) return 0;
  const inputs = developmentApplicationInputs();
  // Keep each application and its audit event on the existing transactional create path.
  for (const input of inputs) service.create(input);
  return inputs.length;
}
