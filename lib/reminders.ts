import { createHmac, timingSafeEqual } from 'node:crypto';
import { holidays, type Holiday, type HolidayId } from '@/lib/holidays';

// Reminder emails (server only). Every hour the scheduler calls /api/reminders:
// - streak reminders go out at 7 pm local time to learners who practiced
//   yesterday but not yet today, so their climb streak is about to end;
// - come-back emails go out at 7 pm local time when a learner has been away
//   for a while (or signed up and never started), on the schedule below;
// - holiday emails go out at 9 am local time on each Ethiopian holiday.

export const SITE_URL = 'https://kwanqa.com';
export const REMINDER_HOUR = 19;
export const HOLIDAY_HOUR = 9;

export type Candidate = {
  user_id: string;
  email: string;
  name: string | null;
  time_zone: string;
  days: unknown;
  last_sent: string | null;
};

export type HolidayCandidate = {
  user_id: string;
  email: string;
  name: string | null;
  time_zone: string;
  track: string | null;
  last_holiday: string | null;
};

export type ComebackCandidate = {
  user_id: string;
  email: string;
  name: string | null;
  time_zone: string;
  track: string | null;
  /** The last day they practised (YYYY-MM-DD), or null if they never have. */
  last_day: string | null;
  signed_up: string;
  grass: number;
  last_comeback: string | null;
};

/** Which emails an unsubscribe link turns off. */
export type ReminderKind = 'streak' | 'holidays';

/** Today's date (YYYY-MM-DD) and hour in a time zone; falls back to UTC for unknown zones. */
export function localTime(now: Date, timeZone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  } catch {
    return localTime(now, 'UTC');
  }
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

function previousDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Whole days from one YYYY-MM-DD to another. */
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

// Days away when Walia writes. Often at first, like a friend checking in,
// then monthly for half a year, then he stops, so kwanqa never ends up as spam.
export const COMEBACK_DAYS = [2, 3, 4, 5, 7, 10, 14, 21, 30, 60, 90, 120, 150, 180];
// Days since signing up, for learners who never finished a first lesson.
export const FIRST_LESSON_DAYS = [1, 2, 3, 5, 7, 14, 30];

/** Days in a row up to and including `lastDay`. */
function streakEnding(days: Set<string>, lastDay: string) {
  let count = 0;
  for (let day = lastDay; days.has(day); day = previousDay(day)) count++;
  return count;
}

/** The learner's streak if they should get a reminder right now, otherwise null. */
export function reminderFor(candidate: Candidate, now: Date) {
  const { date: today, hour } = localTime(now, candidate.time_zone);
  if (hour !== REMINDER_HOUR || candidate.last_sent === today) return null;
  const days = new Set(Array.isArray(candidate.days) ? candidate.days.filter(d => typeof d === 'string') : []);
  const yesterday = previousDay(today);
  if (days.has(today) || !days.has(yesterday)) return null;
  return { today, streak: streakEnding(days, yesterday) };
}

/** The come-back email this learner should get right now (7 pm on a scheduled day), or null. */
export function comebackFor(candidate: ComebackCandidate, now: Date) {
  const { date: today, hour } = localTime(now, candidate.time_zone);
  if (hour !== REMINDER_HOUR || candidate.last_comeback === today) return null;
  if (candidate.last_day) {
    const away = daysBetween(candidate.last_day, today);
    return COMEBACK_DAYS.includes(away) ? { today, away, started: true } : null;
  }
  const since = daysBetween(candidate.signed_up, today);
  return FIRST_LESSON_DAYS.includes(since) ? { today, away: since, started: false } : null;
}

/** YYYY-MM-DD of a holiday in a year (holiday dates are calendar days). */
function holidayDate(holiday: Holiday, year: number) {
  const d = holiday.date(year);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The holiday to email this learner about right now (9 am on the day), or null. */
export function holidayFor(candidate: HolidayCandidate, now: Date) {
  const { date: today, hour } = localTime(now, candidate.time_zone);
  if (hour !== HOLIDAY_HOUR) return null;
  const year = Number(today.slice(0, 4));
  const holiday = holidays.find(h => holidayDate(h, year) === today);
  if (!holiday) return null;
  const key = `${holiday.id}-${year}`; // one email per holiday per year
  if (candidate.last_holiday === key) return null;
  return { holiday, key };
}

// Unsubscribe links are signed, so nobody can turn off someone else's emails.
// Streak links keep their original signature so emails already sent keep working.
function signature(userId: string, secret: string, kind: ReminderKind) {
  const scope = kind === 'streak' ? 'unsubscribe' : `unsubscribe-${kind}`;
  return createHmac('sha256', secret).update(`${scope}:${userId}`).digest('base64url');
}

const kindParam = (kind: ReminderKind) => (kind === 'streak' ? '' : `&k=${kind}`);

export function unsubscribeUrl(userId: string, secret: string, kind: ReminderKind = 'streak') {
  return `${SITE_URL}/unsubscribe?u=${userId}&t=${signature(userId, secret, kind)}${kindParam(kind)}`;
}

export function oneClickUnsubscribeUrl(userId: string, secret: string, kind: ReminderKind = 'streak') {
  return `${SITE_URL}/api/unsubscribe?u=${userId}&t=${signature(userId, secret, kind)}${kindParam(kind)}`;
}

export function validUnsubscribe(userId: string, token: string, secret: string, kind: ReminderKind = 'streak') {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return false;
  const expected = Buffer.from(signature(userId, secret, kind));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] ?? '';

/** The shared kwanqa email layout: logo, a white card with Walia, a button, and a footer. */
/** Escapes text for HTML and marks runs of Ge’ez script as Amharic, so screen
 * readers in email apps read ሰላም in Amharic instead of spelling it out. */
function withAmharic(text: string) {
  return escapeHtml(text).replace(/[\u1200-\u137F]+(?:[\s·!?.,]+[\u1200-\u137F]+)*/g, run => `<span lang="am">${run}</span>`);
}

function emailLayout(o: {
  heading: string;
  feature?: string;
  paragraphs: string[];
  button: { label: string; href: string };
  footer: string;
  unsubscribe: { label: string; href: string };
  /** The grey preview line inboxes show after the subject. */
  preheader?: string;
}) {
  // Hidden text at the very top: inboxes show it as the preview line, instead
  // of picking up "kwanqa" from the logo's alt text.
  const preheader = o.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escapeHtml(o.preheader)}</div>\n  `
    : '';
  const paragraphs = o.paragraphs
    .map(p => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#777777;">${withAmharic(p)}</p>`)
    .join('\n        ');
  return `<div lang="en" dir="ltr" style="margin:0;padding:32px 16px;background:#fcede6;font-family:'Nunito','Segoe UI',Helvetica,Arial,sans-serif;">
  ${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;">
    <tr>
      <td style="padding:0 0 20px;text-align:center;">
        <a href="${SITE_URL}" style="text-decoration:none;">
          <img src="${SITE_URL}/email/kwanqa-logo.png" width="158" height="38" alt="kwanqa" style="display:inline-block;border:0;" />
        </a>
      </td>
    </tr>
    <tr>
      <td style="background:#ffffff;border:2px solid #e5e5e5;border-bottom-width:5px;border-radius:24px;padding:32px 32px 28px;text-align:center;">
        <!-- Walia jumps (an animated GIF); email apps that don't play GIFs show him standing -->
        <img src="${SITE_URL}/email/walia-jump.gif" width="120" height="174" alt="Walia the ibex, jumping" style="display:inline-block;border:0;" />
        <h1 style="margin:16px 0 10px;font-size:26px;line-height:1.25;font-weight:800;color:#3c3c3c;">${withAmharic(o.heading)}</h1>
        ${o.feature ? `<p style="margin:0 0 18px;font-size:22px;line-height:1.5;font-weight:800;color:#d2582e;">${withAmharic(o.feature)}</p>` : ''}
        ${paragraphs}
        <a href="${o.button.href}" style="display:inline-block;margin-top:10px;padding:15px 32px;border-radius:16px;background:#d2582e;border-bottom:4px solid #a8431f;color:#ffffff;font-size:15px;font-weight:800;letter-spacing:1px;text-transform:uppercase;text-decoration:none;">
          ${escapeHtml(o.button.label)}
        </a>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px 0;text-align:center;font-size:12px;line-height:1.6;color:#a08a7c;">
        ${escapeHtml(o.footer)}<br />
        <a href="${escapeHtml(o.unsubscribe.href)}" style="color:#a08a7c;">${escapeHtml(o.unsubscribe.label)}</a>
      </td>
    </tr>
  </table>
</div>`;
}

/** The streak reminder: subject, HTML and plain text. */
export function reminderEmail(name: string | null, streak: number, unsubscribe: string) {
  const first = firstName(name);
  const hello = first ? `ሰላም ${first}!` : 'ሰላም!';
  const days = streak === 1 ? '1 day' : `${streak} days`;
  const subject = `Keep your ${streak}-day streak going 🐐`;
  const learn = `${SITE_URL}/courses`;
  const line = `You’ve climbed ${days} in a row. One short lesson today keeps your streak alive.`;

  const text = [hello, '', line, '', `Keep climbing: ${learn}`, '', 'Walia from kwanqa', '', `Don’t want these reminders? Turn them off: ${unsubscribe}`].join('\n');
  const html = emailLayout({
    heading: hello,
    feature: `🔥 ${days}`,
    paragraphs: [line],
    button: { label: 'Keep climbing', href: learn },
    footer: 'You’re getting this because you have a kwanqa account and a climb streak.',
    unsubscribe: { label: 'Turn off practice reminders', href: unsubscribe },
    preheader: line,
  });
  return { subject, html, text };
}

type ComebackCopy = { subject: string; heading: string; feature?: string; line: string; button: string };

const language = (track: string | null) => (track === 'english' ? 'English' : 'Amharic');

/** For learners who signed up but never finished a lesson, by days since signing up. */
function firstLessonCopy(days: number, track: string | null): ComebackCopy {
  const lang = language(track);
  if (days === 1)
    return {
      subject: 'Your first lesson takes 3 minutes 🐐',
      heading: 'Walia saved you a spot',
      line: `Your ${lang} climb starts with one short lesson. Three minutes, and you’ll know your first words.`,
      button: 'Start my first lesson',
    };
  if (days === 2)
    return {
      subject: `ሰላም is your first ${lang === 'Amharic' ? 'word' : 'step'}. Ready?`,
      heading: 'One tap to start',
      feature: 'ሰላም · selam · hello',
      line: `Walia is at the bottom of the trail, waiting to teach you ${lang}. Your first lesson is ready.`,
      button: 'Start climbing',
    };
  if (days === 3)
    return {
      subject: 'Walia is still at the bottom of the mountain',
      heading: 'The trail is waiting',
      line: `Every learner starts with one lesson. Yours is three minutes away.`,
      button: 'Take the first step',
    };
  if (days <= 7)
    return {
      subject: `Your ${lang} won’t learn itself 👀`,
      heading: 'Still thinking about it?',
      line: 'Short lessons, real conversations, and Walia cheering you on. Give it three minutes today.',
      button: 'Try one lesson',
    };
  if (days <= 14)
    return {
      subject: 'Two weeks, zero lessons. Walia is worried.',
      heading: 'Two weeks already',
      line: `Learning ${lang} gets easier with every lesson. The hardest part is the first one.`,
      button: 'Start today',
    };
  return {
    subject: 'Happy 30 days of… nothing? 📆',
    heading: 'It doesn’t have to be this way',
    feature: '30 days, 0 lessons',
    line: 'Walia won’t keep bugging you. But your first lesson is still here, whenever you’re ready.',
    button: 'Start my climb',
  };
}

/** For learners who stopped practising, by days away. */
function awayCopy(days: number, track: string | null, grass: number): ComebackCopy {
  const lang = language(track);
  const grassLine = grass > 0 ? `You grew ${grass} grass on your climb. ` : '';
  if (days === 2)
    return {
      subject: `Your ${lang} won’t practise itself.`,
      heading: 'Practice makes progress!',
      line: 'A few minutes a day is all it takes. Walia kept your place on the trail.',
      button: 'Practise now',
    };
  if (days === 3)
    return {
      subject: 'Walia noticed you’re missing 👀',
      heading: 'Three days away',
      line: `${grassLine}One short lesson today and you’re climbing again.`,
      button: 'Back to the trail',
    };
  if (days === 4)
    return {
      subject: 'These reminders don’t seem to be working…',
      heading: 'Walia tried everything',
      line: 'He’s not giving up on you. Five minutes. That’s all he asks.',
      button: 'Fine, one lesson',
    };
  if (days === 5)
    return {
      subject: 'ናፍቀውናል · We miss you',
      heading: 'ናፍቀውናል!',
      feature: 'nafqewnal · we miss you',
      line: `Walia’s been practising ${lang} alone, and it’s not the same. Come back for one lesson.`,
      button: 'I’m back',
    };
  if (days === 7)
    return {
      subject: 'A week without ቋንቋ',
      heading: 'One week away',
      feature: '7 days',
      line: `${grassLine}The words you learned are still there. A quick review brings them right back.`,
      button: 'Review my words',
    };
  if (days === 10)
    return {
      subject: 'Walia is still waiting at the trail 🐐',
      heading: 'Ten days. Walia counted.',
      line: 'Pick up exactly where you left off. Your progress is saved.',
      button: 'Pick up where I left off',
    };
  if (days === 14)
    return {
      subject: 'Your grass is wilting 🌱',
      heading: 'Two weeks away',
      line: `${grassLine}A little practice keeps it green.`,
      button: 'Water my grass',
    };
  if (days === 21)
    return {
      subject: 'Three weeks. Walia is getting worried.',
      heading: 'Is everything okay?',
      line: `Life gets busy. When you’re ready, ${lang} is right where you left it.`,
      button: 'Climb again',
    };
  if (days === 30)
    return {
      subject: 'Happy 30 days of… nothing? 📆',
      heading: `No ${lang}. No progress.`,
      feature: '30 days',
      line: 'It doesn’t have to be this way. One lesson today starts a brand-new streak.',
      button: 'Get back on track',
    };
  return {
    subject: 'Walia hasn’t forgotten you',
    heading: 'Still here, still climbing',
    line: `Whenever you’re ready to pick up ${lang} again, your progress is saved and Walia is waiting.`,
    button: 'Come back to kwanqa',
  };
}

/** A come-back email: subject, HTML and plain text. */
export function comebackEmail(
  c: Pick<ComebackCandidate, 'name' | 'track' | 'grass'>,
  due: { away: number; started: boolean },
  unsubscribe: string,
) {
  const copy = due.started ? awayCopy(due.away, c.track, c.grass) : firstLessonCopy(due.away, c.track);
  const first = firstName(c.name);
  const hello = first ? `ሰላም ${first}!` : 'ሰላም!';
  const learn = `${SITE_URL}/courses`;
  const text = [
    hello,
    '',
    copy.heading,
    copy.line,
    '',
    `${copy.button}: ${learn}`,
    '',
    'Walia from kwanqa',
    '',
    `Don’t want these emails? Turn them off: ${unsubscribe}`,
  ].join('\n');
  const html = emailLayout({
    heading: copy.heading,
    feature: copy.feature,
    paragraphs: [hello, copy.line],
    button: { label: copy.button, href: learn },
    footer: 'You’re getting this because you have a kwanqa account with practice reminders on.',
    unsubscribe: { label: 'Turn off practice reminders', href: unsubscribe },
    preheader: copy.line,
  });
  return { subject: copy.subject, html, text };
}

/** What each holiday email says about the day. */
const HOLIDAY_COPY: Record<HolidayId, { subject: string; today: string; enjoy: string; learnAmharic: string; learnEnglish: string }> = {
  enkutatash: {
    subject: 'Happy Ethiopian New Year',
    today: 'Today is Enkutatash, Meskerem 1, the first day of the new Ethiopian year.',
    enjoy: 'Enjoy the day with your family, and may the new year bring you peace and health.',
    learnAmharic: 'When you have a few minutes, take today’s short holiday lesson and learn the New Year greetings in Amharic.',
    learnEnglish: 'When you have a few minutes, take today’s short holiday lesson and learn to talk about the Ethiopian New Year in English.',
  },
  meskel: {
    subject: 'Happy Meskel',
    today: 'Today is Meskel, when Ethiopians celebrate the Finding of the True Cross around the Demera bonfire.',
    enjoy: 'Enjoy the celebration with your family and your community.',
    learnAmharic: 'When you have a few minutes, take today’s short holiday lesson and learn the words of Meskel in Amharic.',
    learnEnglish: 'When you have a few minutes, take today’s short holiday lesson and learn to explain Meskel in English.',
  },
  genna: {
    subject: 'Merry Christmas, Melkam Genna',
    today: 'Today is Genna, Ethiopian Christmas.',
    enjoy: 'Enjoy the feast and the time with the people you love.',
    learnAmharic: 'When you have a few minutes, take today’s short holiday lesson and learn the Christmas greetings in Amharic.',
    learnEnglish: 'When you have a few minutes, take today’s short holiday lesson and learn to explain Genna in English.',
  },
  timket: {
    subject: 'Happy Timket',
    today: 'Today is Timket, the celebration of Epiphany.',
    enjoy: 'Enjoy the processions, the singing, and the day with your loved ones.',
    learnAmharic: 'When you have a few minutes, take today’s short holiday lesson and learn the words of Timket in Amharic.',
    learnEnglish: 'When you have a few minutes, take today’s short holiday lesson and learn to describe Timket in English.',
  },
  fasika: {
    subject: 'Happy Easter, Melkam Fasika',
    today: 'Today is Fasika, Ethiopian Easter. The long fast is over.',
    enjoy: 'Enjoy the feast with your family.',
    learnAmharic: 'When you have a few minutes, take today’s short holiday lesson and learn the Easter greetings in Amharic.',
    learnEnglish: 'When you have a few minutes, take today’s short holiday lesson and learn to talk about Ethiopian Easter in English.',
  },
};

/** A holiday greeting email: subject, HTML and plain text. */
export function holidayEmail(name: string | null, holiday: Holiday, track: string | null, unsubscribe: string) {
  const copy = HOLIDAY_COPY[holiday.id];
  const first = firstName(name);
  const subject = first ? `${copy.subject}, ${first}` : copy.subject;
  const lesson = `${SITE_URL}/holidays/${holiday.id}`;
  const learn = track === 'english' ? copy.learnEnglish : copy.learnAmharic;
  const heading = first ? `ሰላም ${first}!` : 'ሰላም!';

  const text = [
    heading,
    '',
    holiday.greeting.amharic,
    holiday.greeting.english,
    '',
    copy.today,
    copy.enjoy,
    '',
    learn,
    `Holiday lesson: ${lesson}`,
    '',
    'Walia from kwanqa',
    '',
    `Don’t want holiday emails? Turn them off: ${unsubscribe}`,
  ].join('\n');

  const html = emailLayout({
    heading,
    feature: holiday.greeting.amharic,
    paragraphs: [holiday.greeting.english, `${copy.today} ${copy.enjoy}`, learn],
    button: { label: 'Open the holiday lesson', href: lesson },
    footer: 'You’re getting this because you have a kwanqa account.',
    unsubscribe: { label: 'Turn off holiday emails', href: unsubscribe },
    preheader: `${holiday.greeting.english} ${copy.today}`,
  });
  return { subject, html, text };
}
