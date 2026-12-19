// Layout check for Today, in a real browser (Chrome or Chromium).
// Start the app first with the preview pages on:
//   EMBER_PREVIEW=1 npm run build && EMBER_PREVIEW=1 npm start -- -p 3123
// then: CHROME_PATH=/path/to/chrome npm run test:layout   (BASE_URL defaults to http://localhost:3123)
// Checks: desktop Today fills the window with no scrolling at the sizes we use, no sideways
// overflow anywhere, the phone layout scrolls down only, and the edge menu opens.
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
  if (errors.length) fail(`page errors: ${errors.join(" | ")}`);
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} layout check(s) failed` : "\nAll layout checks passed");
process.exit(failed ? 1 : 0);
