'use client';

// /stats: how kwanqa is doing, for the team. The numbers come from
// /api/stats (supabase/events.sql), which only answers accounts listed in
// STATS_EMAILS.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase';
import { courseCatalog, courseContent } from '@/lib/courses';

type Stats = {
  days: number;
  learners: { today: number; new_today?: number; last_7_days: number; in_period: number; with_account: number; on_app: number };
  lessons: { started: number; finished: number; quit: number; reviews_finished: number; learners_who_finished_one: number };
  coming_back: {
    new_learners: number;
    came_back_next_day: number;
    new_learners_a_week_ago: number;
    came_back_within_a_week: number;
  };
  time?: {
    total_minutes: number;
    learners_timed: number;
    minutes_per_day: number | null;
    median_minutes: number | null;
    today_minutes: number;
  };
  by_learner?: {
    learner: string;
    with_account: boolean;
    on_app: boolean;
    minutes: number;
    days_used: number;
    lessons_finished: number;
    last_seen: string;
  }[];
  by_day: { day: string; learners: number; started: number; finished: number; minutes?: number }[];
  by_lesson: {
    track: string;
    camp: string;
    lesson: number;
    started: number;
    finished: number;
    quit: number;
    answered_before_quitting: number | null;
  }[];
};

const PERIODS = [7, 30, 90];

type LearnerSort = 'minutes' | 'days_used' | 'lessons_finished' | 'last_seen';
const LEARNER_COLUMNS: { key: LearnerSort; label: string }[] = [
  { key: 'minutes', label: 'Time' },
  { key: 'days_used', label: 'Days' },
  { key: 'lessons_finished', label: 'Lessons finished' },
  { key: 'last_seen', label: 'Last seen' },
];

/** "12 of 40 (30%)", or a dash when there's nothing to divide by yet. */
function share(part: number, whole: number) {
  return whole ? `${Math.round((part / whole) * 100)}%` : '–';
}

function lessonName(camp: string, lesson: number) {
  const course = courseCatalog.find(c => c.slug === camp);
  const title = courseContent[camp]?.sections[lesson]?.title?.replace(/^Lesson \d+\s*[–-]\s*/, '');
  const where = course ? `${course.track === 'english' ? 'English' : 'Amharic'} camp ${course.part}` : camp;
  return `${where} · lesson ${lesson + 1}${title ? `: ${title}` : ''}`;
}

/** 95 → "1 h 35 min", 4.5 → "4.5 min". */
function minutes(m: number | null | undefined) {
  if (m === null || m === undefined) return '–';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** Saves the learners table as a CSV file, for a spreadsheet. */
function downloadLearners(rows: NonNullable<Stats['by_learner']>, days: number) {
  const head = 'learner,minutes,days_used,lessons_finished,has_account,on_app,last_seen';
  const lines = rows.map(l =>
    [l.learner, l.minutes, l.days_used, l.lessons_finished, l.with_account, l.on_app, l.last_seen].join(','),
  );
  const blob = new Blob([[head, ...lines].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `kwanqa-learners-${days}-days-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** "today", "yesterday", or "3 days ago". */
function ago(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

function Stat({ value, label, note }: { value: string | number; label: string; note?: string }) {
  return (
    <div className="stats-card">
      <span className="stats-value">{value}</span>
      <span className="stats-label">{label}</span>
      {note && <span className="stats-note">{note}</span>}
    </div>
  );
}

export default function StatsView() {
  const { user, loading } = useAuth();
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [chart, setChart] = useState<'learners' | 'minutes'>('learners');
  const [reload, setReload] = useState(0);
  const [sortBy, setSortBy] = useState<LearnerSort>('minutes');
  const [updated, setUpdated] = useState<Date | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      try {
        const res = await fetch(`/api/stats?days=${days}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const body = await res.json();
        if (!alive) return;
        if (res.ok) {
          setStats(body);
          setUpdated(new Date());
          setError('');
        } else setError(body.error ?? 'Couldn’t load the numbers.');
      } catch {
        if (alive) setError('Couldn’t load the numbers. Are you online?');
      }
    })();
    return () => {
      alive = false;
    };
  }, [user, days, reload]);

  if (loading) return <main className="container stats-page" />;
  if (!user) {
    return (
      <main className="container stats-page">
        <h1 className="h2">kwanqa numbers</h1>
        <p className="lead">
          <Link href="/login?next=/stats">Log in</Link> with a team account to see them.
        </p>
      </main>
    );
  }

  const s = stats;
  // the learners table, in the order picked by tapping a column
  const learners = [...(s?.by_learner ?? [])].sort((a, b) =>
    sortBy === 'last_seen' ? b.last_seen.localeCompare(a.last_seen) : b[sortBy] - a[sortBy],
  );
  const value = (d: Stats['by_day'][number]) => (chart === 'minutes' ? (d.minutes ?? 0) : d.learners);
  const busiest = Math.max(1, ...(s?.by_day.map(value) ?? [1]));
  // the lessons people leave most: at least 3 starts, sorted by finish rate
  const lessons = [...(s?.by_lesson ?? [])].sort((a, b) =>
    a.track === b.track ? a.camp.localeCompare(b.camp, undefined, { numeric: true }) || a.lesson - b.lesson : a.track.localeCompare(b.track),
  );
  const hardest = (s?.by_lesson ?? [])
    .filter(l => l.started >= 3)
    .sort((a, b) => a.finished / a.started - b.finished / b.started)
    .slice(0, 3);

  return (
    <main className="container stats-page">
      <div className="stats-head">
        <div>
          <h1 className="h2">kwanqa numbers</h1>
          <p className="faint">Everyone who uses the site, with or without an account. Days are in UTC.</p>
        </div>
        <p className="faint small stats-updated">
          {updated && `Updated ${updated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · `}
          <button type="button" className="stats-link-btn" onClick={() => setReload(n => n + 1)}>
            Refresh
          </button>
        </p>
        <div className="stats-periods" role="group" aria-label="Period">
          {PERIODS.map(p => (
            <button
              key={p}
              type="button"
              className={`stats-period${p === days ? ' active' : ''}`}
              aria-pressed={p === days}
              onClick={() => setDays(p)}
            >
              {p} days
            </button>
          ))}
        </div>
      </div>

      {error && <p className="stats-error">{error}</p>}
      {!s && !error && <p className="faint">Loading…</p>}

      {s && (
        <>
          <h2 className="stats-title">Learners</h2>
          <div className="stats-grid">
            <Stat
              value={s.learners.today}
              label="today"
              note={s.learners.new_today !== undefined ? `${s.learners.new_today} new` : undefined}
            />
            <Stat value={s.learners.last_7_days} label="last 7 days" />
            <Stat value={s.learners.in_period} label={`last ${s.days} days`} />
            <Stat
              value={s.learners.with_account}
              label="with an account"
              note={`${share(s.learners.with_account, s.learners.in_period)} of learners`}
            />
            <Stat
              value={s.learners.on_app}
              label="on the phone app"
              note={`${share(s.learners.on_app, s.learners.in_period)} of learners`}
            />
          </div>

          {!s.time && (
            <p className="faint small">
              Time on kwanqa will show here once <code>supabase/events.sql</code> is run again in the Supabase SQL
              editor.
            </p>
          )}
          {s.time && (
            <>
              <h2 className="stats-title">Time on kwanqa</h2>
              <div className="stats-grid">
                <Stat value={minutes(s.time.today_minutes)} label="today, everyone together" />
                <Stat value={minutes(s.time.total_minutes)} label={`last ${s.days} days`} note={`${s.time.learners_timed} learners`} />
                <Stat value={minutes(s.time.minutes_per_day)} label="per learner, on a day they come" />
                <Stat value={minutes(s.time.median_minutes)} label="typical learner, whole period" note="half spent more, half less" />
              </div>
            </>
          )}

          <h2 className="stats-title">Do they come back?</h2>
          <div className="stats-grid">
            <Stat
              value={share(s.coming_back.came_back_next_day, s.coming_back.new_learners)}
              label="came back the next day"
              note={`${s.coming_back.came_back_next_day} of ${s.coming_back.new_learners} new learners`}
            />
            <Stat
              value={share(s.coming_back.came_back_within_a_week, s.coming_back.new_learners_a_week_ago)}
              label="came back within a week"
              note={`${s.coming_back.came_back_within_a_week} of ${s.coming_back.new_learners_a_week_ago} who started over a week ago`}
            />
          </div>

          <h2 className="stats-title">Lessons</h2>
          <div className="stats-grid">
            <Stat value={s.lessons.started} label="started" />
            <Stat value={s.lessons.finished} label="finished" note={`${share(s.lessons.finished, s.lessons.started)} of the ones started`} />
            <Stat value={s.lessons.quit} label="left early" note="pressed ✕ before the end" />
            <Stat value={s.lessons.reviews_finished} label="mistake reviews finished" />
            <Stat
              value={s.lessons.learners_who_finished_one}
              label="learners finished one"
              note={`${share(s.lessons.learners_who_finished_one, s.learners.in_period)} of learners`}
            />
          </div>

          <div className="stats-chart-head">
            <h2 className="stats-title">{chart === 'minutes' ? 'Minutes on kwanqa each day' : 'Learners each day'}</h2>
            {s.time && (
              <div className="stats-periods" role="group" aria-label="Chart">
                {(['learners', 'minutes'] as const).map(c => (
                  <button
                    key={c}
                    type="button"
                    className={`stats-period${c === chart ? ' active' : ''}`}
                    aria-pressed={c === chart}
                    onClick={() => setChart(c)}
                  >
                    {c === 'minutes' ? 'Minutes' : 'Learners'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="stats-chart" role="img" aria-label={chart === 'minutes' ? 'Minutes each day' : 'Learners each day'}>
            {s.by_day.map(d => (
              <div
                key={d.day}
                className={`stats-bar${d.day === s.by_day[s.by_day.length - 1]?.day ? ' today' : ''}`}
                style={{ height: `${Math.max(2, (value(d) / busiest) * 100)}%` }}
                title={`${d.day}: ${d.learners} learners, ${d.started} lessons started, ${d.finished} finished${d.minutes ? `, ${minutes(d.minutes)} on kwanqa` : ''}`}
              />
            ))}
          </div>
          <div className="stats-chart-axis faint small">
            <span>{s.by_day[0]?.day}</span>
            <span>busiest day: {chart === 'minutes' ? minutes(busiest) : `${busiest} learners`}</span>
            <span>{s.by_day[s.by_day.length - 1]?.day}</span>
          </div>

          {hardest.length > 0 && (
            <>
              <h2 className="stats-title">Where people give up</h2>
              <ul className="stats-hardest">
                {hardest.map(l => (
                  <li key={`${l.camp}-${l.lesson}`}>
                    <strong>{lessonName(l.camp, l.lesson)}</strong>: {share(l.finished, l.started)} finish
                    {l.answered_before_quitting !== null && `, people who leave answered about ${Math.round(l.answered_before_quitting)} questions first`}
                  </li>
                ))}
              </ul>
            </>
          )}

          {s.time && s.by_learner?.length === 0 && (
            <>
              <h2 className="stats-title">Each learner</h2>
              <p className="faint">No learners in this period yet. It fills in as people use kwanqa.</p>
            </>
          )}
          {s.by_learner && s.by_learner.length > 0 && (
            <>
              <h2 className="stats-title">Each learner</h2>
              <p className="faint small">
                Tap a column to sort by it. Learners are a short random id from their device, never a name or email.{' '}
                <button type="button" className="stats-link-btn" onClick={() => downloadLearners(learners, s.days)}>
                  Download as CSV
                </button>
                {s.by_learner.length >= 200 && ' Showing the 200 learners with the most time.'}
              </p>
              <div className="stats-table-wrap">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th>Learner</th>
                      {LEARNER_COLUMNS.map(c => (
                        <th key={c.key} aria-sort={sortBy === c.key ? 'descending' : undefined}>
                          <button type="button" className="stats-sort" onClick={() => setSortBy(c.key)}>
                            {c.label}
                            {sortBy === c.key && ' ↓'}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {learners.map(l => (
                      <tr key={l.learner + l.last_seen}>
                        <td>
                          <code>{l.learner}</code>
                          {l.with_account && <span className="stats-tag">account</span>}
                          {l.on_app && <span className="stats-tag">app</span>}
                        </td>
                        <td>{minutes(l.minutes)}</td>
                        <td>{l.days_used}</td>
                        <td>{l.lessons_finished}</td>
                        <td>{ago(l.last_seen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h2 className="stats-title">Every lesson</h2>
          {lessons.length === 0 ? (
            <p className="faint">No lessons started yet in this period.</p>
          ) : (
            <div className="stats-table-wrap">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Lesson</th>
                    <th>Started</th>
                    <th>Finished</th>
                    <th>Finish rate</th>
                    <th>Left early</th>
                  </tr>
                </thead>
                <tbody>
                  {lessons.map(l => (
                    <tr key={`${l.camp}-${l.lesson}`}>
                      <td>{lessonName(l.camp, l.lesson)}</td>
                      <td>{l.started}</td>
                      <td>{l.finished}</td>
                      <td>{share(l.finished, l.started)}</td>
                      <td>{l.quit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}
