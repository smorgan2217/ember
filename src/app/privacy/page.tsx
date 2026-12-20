import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy · Ember" };

/** Ember's privacy policy. Public (Google asks for one before an app that uses Google Calendar can be published). */
export default function Privacy() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10 flex flex-col gap-5 text-text leading-relaxed">
      <Link href="/" className="text-accent font-semibold">
        Ember
      </Link>
      <h1 className="text-2xl font-bold">Privacy</h1>
      <p className="text-sm text-sub">Updated December 19, 2026</p>

      <p>
        Ember is a private habits and goals dashboard at ember.idlefalse.com, used by its owner and a few people they invite. It isn&apos;t sold, has no ads, and isn&apos;t open for
        anyone to sign up.
      </p>

      <h2 className="text-lg font-bold">What Ember keeps</h2>
      <p>
        Your email address and first name, and what you log in Ember: water, supplements, your top three, check-ins, gratitude, goals and settings. Copies of the calendars you add
        (calendar links you paste in, and your Life calendar if you connect Google). Each person&apos;s data is kept separate; nobody else using Ember can see it.
      </p>

      <h2 className="text-lg font-bold">Google</h2>
      <p>
        If you connect a Google account, Ember asks only for your email address (to show which account is connected) and access to calendars Ember itself creates. Ember makes one
        calendar there, called Life, and reads, adds, changes and removes events in it when you ask. It can&apos;t see your other calendars or anything else in your account. Your
        Google sign-in is stored encrypted and used only by Ember&apos;s server.
      </p>
      <p>
        Data from Google is used only to show and change your Life calendar in Ember. It isn&apos;t sold, shared with others, used for advertising, or used to train AI models.
        Ember&apos;s use and transfer of information received from Google APIs follows the{" "}
        <a className="text-accent underline underline-offset-4" href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>
      <p>You can disconnect Google at any time in Settings. Ember then stops using it and clears its copy; the Life calendar stays in your Google account.</p>

      <h2 className="text-lg font-bold">Where it&apos;s kept</h2>
      <p>
        Ember runs on Vercel and keeps its data in Supabase, both in the eastern United States (Virginia). Sign-in emails are sent by Resend. Ember uses no tracking or advertising cookies; it uses cookies
        only to keep you signed in and remember your theme.
      </p>

      <h2 className="text-lg font-bold">Removing your data</h2>
      <p>You can remove your account in Settings, which deletes your data from Ember. To ask anything about your data, contact the person who invited you to Ember.</p>
    </main>
  );
}
