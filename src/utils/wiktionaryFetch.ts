/**
 * Every request to Wiktionary goes through here, so the app never sends it a burst. Wikimedia limits
 * browsers and identified apps to about 200 requests a minute per user (2026 global API limits) and asks
 * clients to send requests one after another rather than many in parallel. Above that it answers
 * 429 Too Many Requests. So requests:
 * - run at most MAX_CONCURRENT at a time, started at least MIN_GAP_MS apart;
 * - stay under MAX_PER_WINDOW in any minute, below Wikimedia's limit;
 * - wait out a 429 (or 503): the whole queue pauses for the Retry-After time (or a growing backoff when
 *   the header can't be read, as on web where CORS hides it) and the request is tried again, up to
 *   MAX_RETRIES times, before its 429 is handed back.
 * Callers keep their own caches of in-flight and finished requests (see wiktionary.ts).
 */

const MAX_CONCURRENT = 2;
const MIN_GAP_MS = 100;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 150;
const MAX_RETRIES = 3;
const FIRST_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 60_000;

/** How long a Retry-After header asks to wait, in ms: seconds ("120") or a date. Undefined when missing or unreadable */
export function parseRetryAfter(value: string | null | undefined, now: number): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.min(MAX_BACKOFF_MS, Math.round(parseFloat(trimmed) * 1000));
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return undefined;
  return Math.min(MAX_BACKOFF_MS, Math.max(0, date - now));
}

/** The pause after a refused request: Retry-After when given, else 2s, 4s, 8s... up to a minute for each refusal in a row */
export function backoffDelay(retryAfterMs: number | undefined, strikes: number): number {
  if (retryAfterMs !== undefined) return Math.max(retryAfterMs, 1_000);
  return Math.min(MAX_BACKOFF_MS, FIRST_BACKOFF_MS * 2 ** Math.max(0, strikes - 1));
}

// Wikimedia asks apps to name themselves with a way to reach them, and limits anonymous clients far more;
// browsers send their own User-Agent and can't override it
const APP_USER_AGENT = 'Lyricsionary/1.0 (https://lyricsionary.expo.app)';
/** Also for the recordings loaded ahead (audioPreload) */
export function appRequestInit(): RequestInit | undefined {
  if (typeof document !== 'undefined') return undefined;
  return { headers: { 'User-Agent': APP_USER_AGENT } };
}

interface Job {
  url: string;
  attempt: number;
  resolve: (response: Response) => void;
  reject: (error: unknown) => void;
}

const queue: Job[] = [];
let active = 0;
let lastStart = -Infinity;
const starts: number[] = [];
let pausedUntil = 0;
let strikes = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Requests waiting for their turn, not counting the ones running; background work can hold off while there are any */
export function wiktionaryRequestsWaiting(): number {
  return queue.length;
}

/** fetch for Wiktionary URLs, queued and spaced out as described above; `next` goes ahead of what's waiting */
export function wiktionaryFetch(url: string, { next = false } = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    queue[next ? 'unshift' : 'push']({ url, attempt: 0, resolve, reject });
    pump();
  });
}

function pump(): void {
  if (timer) return;
  while (queue.length > 0 && active < MAX_CONCURRENT) {
    const now = Date.now();
    while (starts.length > 0 && starts[0] <= now - WINDOW_MS) starts.shift();
    const wait = Math.max(
      pausedUntil - now,
      lastStart + MIN_GAP_MS - now,
      starts.length >= MAX_PER_WINDOW ? starts[0] + WINDOW_MS - now : 0,
    );
    if (wait > 0) {
      timer = setTimeout(() => {
        timer = undefined;
        pump();
      }, wait);
      return;
    }
    const job = queue.shift()!;
    lastStart = now;
    starts.push(now);
    active++;
    void run(job);
  }
}

async function run(job: Job): Promise<void> {
  try {
    const response = await fetch(job.url, appRequestInit());
    if (response.status === 429 || response.status === 503) {
      strikes++;
      const delay = backoffDelay(parseRetryAfter(response.headers?.get?.('Retry-After'), Date.now()), strikes);
      pausedUntil = Math.max(pausedUntil, Date.now() + delay);
      if (job.attempt < MAX_RETRIES) {
        job.attempt++;
        // First in line once the pause is over
        queue.unshift(job);
        return;
      }
    } else {
      strikes = 0;
    }
    job.resolve(response);
  } catch (error) {
    job.reject(error);
  } finally {
    active--;
    pump();
  }
}

/** Clears the queue's state between tests */
export function resetWiktionaryFetchForTests(): void {
  queue.length = 0;
  starts.length = 0;
  active = 0;
  lastStart = -Infinity;
  pausedUntil = 0;
  strikes = 0;
  if (timer) clearTimeout(timer);
  timer = undefined;
}
