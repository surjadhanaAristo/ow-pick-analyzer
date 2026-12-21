// Performance budget: fails when the site gets heavier or slower than the limits below, so the speed work
// in #11 and #12 doesn't quietly wear off. Run with a local server on PORT (default 8765): node tests/perf.mjs
// Limits are set well above today's numbers (see the comment beside each), so normal growth and CI noise pass.
import { chromium } from "playwright";

const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const BUDGET = {
  firstLoadKB: 4000,      // everything downloaded to show the Custom tab, uncompressed (Dec 2026: about 3,000 KB, a third of it map art)
  ownCodeKB: 600,         // our own JS and CSS, uncompressed (Dec 2026: about 450 KB)
  domNodes: 5000,         // elements after the first load and after 10 Challenge rounds (Dec 2026: about 2,200)
  scriptMsPerRound: 220,  // main-thread script time per Challenge round, CPU slowed 4x (Dec 2026: about 100 ms)
};
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Performance.enable");
let bytes = 0, own = 0;
const urls = new Map();
cdp.on("Network.responseReceived", (e) => urls.set(e.requestId, e.response.url));
cdp.on("Network.loadingFinished", (e) => {
  bytes += e.encodedDataLength;
  const u = urls.get(e.requestId) || "";
  if (u.startsWith(BASE) && /\.(js|css)(\?|$)/.test(u)) own += e.encodedDataLength;
});
await page.addInitScript(() => { localStorage.setItem("owpa.toured", "true"); localStorage.setItem("owpa.noWarnRun", "true"); });
await page.goto(BASE, { waitUntil: "networkidle" });
const nodes1 = await page.evaluate(() => document.getElementsByTagName("*").length);

await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.click('nav [data-tab="challenge"]');
await page.waitForSelector("#g-round .choices .choice");
const metric = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
const before = await metric();
const ROUNDS = 10;
for (let i = 0; i < ROUNDS; i++) {
  await page.locator("#g-round .choices .choice").first().click();
  await page.waitForSelector("#g-round .verdict");
  await page.locator("#g-round .next-btn").click();
  await page.waitForSelector("#g-round .choices .choice:not(:disabled)");
}
const after = await metric();
const scriptMs = ((after.ScriptDuration - before.ScriptDuration) * 1000) / ROUNDS;
const nodes2 = await page.evaluate(() => document.getElementsByTagName("*").length);
await browser.close();

const results = [
  ["First load download", Math.round(bytes / 1024), BUDGET.firstLoadKB, "KB"],
  ["Own JS and CSS", Math.round(own / 1024), BUDGET.ownCodeKB, "KB"],
  ["Elements after load", nodes1, BUDGET.domNodes, ""],
  ["Elements after 10 rounds", nodes2, BUDGET.domNodes, ""],
  ["Script time per round (4x slower CPU)", Math.round(scriptMs), BUDGET.scriptMsPerRound, "ms"],
];
let failed = false;
for (const [name, v, max, unit] of results) {
  const ok = v <= max;
  failed ||= !ok;
  console.log(`${ok ? "ok  " : "OVER"} ${name}: ${v}${unit} (limit ${max}${unit})`);
}
if (failed) { console.error("Performance budget exceeded."); process.exit(1); }
console.log("Performance budget passed.");
