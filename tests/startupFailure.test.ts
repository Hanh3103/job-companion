import test from 'node:test';
import assert from 'node:assert/strict';
import { describeStartupFailure } from '../src/main/infrastructure/startupFailure';

test('startup diagnostics preserve the failing stage, actionable details, and safe error codes', () => {
  const error = Object.assign(new Error('Database is read-only'), { code: 'SQLITE_READONLY' });
  const message = describeStartupFailure(error, 'database');
  assert.match(message, /opening or migrating the local database/);
  assert.match(message, /Database is read-only/);
  assert.match(message, /\[SQLITE_READONLY\]/);
  assert.match(message, /No database reset was performed/);
  assert.match(describeStartupFailure(new Error('screen failed'), 'renderer'), /loading the application screen/);
});

test('startup diagnostics normalize and bound error details without exposing a stack', () => {
  assert.match(describeStartupFailure(null, 'services'), /unexpected startup error/);
  assert.match(describeStartupFailure(new Error('line one\nline two'), 'window'), /line one line two/);
  assert.ok(describeStartupFailure(new Error('x'.repeat(10000)), 'services').length < 1600);
  assert.equal(describeStartupFailure(Object.assign(new Error('Failure'), { code: 'unsafe\ncode' }), 'session').includes('[unsafe'), false);
});
