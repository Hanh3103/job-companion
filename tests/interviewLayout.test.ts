import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const interviewStyles = readFileSync('src/renderer/features/interview/views/interviewStage.css', 'utf8');
const resumeStyles = readFileSync('src/renderer/features/cv/views/resumeStage.css', 'utf8');

test('Interview progress distributes rounds across wide and medium layouts', () => {
  assert.match(interviewStyles, /\.interview-round-list\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);\s*gap:\s*12px;/);
  assert.match(interviewStyles, /@media\s*\(max-width:\s*900px\)\s*\{\s*\.interview-round-list\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
});

test('Interview progress stacks at the same narrow breakpoint as Resume', () => {
  assert.match(interviewStyles, /@media\s*\(max-width:\s*680px\)\s*\{\s*\.interview-round-list,[^{]+\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(resumeStyles, /@media\s*\(max-width:\s*680px\)\s*\{\s*\.resume-progress-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(interviewStyles, /\.interview-round-row\s*\{\s*display:\s*grid;\s*align-content:\s*start;\s*gap:\s*8px;\s*padding:\s*12px;/);
});

test('Interview heading copy does not force the action group into a grid', () => {
  assert.match(interviewStyles, /\.interview-section-heading\s*>\s*div:first-child,/);
  assert.doesNotMatch(interviewStyles, /\.interview-section-heading\s*>\s*div\s*[,\{]/);
  assert.match(interviewStyles, /\.interview-actions,[^{]+\{\s*display:\s*flex;\s*flex-wrap:\s*wrap;\s*align-items:\s*center;\s*gap:\s*8px;/);
});
