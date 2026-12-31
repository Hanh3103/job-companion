import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Week and Year rich cards keep dense spacing without dropping wrapping, accents, or hit targets', () => {
  const css = readFileSync(new URL('../src/renderer/features/journal/views/journal.css', import.meta.url), 'utf8');
  const start = css.indexOf('/* Dense Week snapshots and Year achievements;');
  assert.ok(start >= 0);
  const rules = css.slice(start);
  assert.ok(rules.includes('.journal-week .journal-result-card.journal-rich-card'));
  assert.ok(rules.includes('.journal-year .journal-achievement-card.journal-rich-card'));
  assert.ok(rules.includes('padding:12px; gap:8px;'));
  assert.ok(rules.includes('padding-bottom:8px; margin-bottom:0;'));
  assert.ok(rules.includes('padding:2px 8px; min-height:26px;'));
  assert.ok(rules.includes('min-width:30px; min-height:30px;'));
  assert.ok(rules.includes('margin:0; padding:6px 10px; gap:6px;'));
  assert.ok(css.includes('border-left:4px solid var(--primary)'));
  assert.ok(css.includes('.journal-rich-card:hover'));
  assert.ok(css.includes('white-space:pre-wrap; overflow-wrap:anywhere;'));
  assert.equal(rules.includes('text-overflow'), false);
  assert.equal(rules.includes('overflow:hidden'), false);
});
