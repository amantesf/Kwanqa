// Learning activity for the numbers on /stats (supabase/events.sql): opening
// the site (once a day per device), starting a lesson, finishing it, leaving
// early, and how long the site is in use (trackTime below). Each device makes up a random id and keeps it, so learners without an
// account are counted too; nothing else about the learner is sent. The
// database adds the account id itself when someone is logged in.
//
// Fire and forget: a blocked or failed save never gets in the way of a lesson.
// Nothing is sent while developing (npm run dev), so tests don't count.

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as webClient } from '@/lib/supabase';
import { storage } from '@/lib/storage';
import type { Track } from '@/lib/courses';

const DEVICE_KEY = 'kwanqa-device';
const VISIT_KEY = 'kwanqa-visit-day';

type Kind = 'visit' | 'lesson_start' | 'lesson_finish' | 'lesson_quit' | 'time';

export type LessonEvent = {
  track?: Track;
  camp?: string;
  /** 0-based, like ?lesson= */
  lesson?: number;
  review?: boolean;
  level?: string;
  answered?: number;
  mistakes?: number;
  /** For "time" rows: seconds of use since the last one. */
  seconds?: number;
};

// The phone app plugs in its own Supabase client and says it's the app.
let client: SupabaseClient | null = webClient;
let platform: 'web' | 'app' = 'web';

export function setEventsClient(next: SupabaseClient | null, on: 'web' | 'app') {
  client = next;
  platform = on;
}

function deviceId(): string | null {
  try {
    const store = storage();
    let id = store.getItem(DEVICE_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      store.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null; // storage blocked: don't count this visitor
  }
}

function send(kind: Kind, event: LessonEvent = {}) {
  if (!client || process.env.NODE_ENV !== 'production') return;
  const device = deviceId();
  if (!device) return;
  const row = {
    device,
    kind,
    platform,
    track: event.track ?? null,
    camp: event.camp ?? null,
    lesson: event.lesson ?? null,
    review: event.review ?? false,
    level: event.level ?? null,
    answered: event.answered ?? null,
    mistakes: event.mistakes ?? null,
    ...(event.seconds ? { seconds: event.seconds } : {}),
  };
  void Promise.resolve(client.from('lesson_events').insert(row)).catch(() => {});
}

/** Someone opened the site or app: counted once a day per device. */
export function logVisit() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const store = storage();
    if (store.getItem(VISIT_KEY) === today) return;
    store.setItem(VISIT_KEY, today);
  } catch {
    return;
  }
  send('visit');
}

export function logLessonStart(event: LessonEvent) {
  send('lesson_start', event);
}

export function logLessonFinish(event: LessonEvent) {
  send('lesson_finish', event);
}

/** Left a lesson before finishing it, after answering `answered` questions. */
export function logLessonQuit(event: LessonEvent) {
  send('lesson_quit', event);
}

// ---------------------------------------------------------------------------
// Time on the app. Every few seconds, if the tab is showing and someone has
// tapped, typed or scrolled in the last minute, those seconds count. They're
// sent every two minutes, and when the tab is hidden or closed.

const TICK = 5; // seconds
const IDLE_AFTER = 60_000; // ms without a tap, key or scroll
const SEND_EVERY = 120; // seconds of use

/** Starts counting time on the app; returns a function that stops it. */
export function trackTime(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  let active = 0;
  let lastInput = Date.now();

  const touched = () => {
    lastInput = Date.now();
  };
  const flush = () => {
    if (active >= TICK) send('time', { seconds: Math.min(3600, active) });
    active = 0;
  };
  // The team's own numbers page isn't learning: don't count time spent there.
  const notLearning = () => window.location.pathname.startsWith('/stats');
  const tick = window.setInterval(() => {
    if (document.visibilityState !== 'visible' || Date.now() - lastInput > IDLE_AFTER || notLearning()) {
      // they've stepped away: send what's counted now, in case the laptop sleeps
      if (active) flush();
      return;
    }
    active += TICK;
    if (active >= SEND_EVERY) flush();
  }, TICK * 1000);
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flush();
    else touched(); // coming back to the tab counts as being here
  };

  const inputs = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
  for (const name of inputs) window.addEventListener(name, touched, { passive: true, capture: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', flush);

  return () => {
    flush();
    window.clearInterval(tick);
    for (const name of inputs) window.removeEventListener(name, touched, { capture: true });
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', flush);
  };
}
