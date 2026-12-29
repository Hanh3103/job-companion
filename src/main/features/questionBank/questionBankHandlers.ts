import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  answerVariantSaveRequest,
  bankQuestionCreateRequest,
  bankQuestionUpdateRequest,
  masterAnswerSaveRequest,
  mockDraftRequest,
  mockDraftSaveRequest,
  questionRefSchema,
  tailorAnswerRequest,
} from '../../../shared/contracts/questionBank';
import { questionBankChannels } from '../../../shared/contracts/questionBankChannels';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import {
  createBankQuestion,
  getMockDraft,
  getQuestionDeleteImpact,
  listAnswerVariantsForQuestion,
  listQuestionSummaries,
  removeBankQuestion,
  saveAnswerVariant,
  saveMasterAnswer,
  saveMockDraft,
  updateBankQuestion,
} from './questionBankStorage';
import type { QuestionTailorService } from './questionTailorService';

export function registerQuestionBankHandlers(
  db: DatabaseSync,
  tailorService: QuestionTailorService,
  trusted: SenderValidator,
): () => void {
  const idSchema = z.string().uuid();
  const disposers = [
    registerTrustedHandler(questionBankChannels.listQuestions, z.undefined(), trusted, () => {
      return listQuestionSummaries(db);
    }),
    registerTrustedHandler(questionBankChannels.createQuestion, bankQuestionCreateRequest, trusted, (input) => {
      return createBankQuestion(db, input);
    }),
    registerTrustedHandler(questionBankChannels.updateQuestion, bankQuestionUpdateRequest, trusted, (input) => {
      return updateBankQuestion(db, input);
    }),
    registerTrustedHandler(questionBankChannels.getDeleteImpact, idSchema, trusted, (id) => {
      return getQuestionDeleteImpact(db, id);
    }),
    registerTrustedHandler(questionBankChannels.removeQuestion, idSchema, trusted, (id) => {
      return removeBankQuestion(db, id);
    }),
    registerTrustedHandler(questionBankChannels.saveMasterAnswer, masterAnswerSaveRequest, trusted, (input) => {
      return saveMasterAnswer(db, input);
    }),
    registerTrustedHandler(questionBankChannels.listVariants, questionRefSchema, trusted, (ref) => {
      return listAnswerVariantsForQuestion(db, ref.source, ref.questionId);
    }),
    registerTrustedHandler(questionBankChannels.saveVariant, answerVariantSaveRequest, trusted, (input) => {
      return saveAnswerVariant(db, input);
    }),
    registerTrustedHandler(questionBankChannels.getMockDraft, mockDraftRequest, trusted, (request) => {
      return getMockDraft(db, request);
    }),
    registerTrustedHandler(questionBankChannels.saveMockDraft, mockDraftSaveRequest, trusted, (input) => {
      return saveMockDraft(db, input);
    }),
    registerTrustedHandler(questionBankChannels.tailorAnswer, tailorAnswerRequest, trusted, (request) => {
      return tailorService.tailor(request);
    }),
    registerTrustedHandler(questionBankChannels.cancelTailor, z.undefined(), trusted, () => {
      return tailorService.cancel();
    }),
  ];
  return () => { for (const dispose of disposers) dispose(); };
}
