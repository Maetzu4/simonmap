// Injectable clock (REGLAS §1.2). core/ never reads the system time by itself.

export interface Clock {
  /** Milliseconds since the Unix epoch. */
  now(): number;
}

/** Clock frozen at a fixed instant; for tests and reproducible builds. */
export function fixedClock(epochMs: number): Clock {
  return { now: () => epochMs };
}

/** Wraps any time source (the app passes `() => Date.now()` from outside core/). */
export function clockFrom(source: () => number): Clock {
  return { now: source };
}
