const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight at the start of the day, in local time */
export const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0);

/** How many calendar days `to` is after `from`: 0 the same day, 1 the next, even across a clock change */
export const daysBetween = (from: number, to: number): number => Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);
