import Link from "next/link";

/** Shown the moment Settings is opened, while it loads. The way back works straight away. */
export default function SettingsLoading() {
  const card = "card animate-pulse opacity-60";
  return (
    <main aria-busy="true" aria-label="Loading Settings" className="mx-auto w-full max-w-2xl flex flex-col gap-4">
      <Link href="/" className="self-start -ml-2 -mb-2 flex items-center gap-0.5 min-h-11 px-2 rounded-xl text-accent font-semibold text-[17px]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Today
      </Link>
      <h1 className="text-2xl font-bold">Settings</h1>
      <div className={`${card} h-48`} />
      <div className={`${card} h-72`} />
      <div className={`${card} h-40`} />
    </main>
  );
}
