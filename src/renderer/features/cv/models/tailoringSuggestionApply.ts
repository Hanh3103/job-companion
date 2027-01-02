import type { TailoringSuggestion } from '../../../../shared/contracts/resumeAi';

function appendBullet(text: string, content: string): string {
  const normalized = (value: string) => value.trim().replace(/^[-•*]\s+/, '');
  const alreadyPresent = text.split('\n').some(line => normalized(line) === normalized(content))
    || ('\n' + text + '\n').includes('\n' + content + '\n');
  if (alreadyPresent) return text;
  return text + (text && !text.endsWith('\n') ? '\n' : '') + content;
}

function applyRewrite(text: string, find: string, replacement: string): string {
  const index = text.indexOf(find);
  if (index < 0 || text.indexOf(find, index + 1) >= 0) return text;
  return text.slice(0, index) + replacement + text.slice(index + find.length);
}

function applyRemove(text: string, line: string): string {
  const lines = text.split('\n');
  const index = lines.findIndex((candidate) => candidate === line);
  if (index < 0 || lines.filter(candidate => candidate === line).length !== 1) return text;
  lines.splice(index, 1);
  return lines.join('\n');
}

export function applyTailoringSuggestion(suggestion: TailoringSuggestion, text: string): string {
  if (suggestion.action === 'Add') return appendBullet(text, suggestion.insertText);
  if (suggestion.action === 'Rewrite') return applyRewrite(text, suggestion.find, suggestion.replace);
  return applyRemove(text, suggestion.line);
}

export function applyAllTailoringSuggestions(
  suggestions: readonly TailoringSuggestion[],
  text: string,
): string {
  let current = text;
  const applied: TailoringSuggestion[] = [];
  for (const suggestion of suggestions) {
    const next = applyTailoringSuggestionFromSnapshot(suggestion, text, current, applied);
    if (next !== current) applied.push(suggestion);
    current = next;
  }
  return current;
}

interface AppliedTextEdit { start: number; end: number; insertedLength: number; }

/** Resolve targets against the reviewed snapshot, then rebase across earlier edits. */
export function applyTailoringSuggestionFromSnapshot(
  suggestion: TailoringSuggestion,
  snapshot: string,
  currentText: string,
  applied: readonly TailoringSuggestion[],
): string {
  let text = snapshot;
  const history: AppliedTextEdit[] = [];
  const sequence = [...applied, suggestion];
  for (let index = 0; index < sequence.length; index += 1) {
    const item = sequence[index];
    const isRequested = index === sequence.length - 1;
    if (isRequested && text !== currentText) return currentText;
    let start: number;
    let end: number;
    let replacement: string;
    if (item.action === 'Add') {
      const next = appendBullet(text, item.insertText);
      if (next === text) return currentText;
      start = text.length;
      end = start;
      replacement = next.slice(start);
    } else {
      const target = item.action === 'Rewrite' ? item.find : item.line;
      if (!target) return currentText;
      if (item.action === 'Rewrite') {
        start = snapshot.indexOf(target);
        if (start < 0 || snapshot.indexOf(target, start + 1) >= 0) return currentText;
        end = start + target.length;
        replacement = item.replace;
      } else {
        const matches: number[] = [];
        let offset = 0;
        for (const line of snapshot.split('\n')) {
          if (line === target) matches.push(offset);
          offset += line.length + 1;
        }
        if (matches.length !== 1) return currentText;
        start = matches[0];
        end = start + target.length;
        replacement = '';
      }
      const expected = snapshot.slice(start, end);
      for (const edit of history) {
        const delta = edit.insertedLength - (edit.end - edit.start);
        if (edit.end <= start) { start += delta; end += delta; }
        else if (edit.start < end) return currentText;
      }
      if (text.slice(start, end) !== expected) return currentText;
      if (item.action === 'Remove') {
        if ((start > 0 && text[start - 1] !== '\n') || (end < text.length && text[end] !== '\n')) return currentText;
        if (end < text.length) end += 1;
        else if (start > 0) start -= 1;
      }
    }
    const next = text.slice(0, start) + replacement + text.slice(end);
    if (next === text) return currentText;
    history.push({ start, end, insertedLength: replacement.length });
    text = next;
  }
  return text;
}
