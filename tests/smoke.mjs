// Smoke test: open every tab and every Challenge/Daily mode at desktop and phone size,
// and fail on any page error. Run with a local server on PORT (default 8765):
//   python3 -m http.server 8765 &  node tests/smoke.mjs
import { chromium, devices } from "playwright";

const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const TABS = ["custom", "challenge", "daily", "maps", "report", "heroes", "pools"];
const CHALLENGE = ["endless", "timed", "bans", "timedban", "infinite", "mapvote"];
const DAILY = ["picks", "bans", "timed", "timedban"];
const setSel = (p, id, v) => p.evaluate(([id, v]) => { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event("change")); }, [id, v]);

const failures = [];
const browser = await chromium.launch();
for (const [label, opts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["phone", { ...devices["iPhone 13"] }]]) {
  const ctx = await browser.newContext(opts);
  // Skin and map images come from other sites; the test shouldn't depend on them.
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("owpa.toured", "true"); localStorage.setItem("owpa.muted", "true");
    localStorage.setItem("owpa.pools", JSON.stringify({ Main: ["tracer", "genji", "sojourn", "cassidy", "ana", "kiriko", "dva", "winston"] })); });
  await page.reload();
  await page.waitForSelector("nav button.active");
  const step = async (name, fn) => {
    const before = errors.length;
    try { await fn(); } catch (e) { errors.push(`${name}: ${e.message.split("\n")[0]}`); }
    if (errors.length > before) failures.push(`[${label}] ${name}: ${errors.slice(before).join(" | ")}`);
  };
  for (const t of TABS) await step(`tab ${t}`, async () => { await page.click(`nav [data-tab="${t}"]`); await page.waitForTimeout(500); });
  await page.click('nav [data-tab="challenge"]');
  for (const m of CHALLENGE) await step(`challenge ${m}`, async () => {
    await setSel(page, "g-mode", m); await page.waitForTimeout(500);
    const first = page.locator("#g-round .choice, #g-round .vote-card").first();
    await first.click(); await page.waitForTimeout(400);
    if (m === "mapvote") { await page.locator("#g-round .vote-card").first().click(); await page.waitForTimeout(400); }
    if (!(await page.locator("#g-round .verdict").count())) throw new Error("no verdict after picking");
  });
  await page.click('nav [data-tab="daily"]');
  for (const m of DAILY) await step(`daily ${m}`, async () => {
    await setSel(page, "d-mode", m); await page.waitForTimeout(500);
    await page.locator("#d-round .choice").first().click(); await page.waitForTimeout(400);
    if (!(await page.locator("#d-round .verdict").count())) throw new Error("no verdict after picking");
  });
  await step("hero page", async () => { await page.click('nav [data-tab="heroes"]'); await page.locator(".browse-hero").first().click(); await page.waitForTimeout(500); await page.keyboard.press("Escape"); });
  console.log(`${label}: ${errors.length ? errors.length + " problem(s)" : "ok"}`);
  await ctx.close();
}
await browser.close();
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log("Smoke test passed.");
