import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const interviewStyles = readFileSync('src/renderer/features/interview/views/interviewStage.css', 'utf8');
const resumeStyles = readFileSync('src/renderer/features/cv/views/resumeStage.css', 'utf8');
const shellStyles = readFileSync('src/renderer/features/applications/views/applications.css', 'utf8');
test('Interview rounds use the final stacked progress layout', () => {
  const final = interviewStyles.slice(interviewStyles.indexOf('/* Stacked interview progress'));
  assert.match(final, /\.interview-round-list\s*\{\s*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(final, /\.interview-round-row\s*\{\s*grid-template-columns:minmax\(160px,1fr\)/);
  assert.match(final, /\.interview-round-number[^}]*border-radius:50%/);
});
test('Mock and notes workspaces use the requested desktop splits with narrow fallbacks', () => {
  const final = interviewStyles.slice(interviewStyles.indexOf('/* Stacked interview progress'));
  assert.match(final, /question-bank-prep-grid[^}]*grid-template-columns:minmax\(0,5fr\) minmax\(0,7fr\)/);
  assert.match(final, /\.interview-notes-form[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(final, /@media\(max-width:800px\)/);
  assert.match(resumeStyles, /\.resume-workflow-track[^}]*repeat\(4,minmax\(0,1fr\)\)/);
});
test('Mock Interview uses amber step pill, green saved badges, olive AI action, and distinct textarea surfaces', () => {
  const final = interviewStyles.slice(interviewStyles.indexOf('/* Stacked interview progress'));
  assert.match(final, /\.mock-step-pill[^}]*background:var\(--warning-container\)/);
  assert.match(final, /\.mock-success-badge[^}]*background:var\(--success-container\)/);
  assert.match(final, /\.mock-ai-action[^}]*background:var\(--secondary\)/);
  assert.match(final, /\.mock-draft-textarea[^}]*background:var\(--surface-container-lowest\)/);
  assert.match(final, /\.mock-tailored-textarea[^}]*background:var\(--surface-container-low\)/);
  assert.match(final, /\.mock-save-position-button[^}]*background:var\(--primary\)/);
  assert.match(final, /\.mock-mock-saved-badge[^}]*background:var\(--surface-container-high\)/);
});
test('Progress detail shell is full width and job details use seven/five columns', () => {
  assert.match(shellStyles, /\.app-shell:is\(\.is-interview-details,\.is-resume-details\)[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(shellStyles, /max-width:1440px/);
  assert.match(shellStyles, /\.job-reference-grid[^}]*grid-template-columns:minmax\(0,7fr\) minmax\(0,5fr\)/);
});
