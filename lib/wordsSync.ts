import { clearWords, knownWordsSnapshot, replaceWords, type WordNote, type WordStatus } from '@/lib/knownWords';
import { supabase } from '@/lib/supabase';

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

export { clearWords };

/** This device's words and notes. */
function localWords(): { words: Words; notes: Notes } {
  const { words, notes } = knownWordsSnapshot();
  return { words: words as Words, notes: notes as unknown as Notes };
}

let userId: string | null = null;
let lastSaved = ''; // what the account holds as of our last sync
let base: Words | null = null; // the account's words as of our last sync
let missingTable = false; // true once the database turns out not to have known_words yet

/** Pulls the account's words, combines them with this device's, and saves the result to both. */
async function syncWords(id: string) {
  if (!supabase || missingTable) return;
  const { data, error } = await supabase.from('known_words').select('words, notes').eq('user_id', id).maybeSingle();
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      missingTable = true;
      console.warn('Kwanqa: no known_words table yet, so Stories words stay on this device. Run supabase/schema.sql.');
    }
    return;
  }
  if (userId !== id) return; // logged out or switched accounts meanwhile
  const local = localWords();
  const remote = { words: (data?.words ?? {}) as Words, notes: (data?.notes ?? {}) as Notes };
  const words = mergeWords(local.words, remote.words);
  const notes = mergeNotes(local.notes, remote.notes);
  const merged = JSON.stringify({ words, notes });
  if (merged !== JSON.stringify(local)) replaceWords(words, notes);
  if (merged !== JSON.stringify(remote)) {
    const { error: saveError } = await supabase
      .from('known_words')
      .upsert({ user_id: id, words, notes, updated_at: new Date().toISOString() });
    if (saveError) return;
  }
  lastSaved = merged;
  base = words;
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Saves this device's words to the account a moment after they change. */
export function requestWordsSync() {
  if (!userId) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (userId && JSON.stringify(localWords()) !== lastSaved) void syncWords(userId);
  }, 2000);
}

/** Starts syncing for a learner, or stops (null) when they log out. */
export function startWordsSync(id: string | null) {
  userId = id;
  lastSaved = '';
  base = null;
  if (timer) clearTimeout(timer);
  timer = null;
  if (id) void syncWords(id);
}
