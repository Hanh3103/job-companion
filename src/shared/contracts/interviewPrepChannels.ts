// Runtime-safe constants for the sandboxed preload; no schema imports.
export const interviewPrepChannels = {
  getProgress: 'interviewPrep:getProgress',
  saveProgress: 'interviewPrep:saveProgress',
  getNotes: 'interviewPrep:getNotes',
  saveNotes: 'interviewPrep:saveNotes',
  listQuestions: 'interviewPrep:listQuestions',
  createQuestion: 'interviewPrep:createQuestion',
  updateQuestion: 'interviewPrep:updateQuestion',
  removeQuestion: 'interviewPrep:removeQuestion',
  getAnswer: 'interviewPrep:getAnswer',
  saveAnswer: 'interviewPrep:saveAnswer',
} as const;
