import type { QuestionBankApi } from '../../../preload/questionBankBridge';

const unavailable = async () => ({
  ok: false as const,
  code: 'STORAGE' as const,
  message: 'Question Bank storage is unavailable.',
});

export const questionBankClient: QuestionBankApi = {
  listQuestions: () => (window.questionBank ? window.questionBank.listQuestions() : unavailable()),
  createQuestion: (input) => (window.questionBank ? window.questionBank.createQuestion(input) : unavailable()),
  updateQuestion: (input) => (window.questionBank ? window.questionBank.updateQuestion(input) : unavailable()),
  getDeleteImpact: (id) => (window.questionBank ? window.questionBank.getDeleteImpact(id) : unavailable()),
  removeQuestion: (id) => (window.questionBank ? window.questionBank.removeQuestion(id) : unavailable()),
  saveMasterAnswer: (input) => (window.questionBank ? window.questionBank.saveMasterAnswer(input) : unavailable()),
  listVariants: (source, questionId) => (
    window.questionBank ? window.questionBank.listVariants(source, questionId) : unavailable()
  ),
  saveVariant: (input) => (window.questionBank ? window.questionBank.saveVariant(input) : unavailable()),
  getMockDraft: (request) => (window.questionBank ? window.questionBank.getMockDraft(request) : unavailable()),
  saveMockDraft: (input) => (window.questionBank ? window.questionBank.saveMockDraft(input) : unavailable()),
  tailorAnswer: (request) => (window.questionBank ? window.questionBank.tailorAnswer(request) : unavailable()),
  cancelTailor: () => (window.questionBank ? window.questionBank.cancelTailor() : unavailable()),
};
