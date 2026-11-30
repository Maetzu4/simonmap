// Peak windows for elevators (ARQUITECTURA.md §8.2, D-12). Uses the injected clock only.
import type { Clock } from '../clock';
import type { ConfigFile } from '../dataset/source-types';

type PeakConfig = ConfigFile['peak'];

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Local weekday (1 = Monday) and minutes since midnight in the given IANA zone. */
export function localTime(epochMs: number, timeZone: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(epochMs);
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  return {
    day: WEEKDAYS[get('weekday')] ?? 0,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
};

/** True inside [time − beforeMin, time + afterMin] of any class change of that weekday. */
export function isPeak(peak: PeakConfig, clock: Clock): boolean {
  const { day, minutes } = localTime(clock.now(), peak.timezone);
  for (const group of peak.schedule) {
    if (!group.days.includes(day)) continue;
    for (const t of group.times) {
      const c = toMinutes(t);
      if (minutes >= c - peak.beforeMin && minutes <= c + peak.afterMin) return true;
    }
  }
  return false;
}
