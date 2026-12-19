import { dayKey, dayLabel, daysBetween } from "@/lib/day";
import { requireUser } from "@/lib/auth";

export default async function TodayPage() {
  const user = await requireUser();
  const now = new Date();
  const label = dayLabel(now);
  const today = dayKey(now);
  const toNewYear = daysBetween(today, `${Number(today.slice(0, 4)) + 1}-01-01`);
  const greeting = user.firstName ? `Hi, ${user.firstName}.` : "Hi.";

  return (
    <main className="flex flex-col gap-4">
      <section
        className="card relative overflow-hidden p-6 sm:p-7"
        style={{
          background: "linear-gradient(120deg, rgba(30,18,14,0.9), rgba(60,20,12,0.85))",
          borderColor: "var(--accent-line)",
        }}
      >
        <div className="label text-accent">
          {label.weekday} · {toNewYear} days to {Number(today.slice(0, 4)) + 1}
        </div>
        <h1 className="num text-[56px] sm:text-[76px] leading-none tracking-tight mt-1">
          {label.month} <span className="text-accent">{label.day}</span>
        </h1>
        <p className="mt-3 text-sm text-sub">{greeting} Your daily cards arrive in the next sprint.</p>
      </section>

      <section className="card p-5 flex flex-col gap-2" aria-labelledby="coming">
        <div className="flex items-center gap-2">
          <span className="label text-sub" id="coming">
            Coming next
          </span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border border-line text-sub">
            Sample
          </span>
        </div>
        <p className="text-sm leading-relaxed text-sub">
          Top three, water, supplements, the workout experiment, fuel, check-in, gratitude, connection and the
          Claude column, laid out like the approved design.
        </p>
      </section>
    </main>
  );
}
