// Layout check for Today, in a real browser (Chrome or Chromium).
// Start the app first with the preview pages on:
//   EMBER_PREVIEW=1 npm run build && EMBER_PREVIEW=1 npm start -- -p 3123
// then: CHROME_PATH=/path/to/chrome npm run test:layout   (BASE_URL defaults to http://localhost:3123)
// Checks: desktop Today fills the window with no scrolling at the sizes we use, no sideways
// overflow anywhere, the phone layout scrolls down only, and the edge menu opens (desktop, and
// the phone on both sides).
import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3123";
const chrome = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const sizes = [
  { w: 1440, h: 780, fill: true, note: "MacBook with the dock showing" },
  { w: 1440, h: 900, fill: true },
  { w: 1280, h: 720, fill: true },
  { w: 1920, h: 1080, fill: true },
  { w: 1024, h: 768, fill: false, note: "tablet: two columns, may scroll" },
  { w: 390, h: 844, fill: false, note: "iPhone" },
];

const browser = await puppeteer.launch({ executablePath: chrome, args: ["--no-sandbox"] });
let failed = 0;
const fail = (msg) => {
  failed++;
  console.log(`  FAIL ${msg}`);
};
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const theme of ["classic", "dark", "light"]) {
    for (const s of sizes) {
      await page.setViewport({ width: s.w, height: s.h });
      await page.goto(`${base}/preview/today?theme=${theme}`, { waitUntil: "networkidle0" });
      const [sh, sw, bottom] = await page.evaluate(() => [
        document.documentElement.scrollHeight,
        document.documentElement.scrollWidth,
        Math.max(...[...document.querySelectorAll("main section")].map((e) => e.getBoundingClientRect().bottom)),
      ]);
      const label = `${theme} ${s.w}x${s.h}`;
      const before = failed;
      if (sw > s.w) fail(`${label}: page is ${sw}px wide (sideways scrolling)`);
      if (s.fill && sh > s.h) fail(`${label}: page is ${sh}px tall (should fit the window)`);
      if (s.fill && bottom < s.h - 40) fail(`${label}: cards end at ${Math.round(bottom)}px, leaving a gap at the bottom`);
      if (failed === before) console.log(`  ok ${label}: ${sh}px tall${s.note ? ` (${s.note})` : ""}`);
    }
  }
  // The edge menu opens on hover and its Water panel opens on click.
  await page.setViewport({ width: 1440, height: 780 });
  await page.goto(`${base}/preview/today`, { waitUntil: "networkidle0" });
  await page.mouse.move(1437, 390);
  await new Promise((r) => setTimeout(r, 900));
  const water = await page.$('button[aria-label^="Water,"]');
  if (!water) fail("edge menu: Water ring not found after hovering the tab");
  else {
    await water.click();
    await new Promise((r) => setTimeout(r, 900));
    if (!(await page.$('[role="dialog"][aria-label="Water"]'))) fail("edge menu: Water panel did not open");
    else console.log("  ok edge menu opens, Water panel opens");
  }

  // Phone, both sides: a tap opens the bar; every panel reaches past both ends of the bar
  // (so each joins it the same way) and stays on screen; tapping outside closes it without
  // also tapping what's underneath.
  const phone = await browser.newPage();
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  for (const side of ["right", "left"]) {
    await phone.goto(`${base}/preview/today?side=${side}`, { waitUntil: "networkidle0" });
    const before = failed;
    await phone.tap('button[aria-label="Open menu"]');
    await new Promise((r) => setTimeout(r, 900));
    const bar = await phone.$eval("nav[aria-label='Main'][aria-hidden='false']", (n) => {
      const r = n.parentElement.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    }).catch(() => null);
    if (!bar) fail(`phone ${side}: the bar did not open`);
    else if (side === "right" ? bar.right < 389 : bar.left > 1) fail(`phone ${side}: the bar is not on the ${side} edge`);
    for (const label of ["Water", "Claude", "Settings", "Today's habits", "Move"]) {
      const btn = label === "Claude" || label === "Settings" ? `nav button[aria-label="${label}"]` : `nav button[aria-label^="${label === "Today's habits" ? "Habits" : label},"]`;
      await phone.tap(btn);
      await new Promise((r) => setTimeout(r, 900));
      const box = await phone.$eval(`[role="dialog"][aria-label="${label}"]`, (d) => {
        const r = d.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      }).catch(() => null);
      if (!box) fail(`phone ${side}: ${label} panel did not open`);
      else if (bar && (box.top > bar.top - 47 || box.bottom < bar.bottom + 47)) fail(`phone ${side}: ${label} panel doesn't reach 48 past both ends of the bar (the join would come to a point)`);
      else if (box.left < 0 || box.right > 390 || box.top < 0 || box.bottom > 844) fail(`phone ${side}: ${label} panel runs off the screen`);
    }
    const count = () => phone.$eval("body", (b) => b.innerText.match(/(\d+)\s*\/\s*\d+ glasses/)?.[1]);
    const w0 = await count();
    await phone.touchscreen.tap(333, 758);
    await new Promise((r) => setTimeout(r, 900));
    const still = await phone.$eval('button[aria-label="Open menu"]', (b) => b.getAttribute("aria-expanded"));
    if (still !== "false") fail(`phone ${side}: tapping outside didn't close the menu`);
    if ((await count()) !== w0) fail(`phone ${side}: tapping outside also tapped the card underneath`);
    if (failed === before) console.log(`  ok phone edge menu on the ${side}: opens on a tap, all five panels join the bar, closes cleanly`);
  }
  // Week: both layouts fit the window on desktop, nothing scrolls sideways on the phone,
  // and dragging one of your own events moves it to another day and time.
  for (const layout of ["grid", "lanes"]) {
    for (const s of [sizes[0], sizes[3], sizes[5]]) {
      await page.setViewport({ width: s.w, height: s.h });
      await page.goto(`${base}/preview/week?layout=${layout}`, { waitUntil: "networkidle0" });
      const [sh, sw] = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth]);
      const label = `week ${layout} ${s.w}x${s.h}`;
      const before = failed;
      if (sw > s.w) fail(`${label}: page is ${sw}px wide (sideways scrolling)`);
      if (s.fill && sh > s.h) fail(`${label}: page is ${sh}px tall (should fit the window)`);
      if (failed === before) console.log(`  ok ${label}: ${sh}px tall`);
    }
  }
  const week = await browser.newPage(); // a fresh page, so no earlier hover or menu is in the way
  week.on("pageerror", (e) => errors.push(e.message));
  await week.setViewport({ width: 1440, height: 780 });
  await week.goto(`${base}/preview/week`, { waitUntil: "networkidle0" });
  const gym = await week.$('[aria-label^="Gym,"]');
  if (!gym) fail("week: Gym event not found");
  else {
    const box = await gym.boundingBox();
    const x = box.x + 20;
    const y = box.y + 8;
    const col = await week.evaluate(() => {
      const cols = [...document.querySelectorAll('[aria-label="Week, time grid"] .border-l.absolute')].map((c) => c.getBoundingClientRect().x);
      return cols[1] - cols[0];
    });
    await week.mouse.move(x, y);
    await week.mouse.down();
    for (let i = 1; i <= 10; i++) await week.mouse.move(x + (col * i) / 10, y + (60 * i) / 10);
    await week.mouse.up();
    await new Promise((r) => setTimeout(r, 400));
    const after = await (await week.$('[aria-label^="Gym,"]'))?.boundingBox();
    if (!after || Math.abs(after.x - box.x - col) > 12 || after.y <= box.y + 20) fail(`week: dragging Gym did not move it (from ${Math.round(box.x)},${Math.round(box.y)} to ${after && `${Math.round(after.x)},${Math.round(after.y)}`})`);
    else console.log("  ok week: dragging an event moves it a day and an hour later");
  }
  if (errors.length) fail(`page errors: ${errors.join(" | ")}`);
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} layout check(s) failed` : "\nAll layout checks passed");
process.exit(failed ? 1 : 0);
