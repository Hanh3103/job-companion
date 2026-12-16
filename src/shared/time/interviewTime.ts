export interface InterviewWallTime {
  localDate: string;
  localTime: string;
  timeZone: string;
  utcOffset: string;
}

export type InterviewInstant =
  | { ok: true; startsAt: string }
  | { ok: false; message: string };

/** An explicit offset selects one occurrence of a repeated wall time. */
export function resolveInterviewTime(input: InterviewWallTime): InterviewInstant {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.localDate)
    || !/^[0-9]{2}:[0-9]{2}$/.test(input.localTime)
    || !/^[+-][0-9]{2}:[0-9]{2}$/.test(input.utcOffset)) {
    return { ok: false, message: 'Enter a date, time, timezone, and UTC offset.' };
  }
  if (/^[+-]/.test(input.timeZone)) {
    return { ok: false, message: 'Use a named timezone, such as Europe/Berlin or UTC, not an offset.' };
  }
  const hours = Number(input.utcOffset.slice(1, 3));
  const minutes = Number(input.utcOffset.slice(4, 6));
  if (minutes > 59 || hours > 14 || (hours === 14 && minutes !== 0)) {
    return { ok: false, message: 'Use a UTC offset between -14:00 and +14:00.' };
  }
  const direction = input.utcOffset[0] === '-' ? -1 : 1;
  const nominal = Date.parse(input.localDate + 'T' + input.localTime + ':00.000Z');
  const instant = nominal - direction * (hours * 60 + minutes) * 60000;
  if (!Number.isFinite(instant)) return { ok: false, message: 'Enter a valid date and time.' };
  const utcYear = new Date(instant).getUTCFullYear();
  if (utcYear < 1 || utcYear > 9999) {
    return { ok: false, message: 'The UTC date must have a year between 0001 and 9999.' };
  }

  try {
    const parts = new Intl.DateTimeFormat('en-GB-u-ca-iso8601-nu-latn', {
      timeZone: input.timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(instant));
    const value = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
    const localDate = value('year').padStart(4, '0') + '-' + value('month') + '-' + value('day');
    const localTime = value('hour') + ':' + value('minute');
    if (localDate !== input.localDate || localTime !== input.localTime) {
      return {
        ok: false,
        message: 'This date, time, and UTC offset do not match the timezone. Check daylight saving; nonexistent local times cannot be scheduled.',
      };
    }
    return { ok: true, startsAt: new Date(instant).toISOString() };
  } catch {
    return { ok: false, message: 'Enter a supported timezone, such as Europe/Berlin or UTC.' };
  }
}

export function defaultInterviewTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function currentUtcOffset(): string {
  const minutes = -new Date().getTimezoneOffset();
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);
  return sign + String(Math.floor(absolute / 60)).padStart(2, '0')
    + ':' + String(absolute % 60).padStart(2, '0');
}
