import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import { applicationId } from '../../../shared/contracts/application';
import {
  interviewNotesRequest,
  interviewNotesSaveRequest,
  interviewProgressSaveRequest,
  personalQuestionInput,
  personalQuestionUpdateRequest,
  practiceAnswerGetRequest,
  practiceAnswerSaveRequest,
} from '../../../shared/contracts/interviewPrep';
import { interviewPrepChannels } from '../../../shared/contracts/interviewPrepChannels';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import {
  createPersonalQuestion,
  getInterviewNotes,
  getInterviewProgress,
  getPracticeAnswer,
  listPersonalQuestions,
  removePersonalQuestion,
  saveInterviewNotes,
  saveInterviewProgress,
  savePracticeAnswer,
  updatePersonalQuestion,
} from './interviewStorage';

export function registerInterviewPrepHandlers(db: DatabaseSync, trusted: SenderValidator): () => void {
  const disposers = [
    registerTrustedHandler(interviewPrepChannels.getProgress, applicationId, trusted, (id) => {
      return getInterviewProgress(db, id);
    }),
    registerTrustedHandler(interviewPrepChannels.saveProgress, interviewProgressSaveRequest, trusted, (request) => {
      return saveInterviewProgress(db, request.applicationId, request.round, request.status);
    }),
    registerTrustedHandler(interviewPrepChannels.getNotes, interviewNotesRequest, trusted, (request) => {
      return getInterviewNotes(db, request.applicationId, request.round);
    }),
    registerTrustedHandler(interviewPrepChannels.saveNotes, interviewNotesSaveRequest, trusted, (request) => {
      return saveInterviewNotes(db, request.applicationId, request.round, request.input);
    }),
    registerTrustedHandler(interviewPrepChannels.listQuestions, z.undefined(), trusted, () => {
      return listPersonalQuestions(db);
    }),
    registerTrustedHandler(interviewPrepChannels.createQuestion, personalQuestionInput, trusted, (input) => {
      return createPersonalQuestion(db, input);
    }),
    registerTrustedHandler(interviewPrepChannels.updateQuestion, personalQuestionUpdateRequest, trusted, (request) => {
      return updatePersonalQuestion(db, request.id, request.input);
    }),
    registerTrustedHandler(interviewPrepChannels.removeQuestion, z.string().uuid(), trusted, (id) => {
      return removePersonalQuestion(db, id);
    }),
    registerTrustedHandler(interviewPrepChannels.getAnswer, practiceAnswerGetRequest, trusted, (request) => {
      return getPracticeAnswer(db, request.applicationId, request.source, request.questionId);
    }),
    registerTrustedHandler(interviewPrepChannels.saveAnswer, practiceAnswerSaveRequest, trusted, (request) => {
      return savePracticeAnswer(db, request.applicationId, request.source, request.questionId, request.input);
    }),
  ];
  return () => { for (const dispose of disposers) dispose(); };
}
