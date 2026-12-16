import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { emptyEntry, emptyInterview } from '../src/shared/contracts/activity';
import { EntryForm } from '../src/renderer/features/activity/views/EntryForm';
import { InterviewForm } from '../src/renderer/features/activity/views/InterviewForm';
import { DeleteApplicationDialog } from '../src/renderer/features/applications/views/DeleteApplicationDialog';
import { makeApplication } from './fixtures/applications';

const noAction = (): void => {};

test('entry forms escape personal text and distinguish notes from date-only follow-ups', () => {
  const note = renderToStaticMarkup(
    <EntryForm values={{ ...emptyEntry(), body: '<script>alert(1)</script>' }} errors={{}} error="" isEditing={false}
      isBusy={false} onChange={noAction} onSave={noAction} onCancel={noAction} />,
  );
  assert.equal(note.includes('<script>'), false);
  assert.ok(note.includes('&lt;script&gt;'));
  assert.equal(note.includes('entry-due'), false);
  const followUp = renderToStaticMarkup(
    <EntryForm values={{ ...emptyEntry(), kind: 'followUp' }} errors={{}} error="" isEditing={false}
      isBusy={false} onChange={noAction} onSave={noAction} onCancel={noAction} />,
  );
  assert.ok(followUp.includes('type="date"'));
  assert.ok(followUp.includes('entry-state'));
});

test('interview forms show timezone and offset and disable writes while busy', () => {
  const markup = renderToStaticMarkup(
    <InterviewForm values={emptyInterview()} errors={{ localTime: 'Invalid wall time' }} error="Review the form."
      isBusy onChange={noAction} onSave={noAction} onCancel={noAction} />,
  );
  assert.ok(markup.includes('interview-zone'));
  assert.ok(markup.includes('interview-offset'));
  assert.ok(markup.includes('Invalid wall time'));
  assert.ok(markup.includes('disabled=""'));
  assert.equal(markup.includes('calendar integration'), false);
});

test('application deletion warns about interview, entry, and activity cascades', () => {
  const markup = renderToStaticMarkup(
    <DeleteApplicationDialog application={makeApplication()} isDeleting={false} error="" onCancel={noAction} onConfirm={noAction} />,
  );
  assert.ok(markup.includes('All interviews, personal entries, and activity history'));
});
