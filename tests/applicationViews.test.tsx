import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { statuses } from '../src/shared/contracts/application';
import { buildPipelineColumns } from '../src/renderer/features/applications/models/applicationPipeline';
import { ApplicationBoard } from '../src/renderer/features/applications/views/ApplicationBoard';
import { ApplicationList } from '../src/renderer/features/applications/views/ApplicationList';
import { defaultPipelineQuery } from '../src/renderer/features/applications/models/applicationPipeline';
import { ApplicationDetails } from '../src/renderer/features/applications/views/ApplicationDetails';
import { PipelineToolbar } from '../src/renderer/features/applications/views/PipelineToolbar';
import { AppSidebar } from '../src/renderer/components/layout/AppSidebar';
import { makeApplication } from './fixtures/applications';

const noAction = (): void => {};

test('the board renders every stage and a saved card once with separate controls', () => {
  const application = makeApplication();
  const markup = renderToStaticMarkup(
    <ApplicationBoard
      columns={buildPipelineColumns([application], 'All')}
      isDisabled={false}
      updatingApplicationId={null}
      onSelect={noAction}
      onStatusChange={noAction}
    />,
  );
  for (const status of statuses) assert.ok(markup.includes('stage-heading-' + status));
  assert.equal((markup.match(/<article class="application-card"/g) ?? []).length, 1);
  assert.match(markup, /tabindex="0"/);
  const buttonStart = markup.indexOf('<button');
  const buttonEnd = markup.indexOf('</button>', buttonStart);
  assert.ok(buttonStart >= 0 && buttonEnd > buttonStart);
  assert.equal(markup.slice(buttonStart, buttonEnd).includes('<select'), false);
  assert.ok(markup.indexOf('<select', buttonEnd) > buttonEnd);
  assert.match(markup, /Status for Developer at Example Company/);
});

test('the list renders the same record and disables mutation controls while busy', () => {
  const application = makeApplication();
  const markup = renderToStaticMarkup(
    <ApplicationList
      applications={[application]}
      isDisabled
      updatingApplicationId={application.id}
      onSelect={noAction}
      onStatusChange={noAction}
    />,
  );
  assert.match(markup, /Saving status/);
  assert.equal((markup.match(/disabled=""/g) ?? []).length, 2);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /No deadline/);
});

test('details preserve Unicode, show optional blanks, and escape untrusted text', () => {
  const application = makeApplication({
    position: 'Kỹ sư phần mềm',
    applicationLink: 'https://example.com/jobs/1',
    jobDescription: '<script>alert(1)</script>',
  });
  const markup = renderToStaticMarkup(
    <ApplicationDetails application={application} isDisabled={false} onEdit={noAction} onDelete={noAction} />,
  );
  assert.ok(markup.includes('Kỹ sư phần mềm'));
  assert.match(markup, /Not specified/);
  assert.match(markup, /&lt;script&gt;/);
  assert.equal(markup.includes('<script>'), false);
  assert.equal(markup.includes('<a '), false);
  for (const label of ['Required languages', 'Position requirements', 'Job description', 'Deadline']) {
    assert.ok(markup.includes(label));
  }
});

test('toolbar exposes the selected view, filters, and actual record counts', () => {
  const markup = renderToStaticMarkup(
    <PipelineToolbar
      query={{ ...defaultPipelineQuery, status: 'Resume', workMode: 'Remote' }}
      view="list"
      visibleCount={2}
      totalCount={5}
      hasActiveFilters
      isDisabled={false}
      onSearchChange={noAction}
      onStatusChange={noAction}
      onWorkModeChange={noAction}
      onLocationCategoryChange={noAction}
      onLanguageChange={noAction}
      onSortChange={noAction}
      onClearFilters={noAction}
      onViewChange={noAction}
    />,
  );
  assert.match(markup, /2 of 5 applications/);
  assert.equal((markup.match(/aria-pressed="true"/g) ?? []).length, 1);
  assert.match(markup, /value="Resume" selected=""/);
  assert.match(markup, /value="Remote" selected=""/);
  assert.match(markup, /Clear filters/);
});

test('sidebar exposes Dashboard and Pipeline without account actions', () => {
  const markup = renderToStaticMarkup(
    <AppSidebar isDashboardCurrent={false} isPipelineCurrent isDisabled={false} onDashboard={noAction} onPipeline={noAction} />,
  );
  assert.match(markup, /aria-current="page"/);
  assert.match(markup, /Pipeline/);
  assert.equal(markup.includes('Dashboard'), true);
  assert.equal(markup.includes('Signed in'), false);
});

 test('interview cards show explicit current-stage badges and desktop dragging is disabled while busy', () => {
  const application = makeApplication({ status: 'Interview', interviewStage: 'Technical' });
  const markup = renderToStaticMarkup(
    <ApplicationBoard columns={buildPipelineColumns([application])} isDisabled={false}
      updatingApplicationId={null} onSelect={noAction} onStatusChange={noAction} />,
  );
  assert.ok(markup.includes('draggable="true"'));
  assert.ok(markup.includes('HR'));
  assert.ok(markup.includes('Behavioral'));
  assert.ok(markup.includes('aria-current="step">Technical'));
  assert.equal(markup.includes('scroll horizontally'), false);
  const disabled = renderToStaticMarkup(
    <ApplicationBoard columns={buildPipelineColumns([application])} isDisabled
      updatingApplicationId={application.id} onSelect={noAction} onStatusChange={noAction} />,
  );
  assert.equal(disabled.includes('draggable="true"'), false);
  assert.ok(disabled.includes('Saving status'));
});

test('single-stage filtering offers Move without advertising unavailable drag targets', () => {
  const markup = renderToStaticMarkup(
    <ApplicationBoard columns={buildPipelineColumns([makeApplication()], 'Backlog')} isDisabled={false}
      updatingApplicationId={null} onSelect={noAction} onStatusChange={noAction} />,
  );
  assert.equal(markup.includes('draggable="true"'), false);
  assert.equal(markup.includes('Drag cards to move stages'), false);
  assert.ok(markup.includes('Use Move to choose another stage'));
});
