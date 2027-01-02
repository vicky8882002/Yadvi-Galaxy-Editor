export function clampPassHours(raw: unknown, fallback = 24): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(720, n));
}

export function clampPassMinutes(raw: unknown, fallback = 0): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(59, n));
}

export function normalizePassDuration(
  hoursRaw: unknown,
  minutesRaw: unknown,
  defaultHours = 24,
  defaultMinutes = 0
): { hours: number; minutes: number } {
  const hours = hoursRaw === undefined || hoursRaw === null ? defaultHours : clampPassHours(hoursRaw, defaultHours);
  const minutes =
    minutesRaw === undefined || minutesRaw === null ? defaultMinutes : clampPassMinutes(minutesRaw, defaultMinutes);
  if (hours === 0 && minutes === 0) {
    return { hours: 0, minutes: 1 };
  }
  return { hours, minutes };
}

export function getPassDurationMs(hoursRaw: unknown, minutesRaw: unknown): number {
  const { hours, minutes } = normalizePassDuration(hoursRaw, minutesRaw);
  return (hours * 60 + minutes) * 60_000;
}

export function formatPassDurationText(hoursRaw: unknown, minutesRaw: unknown): string {
  const { hours, minutes } = normalizePassDuration(hoursRaw, minutesRaw);
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'Hour' : 'Hours'}`);
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? 'Minute' : 'Minutes'}`);
  return parts.join(' ');
}

export function formatPassDisplayLabel(
  hoursRaw: unknown,
  minutesRaw: unknown,
  packageName: string,
  customLabel?: string
): string {
  const duration = formatPassDurationText(hoursRaw, minutesRaw);
  const trimmed = (customLabel || '').trim();
  if (trimmed) {
    if (trimmed.includes('{duration}')) {
      return trimmed.replace(/\{duration\}/g, duration);
    }
    return `${duration} ${trimmed}`;
  }
  return `${duration} Unlimited — ${packageName}`;
}

export function formatRemainingPassTime(untilMs: number | null | undefined, nowMs = Date.now()): string {
  if (!untilMs || untilMs <= nowMs) return '';
  const diffMin = Math.ceil((untilMs - nowMs) / 60_000);
  if (diffMin <= 1) return '< 1m left';
  const days = Math.floor(diffMin / (24 * 60));
  const remHours = Math.floor((diffMin % (24 * 60)) / 60);
  const remMins = diffMin % 60;
  if (days > 0) {
    return remHours > 0 ? `${days}d ${remHours}h left` : `${days}d left`;
  }
  if (remHours > 0) {
    return remMins > 0 ? `${remHours}h ${remMins}m left` : `${remHours}h left`;
  }
  return `${remMins}m left`;
}
