import type { Metadata } from 'next';
import { PageHero } from '@/components/sections';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What kwanqa collects, why, who helps us run the app, and how to see, download or delete your data.',
};

const CONTACT = 'kwanqa.team@gmail.com';
const UPDATED = 'December 23, 2026';

// Plain-language privacy policy. Keep it in step with what the site actually
// collects, and have it reviewed by a lawyer before a public launch.
export default function PrivacyPage() {
  return (
    <main>
      <PageHero
        kicker="Legal"
        title="Privacy policy"
        lead={`How kwanqa collects, uses, and protects your information. Last updated ${UPDATED}.`}
        pose="happy"
      />
      <section className="section">
        <div className="container">
          <article className="prose legal">
            <p>
              kwanqa (“we”, “us”) helps people learn Amharic and English. We collect only what we
              need to run your lessons and save your progress. We don’t sell your information, and
              we don’t show ads.
            </p>

            <h2>What we collect</h2>
            <ul>
              <li>
                <strong>Account details:</strong> your name and email address. If you sign up with
                an email and password, your password is stored securely by our login provider as a
                scrambled (hashed) value, so we never see it. If you continue with Google, Google shares
                your name, email address, and profile picture with us.
              </li>
              <li>
                <strong>Your “Get started” answers:</strong> the language you want to learn, the
                languages you speak, your level, why you’re learning, how you heard about kwanqa,
                and your daily goal.
              </li>
              <li>
                <strong>Learning progress:</strong> lessons completed, grass earned, your streak,
                and a daily log of lessons, answers, and minutes practiced. We also save your time zone,
                so reminders arrive at the right hour.
              </li>
              <li>
                <strong>Technical information:</strong> like most websites, our hosting provider
                keeps basic logs (such as IP address and browser type) to keep the site secure and
                working.
              </li>
              <li>
                <strong>Visitor numbers:</strong> Vercel Web Analytics counts which pages are visited
                and which lessons are finished, with the visitor’s country, device type, browser,
                and the site they came from. It uses no cookies and doesn’t identify you, and we only
                see totals.
              </li>
              <li>
                <strong>Lesson activity:</strong> when you open kwanqa (once a day), start a lesson,
                finish it, or leave it early, we save that event with the lesson, your level from the
                survey, how many questions you answered, and whether you’re on the website or the
                app. We also count how many minutes you spend on kwanqa (only while the page is
                showing and you’ve used it in the last minute), so we know how long people learn. Each device gets a random ID, kept in your browser, so we can count how many
                people come back; it isn’t linked to your name or email. If you’re logged in, the event
                is also linked to your account. Only the kwanqa team sees these, as totals and per-device summaries without names or emails.
              </li>
              <li>
                <strong>Your voice, in Talk with Walia:</strong> when you tap the microphone, your
                browser or phone asks for permission first. Your answer is recorded only while the
                mic is on, sent to Microsoft Azure AI Speech to be written down as text, and not kept
                by us or saved with your account. You can always type your answers instead.
              </li>
              <li>
                <strong>Words you look up and answers in Talk:</strong> to explain a word in a story,
                or to reply to you in Talk, we send that word, its sentence or your answer to an AI
                service. We don’t send your name or email with it. To keep costs fair, we count how
                many of these you use each day, and delete those counts after 60 days.
              </li>
              <li>
                <strong>Family mode:</strong> if you join a family, its members can see your name,
                the days you practised in the last four months, and how many lessons you’ve finished.
                Nobody else can. You can leave a family at any time.
              </li>
            </ul>

            <h2>Information stored on your device</h2>
            <p>
              We save your progress and survey answers in your browser so you can learn before
              creating an account, and to keep you logged in. We don’t use advertising or tracking
              cookies. When you log out, kwanqa clears your progress and answers from that device
              (they stay saved in your account).
            </p>
            <p>
              Books you add in Stories are kept only in your browser. They’re never uploaded to us.
              The words you mark as learning or known (and their meanings) are kept in your browser,
              and, if you’re logged in, saved to your account so they follow you to other devices.
            </p>

            <h2>How we use your information</h2>
            <ul>
              <li>To run your lessons, save your progress, and keep it in sync across devices.</li>
              <li>To send account emails, such as confirming your email or resetting your password.</li>
              <li>
                To send practice reminder emails at 7 pm your time: when your streak is about to
                end, and now and then when you haven’t practised for a while (we stop after six
                months). You can turn these off on your profile or with the link in any reminder.
              </li>
              <li>
                To send a greeting email on Ethiopian holidays, such as Enkutatash, Meskel, Genna,
                Timket, and Fasika. These have their own switch on your profile and their own
                unsubscribe link.
              </li>
              <li>To understand, in general terms, who is learning and why, so we can improve our courses.</li>
              <li>To keep kwanqa secure and prevent misuse.</li>
            </ul>

            <h2>Who we share it with</h2>
            <p>
              We use a few trusted services to run kwanqa. They handle your information only to
              provide their service to us:
            </p>
            <ul>
              <li><strong>Supabase:</strong> accounts, login, and saving your progress (hosted in the United States).</li>
              <li><strong>Vercel:</strong> hosts the kwanqa website and counts anonymous page visits.</li>
              <li><strong>Resend:</strong> sends our account and reminder emails.</li>
              <li><strong>Microsoft Azure AI Speech:</strong> turns your spoken answers into text, and reads lessons and Walia’s replies aloud.</li>
              <li><strong>An AI language service:</strong> explains words you look up and writes Walia’s replies in Talk.</li>
              <li><strong>Google:</strong> only if you choose “Continue with Google”.</li>
              <li><strong>Cloudflare:</strong> manages our domain name.</li>
            </ul>
            <p>
              We don’t sell or rent your information, and we don’t share it with advertisers. We
              may disclose information if required by law.
            </p>

            <h2>How long we keep it</h2>
            <p>
              We keep your account and progress for as long as your account exists. When you
              delete your account, we delete your account, progress, answers, reminder settings,
              family membership and daily usage counts, except where we must keep something to
              comply with the law. Records of lessons you started or finished stay in our totals,
              with nothing that links them to you.
            </p>

            <h2>Your choices and rights</h2>
            <ul>
              <li><strong>See or correct your information:</strong> your name, answers, and progress are on your profile page, and you can change your name there.</li>
              <li><strong>Retake the survey</strong> at any time from your profile.</li>
              <li><strong>Turn off reminder or holiday emails</strong> on your profile, or with the link in any of those emails.</li>
              <li><strong>Delete your account</strong> at any time from your profile page (Account → Delete account). It deletes your account, progress and family membership right away.</li>
              <li><strong>Download a copy of your information</strong> from your profile page (Account → Download my data). It’s one file with your account, progress, lesson activity, family and the words you’ve marked. You can also email us for a copy.</li>
            </ul>

            <h2>Permissions we ask for</h2>
            <ul>
              <li>
                <strong>Microphone:</strong> only for Talk with Walia, and only after you tap the
                mic. Say no, and you can still type every answer.
              </li>
              <li>
                <strong>Notifications (phone app):</strong> only if you turn on streak reminders. They
                are scheduled on your phone, not sent from our servers.
              </li>
            </ul>
            <p>
              kwanqa never asks for your camera, location, contacts, or photos. You can change these
              permissions at any time in your browser’s site settings or your phone’s Settings app.
            </p>

            <h2>Children</h2>
            <p>
              kwanqa is made for families, but children under 13 should use it with a parent or
              guardian. If you believe a child under 13 has given us personal information without a
              parent’s consent, contact us and we’ll delete it.
            </p>

            <h2>Security</h2>
            <p>
              Everything on kwanqa is sent over encrypted connections (HTTPS). Passwords are
              hashed, and our database rules only let each learner read and change their own
              progress. No system is perfectly secure, but we work to protect your information.
            </p>

            <h2>Changes to this policy</h2>
            <p>
              If we change this policy, we’ll update the date at the top. For important changes,
              we’ll let you know on the site or by email.
            </p>

            <h2>Contact us</h2>
            <p>
              Questions or requests? Email us at <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
