const money = (c: number) => `$${(c / 100).toFixed(2)}`;

/** Settings: Claude's spend this month against the person's cap. */
export function ClaudeSpend({ mine }: { mine: { cents: number; capCents: number } | null }) {
  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="claude-spend">
      <h2 id="claude-spend" className="label text-sub">
        Claude
      </h2>
      {mine ? (
        <p className="text-sm">
          This month: <b>{money(mine.cents)}</b> of your {money(mine.capCents)} cap. When it&apos;s reached, Claude pauses until the 1st.
        </p>
      ) : (
        <p className="text-sm text-sub">Claude needs Ember&apos;s database update 0014.</p>
      )}
    </section>
  );
}
