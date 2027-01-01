import type { ResumeAiApi } from '../../../shared/contracts/resumeAi';

const unavailable = async () => ({
  ok: false as const,
  code: 'UNAVAILABLE' as const,
  message: 'AI resume features are unavailable.',
});

export const resumeAiClient: ResumeAiApi = {
  tailorResume: (request) => (window.resumeAi ? window.resumeAi.tailorResume(request) : unavailable()),
  assessFit: (request) => (window.resumeAi ? window.resumeAi.assessFit(request) : unavailable()),
  cancel: () => (window.resumeAi ? window.resumeAi.cancel() : unavailable()),
};
