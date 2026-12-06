import type { WordNote, WordStatus } from '@/lib/knownWords';

// Keeps the words a learner marks in Stories in their account (the
// `known_words` table), so they follow them from their laptop to their phone.
// Started and stopped by components/AuthProvider.tsx, next to the climb sync.

type Words = Record<string, Exclude<WordStatus, 'new'>>;
type Notes = Record<string, WordNote>;

/**
 * Combines two devices' words: every word marked on either, and "known" wins
 * over "learning", since a word someone knows on one device they know on all.
 */
export function mergeWords(a: Words, b: Words): Words {
  const out: Words = { ...a };
  for (const [word, status] of Object.entries(b)) {
    if (out[word] !== 'known') out[word] = status;
  }
  return out;
}

/** Combines two devices' notes; this device's note wins for the same word. */
export function mergeNotes(local: Notes, remote: Notes): Notes {
  return { ...remote, ...local };
}
