import type { Interview } from '../../../shared/contracts/activity';
import type { Result } from '../../../shared/contracts/application';
import type { InterviewPrepApi } from '../../../shared/contracts/interviewPrep';

export interface InterviewScreenApi extends InterviewPrepApi {
  listInterviews(applicationId: string): Promise<Result<Interview[]>>;
}

export const interviewClient: InterviewScreenApi = {
  getProgress: (applicationId) => window.interviewPrep.getProgress(applicationId),
  saveProgress: (applicationId, round, status) =>
    window.interviewPrep.saveProgress(applicationId, round, status),
  getNotes: (applicationId, round) => window.interviewPrep.getNotes(applicationId, round),
  saveNotes: (applicationId, round, input) =>
    window.interviewPrep.saveNotes(applicationId, round, input),
  listQuestions: () => window.interviewPrep.listQuestions(),
  createQuestion: (input) => window.interviewPrep.createQuestion(input),
  updateQuestion: (id, input) => window.interviewPrep.updateQuestion(id, input),
  removeQuestion: (id) => window.interviewPrep.removeQuestion(id),
  getAnswer: (applicationId, source, questionId) =>
    window.interviewPrep.getAnswer(applicationId, source, questionId),
  saveAnswer: (applicationId, source, questionId, input) =>
    window.interviewPrep.saveAnswer(applicationId, source, questionId, input),
  listInterviews: async (applicationId) => {
    const result = await window.activity.forApplication(applicationId);
    if (!result.ok) return result;
    return { ok: true, data: result.data.interviews };
  },
};
