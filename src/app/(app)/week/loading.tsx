/** Shown the moment Week is opened, while it loads. */
export default function WeekLoading() {
  return (
    <main aria-busy="true" aria-label="Loading Week" className="flex flex-col gap-3 min-[1100px]:h-[calc(100dvh-40px)]">
      <h1 className="num text-[26px] sm:text-[30px] font-bold leading-none">Week</h1>
      <div className="card animate-pulse opacity-60 flex-1 min-h-[60vh]" />
    </main>
  );
}
