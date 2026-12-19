// Outbox check: taps made while saving is impossible must show the right count, keep it,
// wait on the device, and still be right after a reload. Start the app as for the layout check
// (EMBER_PREVIEW=1, port 3123), then: CHROME_PATH=/path/to/chrome npm run test:outbox
import puppeteer from 'puppeteer-core';
const base = process.env.BASE_URL ?? 'http://localhost:3123';
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? 'ok' : 'FAIL'} ${msg}`); if (!ok) failed++; };
const b = await puppeteer.launch({executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
await p.setViewport({width:1440,height:780});
await p.setRequestInterception(true);
p.on('request', r => r.headers()['next-action'] ? r.abort('internetdisconnected') : r.continue());
await p.goto(`${base}/preview/today?offline=1`,{waitUntil:'networkidle0'});
await p.evaluate(()=>localStorage.clear());
await p.reload({waitUntil:'networkidle0'});
const count = () => p.evaluate(()=>document.querySelector('section[aria-label=Water] .num')?.textContent);
const tap = (l) => p.evaluate(l=>[...document.querySelectorAll(`button[aria-label="${l}"]`)].find(e=>e.offsetParent).click(), l);
const start = Number(await count());
for (let i=0;i<3;i++){ await tap('Add a glass'); await new Promise(r=>setTimeout(r,250)); }
const seen=[]; for (let i=0;i<12;i++){ seen.push(await count()); await new Promise(r=>setTimeout(r,250)); }
check(seen.every((v) => Number(v) === start + 3), `three taps show ${start + 3} and stay there (saw ${[...new Set(seen)].join(', ')})`);
await tap('Remove a glass'); await new Promise(r=>setTimeout(r,1500));
check(Number(await count()) === start + 2, 'undo takes one back');
check((await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('ember-outbox:')).map(([, v]) => JSON.parse(v).length)[0])) === 4, 'all four taps wait on the device');
check(/4 taps saved on this device/.test((await p.evaluate(() => document.querySelector('[role=status]')?.textContent)) ?? ''), 'a note says the taps are waiting');
await p.reload({waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,1500));
const seen2=[]; for (let i=0;i<8;i++){ seen2.push(await count()); await new Promise(r=>setTimeout(r,250)); }
check(seen2.every((v) => Number(v) === start + 2), `after a reload the waiting taps still show (saw ${[...new Set(seen2)].join(', ')})`);
await b.close();
console.log(failed ? `\n${failed} outbox check(s) failed` : '\nAll outbox checks passed');
process.exit(failed ? 1 : 0);
