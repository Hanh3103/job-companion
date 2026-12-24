import {
  maxPdfRawCharacters,
  maxReviewedResumeCharacters,
  type RedactionCounts,
} from '../../../shared/contracts/resumeImport';
import { PdfImportError } from './pdfImportError';

export interface SanitizedResumeText {
  text: string;
  redactions: RedactionCounts;
}

export function sanitizeResumeText(rawText: string): SanitizedResumeText {
  if (rawText.length > maxPdfRawCharacters) throw new PdfImportError('TOO_LARGE');
  const redactions: RedactionCounts = { email: 0, phone: 0, url: 0, address: 0, id: 0 };
  let text = rawText.normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '');

  function redact(pattern: RegExp, kind: keyof RedactionCounts): void {
    text = text.replace(pattern, () => {
      redactions[kind] += 1;
      return '[REDACTED ' + kind.toUpperCase() + ']';
    });
  }

  // Heuristics intentionally favor removing contact links over retaining domains.
  // Names, every address format, and obfuscated contact details are not guaranteed.
  redact(/\b[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+\b/gi, 'email');
  redact(/\b(?:https?:\/\/|www\.)[^\s<>"\[\]]+/gi, 'url');
  redact(/\b(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[a-z]{2,24}(?::\d{2,5})?(?:\/[^\s<>"\[\]]*)?/giu, 'url');

  // Explicit address labels and recognizable street formats are high-confidence
  // cases. Do not remove arbitrary city names or standalone postal codes.
  text = text.replace(/^(\s*(?:street address|postal address|home address|residential address|address|địa chỉ|anschrift|adresse)\s*:\s*)([^\n]{3,200})$/gimu, (whole, label: string, address: string) => {
    if (!/\d/u.test(address) && !/\bp\.?\s*o\.?\s*box\b/i.test(address)) return whole;
    redactions.address += 1;
    return label + '[REDACTED ADDRESS]';
  });
  redact(/\b\d{1,6}\s+[\p{L}\d][\p{L}\d .'-]{0,65}\s(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|boulevard|blvd\.?|court|ct\.?)\b[^\n]{0,80}/giu, 'address');
  redact(/\b[\p{L}][\p{L}.'-]{1,45}(?:straße|strasse|str\.|weg|platz|allee)\s+\d{1,5}[a-z]?\b[^\n]{0,80}/giu, 'address');

  // Only unmistakable ID formats or explicitly labeled, digit-bearing IDs.
  redact(/\b\d{3}-\d{2}-\d{4}\b/g, 'id');
  text = text.replace(/\b(passport(?: number| no\.?)?|national id|citizen id|cccd|cmnd|ssn)\s*[:#]?\s*([a-z0-9-]{6,24})\b/gi, (whole, label: string, identity: string) => {
    if ((identity.match(/\d/g) ?? []).length < 6) return whole;
    redactions.id += 1;
    return label + ': [REDACTED ID]';
  });

  text = text.replace(/\+?\d(?:[\d ().-]{5,35}\d)/g, value => {
    const digits = value.replace(/\D/g, '');
    // A combined run can contain adjacent phone numbers. Redact the entire
    // detected run rather than retaining both when their total exceeds 15 digits.
    const isPhone = digits.length >= 10
      || (value.startsWith('+') && digits.length >= 7 && digits.length <= 15)
      || /^\d{3}[-.]\d{4}$/.test(value);
    if (!isPhone) return value;
    redactions.phone += 1;
    return '[REDACTED PHONE]';
  });
  text = text.trim();
  // Validate after replacing: placeholders can make short input longer.
  if (text.length > maxReviewedResumeCharacters) throw new PdfImportError('TOO_LARGE');
  return { text, redactions };
}
