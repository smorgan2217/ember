import Link from "next/link";
import { getClaudeSpend } from "../claude-actions";
import { ClaudeSpend } from "./claude-spend";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { inviteStatus, type InviteStatus } from "@/lib/invites";
import { appVersion } from "@/lib/env";
import { FirstNameRow, InviteForm } from "./forms";
import { cancelInvite, resendInvite } from "./actions";
import { ThemePicker } from "./theme-picker";
import { SidePicker } from "./side-picker";
import { MENU_SIDE_COOKIE, parseMenuSide } from "@/lib/menu-side";
import { AuthenticatorRow } from "./authenticator";
import { RemoveAccount } from "./remove-account";
import { SignOutButton } from "@/components/sign-out-button";
import { createClient } from "@/lib/supabase/server";
import { verifiedTotpFactor } from "@/lib/mfa";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import { HabitSettings, type HabitSettingsData } from "./habits";
import { LifeAreas } from "./life-areas";
import { cleanAreas } from "@/lib/reviews";
import { CalendarSettings } from "./calendars";
import { GoogleRow, type GoogleInfo } from "./google";
import { linkHint, type FeedColor, type FeedInfo } from "@/lib/calendar/types";
import { dayKey } from "@/lib/day";
import { activeOn } from "@/lib/day-data/build";
import { STREAK_KEYS, type StreakKey, type TimeOfDay } from "@/lib/day-data/types";

const STATUS_TEXT: Record<InviteStatus, string> = {
  pending: "Waiting",
  accepted: "Joined",
  expired: "Expired",
  revoked: "Cancelled",
};

function shortDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric" }).format(new Date(iso));
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const side = parseMenuSide((await cookies()).get(MENU_SIDE_COOKIE)?.value);
  const supabase = await createClient();
  type Invite = { id: string; email: string; created_at: string; expires_at: string; accepted_at: string | null; revoked_at: string | null; accepted_user_id: string | null };
  // All of Settings' reads at once, rather than one after another.
  const googleResult = (await searchParams).google;
  const [factor, habits, feeds, invites, google, areas, claudeMine] = await Promise.all([
    verifiedTotpFactor(supabase),
    loadHabitSettings(supabase),
    loadFeeds(supabase),
    user.isAdmin
      ? createAdminClient()
          .from("invites")
          .select("id, email, created_at, expires_at, accepted_at, revoked_at, accepted_user_id")
          .order("created_at", { ascending: false })
          .limit(50)
          .then(({ data }) => (data ?? []) as Invite[])
      : Promise.resolve([] as Invite[]),
    supabase
      .from("google_connections")
      .select("google_email, last_synced_at, fail_count, last_error")
      .maybeSingle()
      .then(({ data, error }): GoogleInfo | undefined =>
        error ? undefined : data ? { email: data.google_email, lastSyncedAt: data.last_synced_at, failCount: data.fail_count, lastError: data.last_error } : null,
      ),
    // Life areas (0012). Before that update the review isn't there, so the section says so.
    supabase
      .from("weekly_reviews")
      .select("id", { head: true, count: "exact" })
      .then(async ({ error }) => {
        if (error) return { ready: false, list: cleanAreas(null) };
        const { data } = await supabase.from("settings").select("value").eq("key", "life_areas").lte("effective_from", dayKey()).order("effective_from", { ascending: false }).limit(1).maybeSingle();
        return { ready: true, list: cleanAreas(data?.value) };
      }),
    getClaudeSpend().catch(() => null),
  ]);

  return (
    <main className="mx-auto w-full max-w-2xl flex flex-col gap-4">
      {/* iOS-style back button: the way home on every screen size. */}
      <Link
        href="/"
        className="self-start -ml-2 -mb-2 flex items-center gap-0.5 min-h-11 px-2 rounded-xl text-accent font-semibold text-[17px] hover:bg-accent-soft"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Today
      </Link>
      <h1 className="text-2xl font-bold">Settings</h1>

      <section className="card p-5 flex flex-col gap-4" aria-labelledby="account">
        <h2 id="account" className="label text-sub">
          Account
        </h2>
        <div>
          <div className="text-sm text-sub">Email</div>
          <div className="text-[15px] font-semibold break-all">{user.email}</div>
        </div>
        <FirstNameRow current={user.firstName} />
        <AuthenticatorRow factorId={factor?.id ?? null} />
        <SignOutButton />
      </section>

      <section className="card p-5 flex flex-col gap-4" aria-labelledby="habits">
        <h2 id="habits" className="label text-sub">
          Habits
        </h2>
        <HabitSettings data={habits} />
      </section>

      <section className="card p-5 flex flex-col gap-4" aria-labelledby="areas">
        <h2 id="areas" className="label text-sub">
          Life areas
        </h2>
        <LifeAreas current={areas.list} ready={areas.ready} />
      </section>

      <section className="card p-5 flex flex-col gap-4" aria-labelledby="calendars">
        <div className="flex flex-col gap-1">
          <h2 id="calendars" className="label text-sub">
            Calendars
          </h2>
          <span className="text-xs text-sub">Read-only. Refreshed when you open Ember, or pull down on Today.</span>
        </div>
        {google !== undefined && <GoogleRow info={google} result={typeof googleResult === "string" ? googleResult : undefined} />}
        {feeds ? <CalendarSettings feeds={feeds} /> : <p className="text-sm text-sub">Calendars didn&apos;t load. Reload the page to try again.</p>}
      </section>

      <section className="card p-5 flex flex-col gap-4" aria-labelledby="appearance">
        <div className="flex items-center justify-between">
          <h2 id="appearance" className="label text-sub">
            Appearance
          </h2>
          <span className="text-xs text-sub">Remembered on this device</span>
        </div>
        <ThemePicker current={theme} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Menu side</span>
          <span className="text-xs text-sub">Where the edge menu sits, on the phone and on a computer.</span>
          <SidePicker current={side} />
        </div>
      </section>

      <ClaudeSpend mine={claudeMine} />

      {user.isAdmin && (
        <section className="card p-5 flex flex-col gap-4" aria-labelledby="invites">
          <div className="flex items-center justify-between">
            <h2 id="invites" className="label text-sub">
              Invites
            </h2>
            <span className="text-xs text-sub">Links work once and expire after 7 days</span>
          </div>
          <InviteForm />
          {invites.length > 0 && (
            <ul className="flex flex-col divide-y divide-line">
              {invites.map((inv) => {
                const status = inviteStatus(inv);
                return (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold break-all">{inv.email}</div>
                      <div className="text-xs text-sub">
                        {status === "revoked" && inv.accepted_at ? "Account removed" : STATUS_TEXT[status]} · sent {shortDate(inv.created_at)}
                        {status === "pending" && ` · expires ${shortDate(inv.expires_at)}`}
                      </div>
                    </div>
                    {status === "accepted" && inv.accepted_user_id !== user.id && <RemoveAccount inviteId={inv.id} email={inv.email} />}
                    {status !== "accepted" && (
                      <div className="flex gap-2">
                        <form action={resendInvite}>
                          <input type="hidden" name="email" value={inv.email} />
                          <button type="submit" className="btn-quiet text-sm">
                            Resend
                          </button>
                        </form>
                        {status === "pending" && (
                          <form action={cancelInvite}>
                            <input type="hidden" name="id" value={inv.id} />
                            <button type="submit" className="btn-quiet text-sm">
                              Cancel
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="card p-5 flex flex-col gap-2" aria-labelledby="about">
        <h2 id="about" className="label text-sub">
          About
        </h2>
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-sub">Version</span>
          <span className="num text-[15px] font-semibold">{appVersion}</span>
        </div>
        <p className="text-xs text-sub">Ember, by idle=false;</p>
      </section>
    </main>
  );
}

/** The person's calendar feeds (null if they couldn't load, e.g. before migration 0006). */
async function loadFeeds(supabase: Awaited<ReturnType<typeof createClient>>): Promise<FeedInfo[] | null> {
  const cols = "id, name, url, color, shows_on, kids_days, paused, fail_count, last_error, last_fetched_at";
  const first = await supabase.from("calendar_feeds").select(`${cols}, kids_match`).is("removed_at", null).order("created_at");
  // Migration 0008 not applied yet: ask again without kids_match, so everything else still works.
  const { data, error } = first.error?.code === "42703" ? await supabase.from("calendar_feeds").select(cols).is("removed_at", null).order("created_at") : first;
  if (error) return null;
  return (data ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    linkHint: linkHint(f.url),
    color: f.color as FeedColor,
    showsOn: f.shows_on,
    kidsDays: f.kids_days,
    kidsMatch: (f as { kids_match?: string | null }).kids_match ?? null,
    paused: f.paused,
    failCount: f.fail_count,
    lastError: f.last_error,
    lastFetchedAt: f.last_fetched_at,
  }));
}

async function loadHabitSettings(supabase: Awaited<ReturnType<typeof createClient>>): Promise<HabitSettingsData> {
  const day = dayKey();
  const base = "id, card, kind, name, time_of_day, sort, active_from, retired_on";
  const full = await supabase.from("habits").select(`${base}, direction, unit, area, days`).order("sort");
  // Before database update 0009 the new columns don't exist; everything else still shows.
  const ready = !full.error;
  const habitsQuery = ready ? full : await supabase.from("habits").select(base).order("sort");
  const [{ data: targets }, { data: setting }, goalsSetting] = await Promise.all([
    supabase.from("habit_targets").select("habit_id, target, effective_from").order("effective_from", { ascending: false }),
    supabase.from("settings").select("value").eq("key", "streaks").lte("effective_from", day).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("settings").select("value").eq("key", "habit_goals_on_today").lte("effective_from", day).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
  ]);
  type Row = { id: string; card: string; kind: "count" | "yesno"; name: string; time_of_day: TimeOfDay | null; sort: number; active_from: string; retired_on: string | null; direction?: "at_least" | "at_most"; unit?: string | null; area?: string | null; days?: number };
  const habits = (habitsQuery.data ?? []) as Row[];
  const active = habits.filter((h) => activeOn(h, day));
  const water = active.find((h) => h.card === "water");
  const grat = active.find((h) => h.card === "gratitude");
  const inForce = (id: string) => (targets ?? []).filter((t) => t.habit_id === id && t.effective_from <= day);
  return {
    water: water
      ? {
          habitId: water.id,
          name: water.name,
          history: inForce(water.id).map((t) => ({ target: Number(t.target), from: t.effective_from })),
        }
      : null,
    supplements: active.filter((h) => h.card === "supplements").map((h) => ({ habitId: h.id, name: h.name, timeOfDay: h.time_of_day })),
    gratitudeTarget: grat ? Number(inForce(grat.id)[0]?.target ?? 3) : null,
    streaks: Array.isArray(setting?.value) ? (setting.value as StreakKey[]).filter((k) => STREAK_KEYS.includes(k)) : [],
    ready,
    own: active
      .filter((h) => h.card === "custom")
      .map((h) => ({
        habitId: h.id,
        name: h.name,
        kind: h.kind,
        direction: h.direction ?? "at_least",
        target: h.kind === "count" ? Number(inForce(h.id)[0]?.target ?? 1) : 1,
        unit: h.unit ?? "",
        area: (h.area ?? null) as HabitSettingsData["own"][number]["area"],
        days: h.days ?? 127,
        timeOfDay: h.time_of_day ?? "any",
      })),
    mealsLimit: (() => {
      const m = active.find((h) => h.card === "meals");
      const t = m ? inForce(m.id)[0] : undefined;
      return t ? Number(t.target) : null;
    })(),
    mealPrepDays: active.find((h) => h.card === "mealprep")?.days ?? 0,
    workoutTarget: (() => {
      const w = active.find((h) => h.card === "workout");
      const t = w ? inForce(w.id)[0] : undefined;
      return t ? Number(t.target) : null;
    })(),
    goalsOnToday: goalsSetting.error ? true : goalsSetting.data?.value !== false,
  };
}
