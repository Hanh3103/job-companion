// Runtime-safe constants for the sandboxed preload; no schema imports.
export const questionBankChannels = {
  listQuestions: 'questionBank:listQuestions',
  createQuestion: 'questionBank:createQuestion',
  updateQuestion: 'questionBank:updateQuestion',
  getDeleteImpact: 'questionBank:getDeleteImpact',
  removeQuestion: 'questionBank:removeQuestion',
  saveMasterAnswer: 'questionBank:saveMasterAnswer',
  listVariants: 'questionBank:listVariants',
  saveVariant: 'questionBank:saveVariant',
  getMockDraft: 'questionBank:getMockDraft',
  saveMockDraft: 'questionBank:saveMockDraft',
  tailorAnswer: 'questionBank:tailorAnswer',
  cancelTailor: 'questionBank:cancelTailor',
} as const;
