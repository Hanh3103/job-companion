import { ipcRenderer } from 'electron';
import type { InterviewPrepApi } from '../shared/contracts/interviewPrep';
import { interviewPrepChannels } from '../shared/contracts/interviewPrepChannels';

export function createInterviewPrepBridge(): InterviewPrepApi {
  return {
    getProgress: (applicationId) =>
      ipcRenderer.invoke(interviewPrepChannels.getProgress, applicationId),
    saveProgress: (applicationId, round, status) =>
      ipcRenderer.invoke(interviewPrepChannels.saveProgress, { applicationId, round, status }),
    getNotes: (applicationId, round) =>
      ipcRenderer.invoke(interviewPrepChannels.getNotes, { applicationId, round }),
    saveNotes: (applicationId, round, input) =>
      ipcRenderer.invoke(interviewPrepChannels.saveNotes, { applicationId, round, input }),
    listQuestions: () => ipcRenderer.invoke(interviewPrepChannels.listQuestions),
    createQuestion: (input) => ipcRenderer.invoke(interviewPrepChannels.createQuestion, input),
    updateQuestion: (id, input) =>
      ipcRenderer.invoke(interviewPrepChannels.updateQuestion, { id, input }),
    removeQuestion: (id) => ipcRenderer.invoke(interviewPrepChannels.removeQuestion, id),
    getAnswer: (applicationId, source, questionId) =>
      ipcRenderer.invoke(interviewPrepChannels.getAnswer, { applicationId, source, questionId }),
    saveAnswer: (applicationId, source, questionId, input) =>
      ipcRenderer.invoke(interviewPrepChannels.saveAnswer, { applicationId, source, questionId, input }),
  };
}
