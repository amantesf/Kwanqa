import { clearWords, knownWordsSnapshot, replaceWords, type WordNote, type WordStatus } from '@/lib/knownWords';
import { supabase } from '@/lib/supabase';

// Keeps the words a learner marks in Stories in their account (the
// `known_words` table), so they follow them from their laptop to their phone.
// Started and stopped by components/AuthProvider.tsx, next to the climb sync.

type Words = Record<string, Exclude<WordStatus, 'new'>>;
type Notes = Record<string, WordNote>;

/**
 * Combines two devices' words. `base` is the account's copy as of the last
 * sync: a word one side changed since then (marked, moved back to learning,
 * or unmarked) takes that side's change, so an unmarked word doesn't come back
 * from the other device. When both changed it, or there's no base yet (the
 * first sync), "known" wins, since a word someone knows on one device they
 * know on all.
 */
export function mergeWords(local: Words, remote: Words, base: Words | null = null): Words {
  const out: Words = {};
  for (const word of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[word];
    const r = remote[word];
    let pick: Words[string] | undefined;
    if (l === r) pick = l;
    else if (base && l === base[word]) pick = r; // only the other device changed it
    else if (base && r === base[word]) pick = l; // only this device changed it
    else pick = l === 'known' || r === 'known' ? 'known' : (l ?? r);
    if (pick) out[word] = pick;
  }
  return out;
}

/** Combines two devices' notes: this device's meaning wins, the furthest-along review schedule wins. */
export function mergeNotes(local: Notes, remote: Notes): Notes {
  const out: Notes = { ...remote, ...local };
  // A word reviewed on both devices: keep the review schedule that's further
  // along (the later due day), so a review on the phone isn't undone by the laptop.
  for (const word of Object.keys(local)) {
    const l = local[word];
    const r = remote[word];
    if (r?.due && (!l.due || r.due > l.due)) out[word] = { ...l, streak: r.streak, due: r.due };
  }
  return out;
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
  const words = mergeWords(local.words, remote.words, base);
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
