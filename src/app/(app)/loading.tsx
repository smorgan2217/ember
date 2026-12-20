/** Shown the moment Today is opened, while its data loads: the card outline, no content. */
export default function TodayLoading() {
  const card = "card animate-pulse opacity-60";
  return (
    <main aria-busy="true" aria-label="Loading Today">
      <div className="hidden min-[1100px]:grid grid-cols-4 gap-3 h-[calc(100dvh-40px)]">
        <div className="col-span-2 grid grid-rows-[0.8fr_2fr] gap-3">
          <div className={card} />
          <div className="grid grid-cols-2 gap-3">
            <div className={card} />
            <div className={card} />
          </div>
        </div>
        <div className="grid grid-rows-3 gap-3">
          <div className={card} />
          <div className={card} />
          <div className={card} />
        </div>
        <div className="grid grid-rows-3 gap-3">
          <div className={card} />
          <div className={card} />
          <div className={card} />
        </div>
      </div>
      <div className="min-[1100px]:hidden flex flex-col gap-3">
        <div className={`${card} h-32`} />
        <div className={`${card} h-24`} />
        <div className={`${card} h-40`} />
        <div className={`${card} h-28`} />
      </div>
    </main>
  );
}
