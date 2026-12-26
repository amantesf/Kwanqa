// The words a learner knows, LingQ style. Each word they've marked is either
// "learning" (still getting it) or "known"; every other word is new. The
// count of known words is the progress number on /stories.
//
// Kept on this device (lib/storage.ts), keyed by the word as written, and in
// the learner's account when they're logged in (lib/wordsSync.ts).

import { useMemo, useSyncExternalStore } from 'react';
import { onOtherTab, storage } from '@/lib/storage';

export type WordStatus = 'new' | 'learning' | 'known';

const KEY = 'kwanqa-words';
const listeners = new Set<() => void>();

function readRaw(): string {
  try {
    return storage().getItem(KEY) ?? '{}';
  } catch {
    return '{}';
  }
}

function parse(raw: string): Record<string, Exclude<WordStatus, 'new'>> {
  try {
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

/** Calls back whenever the words or their notes change, on this tab or another. */
export function subscribeWords(listener: () => void) {
  listeners.add(listener);
  const stop = onOtherTab(key => {
    if (key === KEY || key === NOTES_KEY || key === null) listener();
  });
  return () => {
    listeners.delete(listener);
    stop();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const stop = onOtherTab(key => {
    if (key === KEY || key === null) listener();
  });
  return () => {
    listeners.delete(listener);
    stop();
  };
}

function write(words: Record<string, Exclude<WordStatus, 'new'>>) {
  try {
    storage().setItem(KEY, JSON.stringify(words));
  } catch {
    // storage blocked: the marks last until the page closes
  }
  listeners.forEach(l => l());
}

export function setWordStatus(word: string, status: WordStatus) {
  const words = parse(readRaw());
  if (status === 'new') delete words[word];
  else words[word] = status;
  write(words);
}

/** Marks every word in `list` that's still new as known (finishing a story, like LingQ). */
export function markRestKnown(list: string[]) {
  const words = parse(readRaw());
  for (const w of list) if (!words[w]) words[w] = 'known';
  write(words);
}

export function useKnownWords() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => '{}');
  return useMemo(() => {
    const words = parse(raw);
    const status = (word: string): WordStatus => words[word] ?? 'new';
    const known = Object.values(words).filter(s => s === 'known').length;
    const learning = Object.values(words).filter(s => s === 'learning').length;
    return { status, known, learning };
  }, [raw]);
}

// ---------------------------------------------------------------------------
// Notes: what each marked word means, so the Words page can review the words
// someone is learning. Saved when a word is marked, with the meaning the
// reader showed and the sentence it came from.

export type WordNote = {
  meaning: string;
  tr: string;
  /** The sentence the word was met in. */
  sentence?: string;
  /** Right answers in a row in review, each on a later day; three makes it known. */
  streak?: number;
  /** The day it's next up for review (YYYY-MM-DD, the learner's own calendar). */
  due?: string;
};

/** Days until a word comes back after 1 and 2 right answers in a row. */
const COME_BACK_AFTER = [1, 3];

/** Today on the learner's own calendar, as YYYY-MM-DD. */
export function localDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, d + days));
}

/** Whether a learning word is up for review today (a word never reviewed always is). */
export function isDue(note: WordNote | undefined, today = localDay()): boolean {
  return !note?.due || note.due <= today;
}

const NOTES_KEY = 'kwanqa-word-notes';
const MAX_NOTES = 3000;

function readNotesRaw(): string {
  try {
    return storage().getItem(NOTES_KEY) ?? '{}';
  } catch {
    return '{}';
  }
}

function writeNotes(notes: Record<string, WordNote>) {
  const keys = Object.keys(notes);
  if (keys.length > MAX_NOTES) for (const k of keys.slice(0, keys.length - MAX_NOTES)) delete notes[k];
  try {
    storage().setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {
    // storage full or blocked: notes are a nice-to-have
  }
  listeners.forEach(l => l());
}

export function setWordNote(word: string, note: WordNote) {
  const notes = parse(readNotesRaw()) as unknown as Record<string, WordNote>;
  notes[word] = { ...notes[word], ...note };
  writeNotes(notes);
}

export function useWordNotes(): Record<string, WordNote> {
  const raw = useSyncExternalStore(subscribe, readNotesRaw, () => '{}');
  return useMemo(() => parse(raw) as unknown as Record<string, WordNote>, [raw]);
}

/** The words and notes saved on this device, for "Download my data". */
export function knownWordsSnapshot() {
  return { words: parse(readRaw()), notes: parse(readNotesRaw()) };
}

/** Replaces this device's words and notes, e.g. with the account's copy. */
export function replaceWords(words: Record<string, Exclude<WordStatus, 'new'>>, notes: Record<string, WordNote>) {
  try {
    storage().setItem(KEY, JSON.stringify(words));
  } catch {
    // storage blocked: nothing to replace
  }
  writeNotes({ ...notes });
}

/** Forgets the words and notes on this device (after logging out). */
export function clearWords() {
  try {
    storage().removeItem(KEY);
    storage().removeItem(NOTES_KEY);
  } catch {
    // storage blocked: nothing saved anyway
  }
  listeners.forEach(l => l());
}

/**
 * A review answer, spaced out like flashcards: right once and the word comes
 * back tomorrow, right again and it comes back in three days, right a third
 * time and it's known. A miss starts over, and the word stays up for today.
 *
 * `extra` is practice beyond what's due: a miss still counts, but a right
 * answer doesn't move the word along, so cramming can't skip the waiting.
 */
export function reviewWord(word: string, right: boolean, { extra = false } = {}) {
  const notes = parse(readNotesRaw()) as unknown as Record<string, WordNote>;
  const note = notes[word];
  if (!note || (right && extra)) return;
  const today = localDay();
  const streak = right ? (note.streak ?? 0) + 1 : 0;
  notes[word] = { ...note, streak, due: right && streak <= COME_BACK_AFTER.length ? addDays(today, COME_BACK_AFTER[streak - 1]) : today };
  writeNotes(notes);
  if (right && streak >= 3) setWordStatus(word, 'known');
}

// ---------------------------------------------------------------------------
// Meanings Walia already looked up (lib/gloss.ts), so a word is only asked
// about once per sentence on this device.

const GLOSS_KEY = 'kwanqa-gloss';
const MAX_GLOSSES = 600;

export type CachedGloss = { meaning: string; base: string; baseMeaning: string; parts: string };

export function cachedGloss(word: string, sentence: string): CachedGloss | null {
  try {
    const all = JSON.parse(storage().getItem(GLOSS_KEY) ?? '{}') as Record<string, CachedGloss>;
    return all[`${word}|${sentence}`] ?? all[word] ?? null;
  } catch {
    return null;
  }
}

export function cacheGloss(word: string, sentence: string, gloss: CachedGloss) {
  try {
    const all = JSON.parse(storage().getItem(GLOSS_KEY) ?? '{}') as Record<string, CachedGloss>;
    all[`${word}|${sentence}`] = gloss;
    all[word] ??= gloss; // a fallback for the same word in another sentence
    const keys = Object.keys(all);
    if (keys.length > MAX_GLOSSES) for (const k of keys.slice(0, keys.length - MAX_GLOSSES)) delete all[k];
    storage().setItem(GLOSS_KEY, JSON.stringify(all));
  } catch {
    // storage full or blocked
  }
}
