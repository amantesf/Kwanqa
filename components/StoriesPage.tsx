'use client';

// /stories: read and listen to Amharic, the Kaufmann / LingQ way.
//   - kwanqa's own stories (lib/stories.ts), with hand-written meanings
//   - the Library: 29 illustrated storybooks (lib/library.ts, CC BY)
//   - My books: Amharic the learner brings (a PDF, a text file or pasted text)
//   - Words: the words you're learning, to review
// Every text opens in the same tap-a-word reader (components/Reader.tsx).

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import LearnSidebar from '@/components/LearnSidebar';
import Reader, { tokenize, type ReaderPage } from '@/components/Reader';
import { amharicAudio } from '@/lib/amharicAudio';
import SayButton from '@/components/SayButton';
import { fidelRoman } from '@/lib/fidelRoman';
import {
  isDue,
  localDay,
  reviewWord,
  setWordNote,
  setWordStatus,
  useKnownWords,
  useWordNotes,
  type WordNote,
} from '@/lib/knownWords';
import Mascot from '@/components/Mascot';
import { LEVEL_NAMES, LIBRARY, cleanWord, libraryBook, licenseUrl, splitSentences, type LibraryBook } from '@/lib/library';
import { amharicShare, bookPages, deleteBook, getBook, newBookId, saveBook, useMyBooks, type MyBook } from '@/lib/myBooks';
import { useProfile } from '@/lib/profile';
import { STORIES, sentenceAudio, storyWords, wordText, type Story } from '@/lib/stories';

// ---------------------------------------------------------------------------
// Turning each kind of text into reader pages

function storyPages(story: Story): ReaderPage[] {
  return [
    {
      sentences: story.sentences.map(s => ({
        text: sentenceAudio(s),
        tokens: s.words.map(([am, tr, meaning], i) => ({ display: wordText(s, i), word: am, tr, meaning })),
        english: s.english,
        transliteration: s.transliteration,
      })),
    },
  ];
}

function libraryPages(book: LibraryBook): ReaderPage[] {
  return book.pages.map(p => ({
    image: p.img,
    english: p.en,
    sentences: splitSentences(p.text).map(text => ({ text, tokens: tokenize(text) })),
  }));
}

function myBookPages(book: MyBook): ReaderPage[] {
  return bookPages(book.text).map(text => ({
    sentences: splitSentences(text).map(s => ({ text: s, tokens: tokenize(s) })),
  }));
}

const STORY_VOICE = { kind: 'lines' as const, url: (text: string) => amharicAudio(text) };
const LIBRARY_VOICE = { kind: 'lines' as const, url: (text: string) => `/api/speak?text=${encodeURIComponent(text.trim())}` };

function wordsOfBook(book: LibraryBook) {
  return [...new Set(book.pages.flatMap(p => p.text.split(/\s+/).map(cleanWord)).filter(w => /[ሀ-፼]/.test(w)))];
}

// ---------------------------------------------------------------------------
// The shelf

function KnownCount() {
  const { known, learning, status } = useKnownWords();
  const notes = useWordNotes();
  const today = localDay();
  const due = Object.entries(notes).filter(([w, n]) => status(w) === 'learning' && isDue(n, today)).length;
  return (
    <div className="st-count-row">
      <p className="st-count">
        <strong>{known}</strong> {known === 1 ? 'word' : 'words'} known
      </p>
      {due > 0 ? (
        <Link href="/stories/words" className="st-review-link">
          Review {due} {due === 1 ? 'word' : 'words'} due today →
        </Link>
      ) : learning > 0 ? (
        <Link href="/stories/words" className="st-review-link">
          All caught up · see your {learning} learning {learning === 1 ? 'word' : 'words'} →
        </Link>
      ) : (
        known > 0 && (
          <Link href="/stories/words" className="st-review-link">
            See the words you know →
          </Link>
        )
      )}
    </div>
  );
}

function Progress({ words }: { words: string[] }) {
  const { status } = useKnownWords();
  const known = words.filter(w => status(w) === 'known').length;
  const pct = words.length ? Math.round((known / words.length) * 100) : 0;
  return (
    <span className="st-progress">
      <span
        className="st-progress-bar"
        role="progressbar"
        aria-label="Words known in this story"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${pct}%` }} />
      </span>
      {pct}% known
    </span>
  );
}

function Shelf() {
  const books = useMyBooks();
  const levels = [...new Set(LIBRARY.map(b => b.level))].sort();
  return (
    <>
      <header className="st-head">
        <h1>Stories</h1>
        <p className="lead">Read and listen to real Amharic. Tap any word you don’t know, and watch your words grow.</p>
        <KnownCount />
      </header>

      <section className="st-section">
        <h2>kwanqa stories</h2>
        <p className="muted">Written for the camps, with every word explained.</p>
        <ul className="st-list">
          {STORIES.map(story => (
            <li key={story.id}>
              <Link href={`/stories/${story.id}`} className="st-card">
                <span className="st-card-am" lang="am">
                  {story.amharicTitle}
                </span>
                <span className="st-card-title">{story.title}</span>
                <span className="st-card-blurb">{story.blurb}</span>
                <span className="st-card-meta">Camp {story.camp}</span>
                <Progress words={storyWords(story)} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="st-section">
        <div className="st-section-head">
          <div>
            <h2>My books</h2>
            <p className="muted">Bring your own Amharic: a PDF, a text file, or text you paste.</p>
          </div>
          <Link href="/stories/add" className="btn st-add-btn">
            + Add a book
          </Link>
        </div>
        {books && books.length > 0 && (
          <ul className="st-list">
            {books.map(book => (
              <li key={book.id}>
                <Link href={`/stories/mine?id=${book.id}`} className="st-card">
                  <span className="st-card-am" lang="am">
                    {book.title}
                  </span>
                  <span className="st-card-blurb">
                    {bookPages(book.text).length} pages · added {new Date(book.added).toLocaleDateString()}
                  </span>
                  <Progress words={[...new Set(book.text.split(/\s+/).map(cleanWord).filter(w => /[ሀ-፼]/.test(w)))]} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="st-section">
        <h2>Library</h2>
        <p className="muted">
          Illustrated storybooks from{' '}
          <a href="https://globalstorybooks.net/" className="text-link" target="_blank" rel="noreferrer">
            Global Storybooks
          </a>{' '}
          and the{' '}
          <a href="https://africanstorybook.org/" className="text-link" target="_blank" rel="noreferrer">
            African Storybook
          </a>
          , free to share. Start with level 1 and work up.
        </p>
        {levels.map(level => (
          <div key={level} className="st-level">
            <h3>
              Level {level} · {LEVEL_NAMES[level]}
            </h3>
            <ul className="st-shelf">
              {LIBRARY.filter(b => b.level === level).map(book => (
                <li key={book.id}>
                  <Link href={`/stories/library/${book.id}`} className="st-book">
                    {book.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/library/${book.cover}`} alt="" width={240} height={240} loading="lazy" />
                    )}
                    <span className="st-book-am" lang="am">
                      {book.title}
                    </span>
                    <span className="st-book-en">{book.titleEn}</span>
                    <Progress words={wordsOfBook(book)} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Adding a book

function AddBook() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  async function readFile(file: File) {
    setProblem('');
    try {
      let content: string;
      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        setBusy('Reading the PDF…');
        const { pdfText } = await import('@/lib/pdfText');
        content = await pdfText(file, (done, total) => setBusy(`Reading page ${done} of ${total}…`));
      } else {
        setBusy('Reading the file…');
        content = await file.text();
      }
      if (amharicShare(content) < 0.5) {
        setProblem(
          'We couldn’t find Amharic text in that file. It may be a scan (a picture of the pages), or typed with an older Ethiopian font (like Power Geez or Visual Geez) instead of Unicode. Try another copy, or paste the text instead.',
        );
        return;
      }
      setText(content);
      if (!title) setTitle(file.name.replace(/\.(pdf|txt)$/i, ''));
    } catch {
      setProblem('That file couldn’t be opened. Is it a PDF or a .txt file?');
    } finally {
      setBusy('');
    }
  }

  async function save() {
    if (amharicShare(text) < 0.5) {
      setProblem('This doesn’t look like Amharic text yet. Paste or upload Amharic written in ፊደል.');
      return;
    }
    const id = newBookId();
    try {
      await saveBook({ id, title: title.trim() || 'My book', text: text.trim(), added: Date.now() });
      router.push(`/stories/mine?id=${id}`);
    } catch {
      setProblem('Your browser didn’t let us save the book. Is it in private mode?');
    }
  }

  return (
    <>
      <Link href="/stories" className="st-back">
        ← Stories
      </Link>
      <header className="st-head">
        <h1>Add a book</h1>
        <p className="lead">Read any Amharic text with tap-a-word meanings and Walia’s voice.</p>
      </header>
      <div className="st-add">
        <button type="button" className="st-drop" onClick={() => fileInput.current?.click()} disabled={!!busy}>
          <strong>{busy || 'Choose a PDF or text file'}</strong>
          <span>Books in Unicode Amharic work best. It stays on this device.</span>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          hidden
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) void readFile(file);
            e.target.value = '';
          }}
        />
        <label className="field">
          <span>Title</span>
          <input className="input" value={title} onChange={e => setTitle(e.target.value)} maxLength={80} placeholder="ፍቅር እስከ መቃብር" />
        </label>
        <label className="field">
          <span>Text</span>
          <textarea
            className="input st-textarea"
            lang="am"
            value={text}
            onChange={e => setText(e.target.value)}
            rows={10}
            placeholder="Paste Amharic here, or choose a file above"
          />
        </label>
        {problem && (
          <p className="form-error" role="alert">
            {problem}
          </p>
        )}
        <button type="button" className="btn" onClick={() => void save()} disabled={!text.trim() || !!busy}>
          Start reading
        </button>
        <p className="st-fine">
          Add books you own or that are free to share. Your book is kept only on this device. When you ask what a word
          means, Walia sees just that sentence.
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Reading

function LibraryCredits({ book }: { book: LibraryBook }) {
  const by = [
    book.by.written && `Written by ${book.by.written}`,
    book.by.illustrated && `illustrated by ${book.by.illustrated}`,
    book.by.translated && `translated into Amharic by ${book.by.translated}`,
  ].filter(Boolean);
  return (
    <p>
      <strong>{book.titleEn}</strong>. {by.join(', ')}. From{' '}
      {book.source ? (
        <a href={book.source} className="text-link" target="_blank" rel="noreferrer">
          the African Storybook
        </a>
      ) : (
        'the African Storybook'
      )}{' '}
      via Global Storybooks, licensed{' '}
      <a href={licenseUrl(book)} className="text-link" target="_blank" rel="noreferrer">
        CC BY {book.license}
      </a>
      . Split into sentences for reading in kwanqa.
    </p>
  );
}

function MyBookReader({ id }: { id: string }) {
  const [book, setBook] = useState<MyBook | null | undefined>(undefined);
  const router = useRouter();
  useEffect(() => {
    getBook(id)
      .then(b => setBook(b ?? null))
      .catch(() => setBook(null));
  }, [id]);
  if (book === undefined) return <p className="muted">Opening your book…</p>;
  if (!book)
    return (
      <p className="muted">
        That book isn’t on this device.{' '}
        <Link href="/stories" className="text-link">
          Back to Stories
        </Link>
      </p>
    );
  return (
    <Reader
      title={book.title}
      subtitle="My book"
      backHref="/stories"
      backLabel="Stories"
      pages={myBookPages(book)}
      how={{ kind: 'own' }}
      translateSentences
      startPage={book.page ?? 0}
      onPage={page => void saveBook({ ...book, page })}
      credits={
        <button
          type="button"
          className="st-mini"
          onClick={async () => {
            await deleteBook(book.id);
            router.push('/stories');
          }}
        >
          Remove this book from this device
        </button>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Words: review what you're learning

/** A number from a word and a seed, for a shuffled but steady order. */
function mix(word: string, seed: number) {
  let h = seed;
  for (let k = 0; k < word.length; k++) h = Math.imul(h ^ word.charCodeAt(k), 2654435761);
  return h >>> 0;
}

/** All of today's words are reviewed: say when the next ones come back. */
function DoneForToday({
  learning,
  today,
  onPractise,
}: {
  learning: [string, WordNote][];
  today: string;
  onPractise: () => void;
}) {
  const next = learning.map(([, n]) => n.due).filter((d): d is string => !!d && d > today).sort()[0];
  const nextCount = learning.filter(([, n]) => n.due === next).length;
  return (
    <div className="st-done-today" role="status">
      <Mascot pose="happy" size={72} />
      <p className="st-done-title">That’s all for today. ጎበዝ!</p>
      {next && (
        <p className="muted">
          {nextCount} {nextCount === 1 ? 'word comes' : 'words come'} back {comesBack(next, today)}. Spacing reviews
          out is what makes words stick.
        </p>
      )}
      <button type="button" className="btn btn-secondary" onClick={onPractise}>
        Practise anyway
      </button>
    </div>
  );
}

/** "tomorrow", "in 3 days", or "on 14 Jan" for a review day after today. */
function comesBack(day: string, today: string) {
  const days = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return `in ${days} days`;
  return `on ${new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

function Words() {
  const { user } = useAuth();
  const { status, known: knownCount } = useKnownWords();
  const notes = useWordNotes();
  // a new mixed-up order each visit, so the same words don't always come first
  const [seed] = useState(() => Math.floor(Math.random() * 1e9));
  const learning = Object.entries(notes)
    .filter(([w]) => status(w) === 'learning')
    .sort(([a], [b]) => mix(a, seed) - mix(b, seed));
  // in ፊደል order, like a dictionary
  const knownWords = Object.entries(notes)
    .filter(([w]) => status(w) === 'known')
    .sort(([a], [b]) => a.localeCompare(b, 'am'));
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const q = find.trim().toLowerCase();
  const shownKnown = q
    ? knownWords.filter(([w, n]) => w.includes(q) || n.tr?.toLowerCase().includes(q) || n.meaning?.toLowerCase().includes(q))
    : knownWords;
  // Only the words that are up today; "extra" practice goes through all of them.
  const [extra, setExtra] = useState(false);
  const today = localDay();
  const due = learning.filter(([, n]) => isDue(n, today));
  const queue = extra ? learning : due;
  const card = queue.length ? queue[i % queue.length] : null;
  const cardWord = card?.[0];

  function answer(word: string, right: boolean) {
    reviewWord(word, right, { extra });
    setOpen(false);
    // A right answer on a due word takes it off today's list, so the next word
    // slides into its place: only move on when the list stays the same.
    if (!right || extra) setI(n => n + 1);
  }

  // Keyboard: Space shows the meaning (Esc hides it), then ← is "Not yet" and → is "I knew it".
  useEffect(() => {
    if (!cardWord) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY)$/.test(el.tagName))) return;
      if (!open && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setOpen(true);
      } else if (open && e.key === 'Escape') {
        setOpen(false);
      } else if (open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const right = e.key === 'ArrowRight';
        reviewWord(cardWord, right, { extra });
        setOpen(false);
        if (!right || extra) setI(n => n + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cardWord, open, extra]);

  return (
    <>
      <Link href="/stories" className="st-back">
        ← Stories
      </Link>
      <header className="st-head">
        <h1>Words you’re learning</h1>
        <p className="lead">
          Get a word right on three different days and it moves to your known words. Each right answer sends it a
          little further away: tomorrow, then in three days.
        </p>
        {knownCount > 0 && (
          <p className="st-known-count">
            You know <strong>{knownCount}</strong> Amharic {knownCount === 1 ? 'word' : 'words'} 🎉
          </p>
        )}
        <p className="st-fine">
          {user ? (
            'Your words are saved to your account, so they’re on every device you log in on.'
          ) : (
            <>
              Your words are saved on this device. <Link href="/login">Log in</Link> to keep them on every device.
            </>
          )}
        </p>
      </header>
      {!card && learning.length > 0 ? (
        <DoneForToday
          learning={learning}
          today={today}
          onPractise={() => {
            setExtra(true);
            setI(0);
          }}
        />
      ) : !card ? (
        <p className="muted">
          No words to review yet. In any <Link href="/stories">story</Link>, tap a word and mark it{' '}
          <strong>Learning</strong>.
        </p>
      ) : (
        <div className="st-review">
          {extra && (
            <p className="st-extra-note">
              Extra practice: a miss still counts, but right answers won’t bring a word closer to known until
              it’s due.{' '}
              {due.length > 0 && (
                <button
                  type="button"
                  className="st-link-btn"
                  onClick={() => {
                    setExtra(false);
                    setI(0);
                  }}
                >
                  Back to today’s {due.length} {due.length === 1 ? 'word' : 'words'}
                </button>
              )}
            </p>
          )}
          {extra && i > 0 && i % queue.length === 0 && !open && (
            <p className="st-round-done" role="status">
              You went through all {queue.length} {queue.length === 1 ? 'word' : 'words'}. ጎበዝ! Here’s another round.
            </p>
          )}
          <p className="st-review-word" lang="am">
            {card[0]} <SayButton text={card[0]} track="amharic" className="st-review-say" />
          </p>
          <p className="st-review-streak" role="img" aria-label={`${card[1].streak ?? 0} of 3 right in a row`}>
            {[0, 1, 2].map(k => (
              <span key={k} className={k < (card[1].streak ?? 0) ? 'on' : undefined} />
            ))}
          </p>
          {open ? (
            <>
              <p className="st-review-tr">{card[1].tr}</p>
              <p className="st-review-meaning">{card[1].meaning || 'Open it in its story to look up the meaning.'}</p>
              {card[1].sentence && (
                <p className="st-review-sentence" lang="am">
                  {card[1].sentence}
                </p>
              )}
              <div className="st-review-buttons">
                <button
                  type="button"
                  className="st-status-btn"
                  onClick={() => answer(card[0], false)}
                >
                  Not yet
                </button>
                <button
                  type="button"
                  className="st-status-btn st-known on"
                  onClick={() => answer(card[0], true)}
                >
                  I knew it
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setOpen(true)}>
              Show the meaning
            </button>
          )}
          <p className="st-fine st-keys">
            Keys: <kbd>Space</kbd> shows the meaning, <kbd>←</kbd> not yet, <kbd>→</kbd> I knew it, <kbd>Esc</kbd> hides it again
          </p>
          <p className="st-fine">
            {queue.length} {queue.length === 1 ? 'word' : 'words'} {extra ? 'to practise' : 'left for today'} ·{' '}
            <button type="button" className="st-link-btn" onClick={() => setWordStatus(card[0], 'known')}>
              I know this one already
            </button>
          </p>
        </div>
      )}
      {learning.length > 0 && (
        <ul className="st-word-list">
          {learning.map(([w, n], k) => (
            <li key={w}>
              <button
                type="button"
                className="st-word-pick"
                aria-label={`Review ${w} now`}
                onClick={() => {
                  // a word that isn't up today can still be practised
                  const inQueue = queue.findIndex(([q]) => q === w);
                  if (inQueue >= 0) setI(inQueue);
                  else {
                    setExtra(true);
                    setI(k);
                  }
                  setOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <span lang="am">{w}</span>
              </button>{' '}
              <small>{n.tr || fidelRoman(w)}</small>
              {n.meaning && ` · ${n.meaning}`}
              <span className={`st-when${isDue(n, today) ? ' due' : ''}`}>
                {isDue(n, today) ? 'due today' : `back ${comesBack(n.due!, today)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {knownWords.length > 0 && (
        <details className="st-known-words">
          <summary>Words you know ({knownWords.length})</summary>
          {knownWords.length > 12 && (
            <input
              type="search"
              className="st-known-find"
              placeholder="Find a word, in Amharic or English"
              aria-label="Find a word you know"
              value={find}
              onChange={e => setFind(e.target.value)}
            />
          )}
          {q && shownKnown.length === 0 && <p className="muted">No known word matches “{find.trim()}”.</p>}
          <ul className="st-word-list">
            {shownKnown.map(([w, n]) => (
              <li key={w}>
                <span lang="am">{w}</span> <small>{n.tr || fidelRoman(w)}</small>
                {n.meaning && ` · ${n.meaning}`}{' '}
                <button
                  type="button"
                  className="st-link-btn"
                  onClick={() => {
                    setWordNote(w, { ...n, streak: 0, due: localDay() }); // start over, from today
                    setWordStatus(w, 'learning');
                  }}
                >
                  Practise again
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

export type StoriesView =
  | { view: 'shelf' }
  | { view: 'story'; id: string }
  | { view: 'library'; id: string }
  | { view: 'mine'; id: string }
  | { view: 'add' }
  | { view: 'words' };

export default function StoriesPage(props: StoriesView) {
  const track = useProfile()?.track ?? 'amharic';
  let body: ReactNode;
  if (props.view === 'story') {
    const story = STORIES.find(s => s.id === props.id)!;
    body = (
      <Reader
        title={story.amharicTitle}
        subtitle={`${story.title} · Camp ${story.camp}`}
        backHref="/stories"
        backLabel="Stories"
        pages={storyPages(story)}
        how={STORY_VOICE}
        translateSentences
        note={story.note}
      />
    );
  } else if (props.view === 'library') {
    const book = libraryBook(props.id)!;
    body = (
      <Reader
        title={book.title}
        subtitle={`${book.titleEn} · Level ${book.level}`}
        backHref="/stories"
        backLabel="Stories"
        pages={libraryPages(book)}
        how={LIBRARY_VOICE}
        translateSentences={false}
        credits={<LibraryCredits book={book} />}
      />
    );
  } else if (props.view === 'mine') body = <MyBookReader id={props.id} />;
  else if (props.view === 'add') body = <AddBook />;
  else if (props.view === 'words') body = <Words />;
  else body = <Shelf />;
  return (
    <div className="learn-app">
      <LearnSidebar active="stories" track={track} />
      <main className="learn-main st-page">{body}</main>
    </div>
  );
}
