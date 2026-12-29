import { ipcRenderer } from 'electron';
import type { Result } from '../shared/contracts/application';
import type { QuestionSource } from '../shared/contracts/interviewPrep';
import type {
  AnswerVariant,
  AnswerVariantSaveRequest,
  BankQuestionCreateRequest,
  BankQuestionUpdateRequest,
  MasterAnswer,
  MasterAnswerSaveRequest,
  MockAnswerDraft,
  MockDraftRequest,
  MockDraftSaveRequest,
  QuestionDeleteImpact,
  QuestionSummary,
  TailorAnswerRequest,
  TailorAnswerResponse,
} from '../shared/contracts/questionBank';
import { questionBankChannels } from '../shared/contracts/questionBankChannels';

export interface QuestionBankApi {
  listQuestions(): Promise<Result<QuestionSummary[]>>;
  createQuestion(input: BankQuestionCreateRequest): Promise<Result<QuestionSummary>>;
  updateQuestion(input: BankQuestionUpdateRequest): Promise<Result<QuestionSummary>>;
  getDeleteImpact(id: string): Promise<Result<QuestionDeleteImpact>>;
  removeQuestion(id: string): Promise<Result<null>>;
  saveMasterAnswer(input: MasterAnswerSaveRequest): Promise<Result<MasterAnswer | null>>;
  listVariants(source: QuestionSource, questionId: string): Promise<Result<AnswerVariant[]>>;
  saveVariant(input: AnswerVariantSaveRequest): Promise<Result<AnswerVariant>>;
  getMockDraft(request: MockDraftRequest): Promise<Result<MockAnswerDraft | null>>;
  saveMockDraft(input: MockDraftSaveRequest): Promise<Result<MockAnswerDraft>>;
  tailorAnswer(request: TailorAnswerRequest): Promise<Result<TailorAnswerResponse>>;
  cancelTailor(): Promise<Result<null>>;
}

export function createQuestionBankBridge(): QuestionBankApi {
  return {
    listQuestions: () => ipcRenderer.invoke(questionBankChannels.listQuestions),
    createQuestion: (input) => ipcRenderer.invoke(questionBankChannels.createQuestion, input),
    updateQuestion: (input) => ipcRenderer.invoke(questionBankChannels.updateQuestion, input),
    getDeleteImpact: (id) => ipcRenderer.invoke(questionBankChannels.getDeleteImpact, id),
    removeQuestion: (id) => ipcRenderer.invoke(questionBankChannels.removeQuestion, id),
    saveMasterAnswer: (input) => ipcRenderer.invoke(questionBankChannels.saveMasterAnswer, input),
    listVariants: (source, questionId) => ipcRenderer.invoke(questionBankChannels.listVariants, { source, questionId }),
    saveVariant: (input) => ipcRenderer.invoke(questionBankChannels.saveVariant, input),
    getMockDraft: (request) => ipcRenderer.invoke(questionBankChannels.getMockDraft, request),
    saveMockDraft: (input) => ipcRenderer.invoke(questionBankChannels.saveMockDraft, input),
    tailorAnswer: (request) => ipcRenderer.invoke(questionBankChannels.tailorAnswer, request),
    cancelTailor: () => ipcRenderer.invoke(questionBankChannels.cancelTailor),
  };
}
