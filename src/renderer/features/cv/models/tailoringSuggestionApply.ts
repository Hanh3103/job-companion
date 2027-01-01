import type { TailoringSuggestion } from '../../../../shared/contracts/resumeAi';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function appendBullet(text: string, content: string): string {
  const trimmed = text.replace(/\s+$/, '');
  const bullet = '• ' + content;
  const alreadyPresent = text.split('\n').some((line) => line.trim().replace(/^[-•*]\s+/, '') === content.trim())
    || ('\n' + text + '\n').includes('\n' + bullet + '\n');
  if (alreadyPresent) return text;
  return trimmed ? trimmed + '\n' + bullet : bullet;
}

function matchCase(before: string, matched: string, replacement: string): string {
  const lineStart = before.lastIndexOf('\n') + 1;
  const linePrefix = before.slice(lineStart);
  const atLineStart = /^\s*(?:[-•*]\s*)?$/.test(linePrefix);
  const startsUpperCase = matched.charAt(0) === matched.charAt(0).toUpperCase()
    && matched.charAt(0) !== matched.charAt(0).toLowerCase();
  if (atLineStart || startsUpperCase) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement.charAt(0).toLowerCase() + replacement.slice(1);
}

function applyRewrite(text: string, find: string, replace: string): string {
  const match = new RegExp(escapeRegExp(find), 'i').exec(text);
  if (!match) return text;
  const before = text.slice(0, match.index);
  return before + matchCase(before, match[0], replace)
    + text.slice(match.index + match[0].length);
}

function applyRemove(text: string, line: string): string {
  const lines = text.split('\n');
  const index = lines.findIndex((candidate) => candidate.trim() === line.trim());
  if (index < 0) return text;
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
  return suggestions.reduce(
    (current, suggestion) => applyTailoringSuggestion(suggestion, current),
    text,
  );
}
