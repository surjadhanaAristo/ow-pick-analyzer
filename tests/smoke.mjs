// Smoke test: open every tab and every Challenge/Daily mode at desktop and phone size,
// and fail on any page error. Run with a local server on PORT (default 8765):
//   python3 -m http.server 8765 &  node tests/smoke.mjs
import { chromium, devices } from "playwright";

const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const TABS = ["custom", "challenge", "daily", "maps", "report", "heroes", "review", "pools"];
const CHALLENGE = ["endless", "timed", "bans", "timedban", "infinite", "swap", "drill", "quiz", "match", "practice", "mapvote", "perkpick"];
const DAILY = ["picks", "bans", "timed", "timedban", "weekly"];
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
    // Switching modes mid-run asks first; the test switches on purpose, so skip that prompt.
    localStorage.setItem("owpa.noWarnRun", "true"); localStorage.setItem("owpa.noWarnDaily", "true");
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
    if (m === "practice" && (await page.locator("#g-round .empty-report").count())) return; // no misses saved yet is fine
    if (m === "perkpick") { await page.locator("#g-round .perk-choice").nth(0).click(); await page.locator("#g-round .perk-choice").nth(2).click(); await page.waitForTimeout(400); }
    else { await page.locator("#g-round .choice, #g-round .vote-card").first().click(); await page.waitForTimeout(400); }
    if (m === "mapvote") { await page.locator("#g-round .vote-card").first().click(); await page.waitForTimeout(400); }
    if (m === "drill") { await page.locator("#g-round .choice").first().click(); await page.waitForTimeout(400); } // first click chose the hero you main
    if (!(await page.locator("#g-round .verdict").count())) throw new Error("no verdict after picking");
  });
  await page.click('nav [data-tab="daily"]');
  for (const m of DAILY) await step(`daily ${m}`, async () => {
    await setSel(page, "d-mode", m); await page.waitForTimeout(500);
    await page.locator("#d-round .choice").first().click(); await page.waitForTimeout(400);
    if (!(await page.locator("#d-round .verdict").count())) throw new Error("no verdict after picking");
  });
  await step("duo picks", async () => {
    await page.click('nav [data-tab="custom"]'); await page.locator("#c-duo .duo-tabs button", { hasText: "Support" }).click(); await page.waitForTimeout(300);
    if (!(await page.locator("#c-duo .duo-row").count())) throw new Error("no duo pairs");
  });
  await step("settings", async () => {
    await page.click("#settings"); await page.locator(".settings-sheet button", { hasText: "Light" }).click();
    if (!(await page.evaluate(() => document.documentElement.classList.contains("theme-light")))) throw new Error("light theme didn't apply");
    await page.locator(".settings-sheet button", { hasText: "Dark" }).click(); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  });
  await step("rating and achievements", async () => {
    await page.click('nav [data-tab="challenge"]'); await page.click("#g-rating-box"); await page.waitForTimeout(300);
    if (!(await page.locator(".rating-sheet").count())) throw new Error("rating sheet didn't open");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  });
  await step("hero page", async () => { await page.click('nav [data-tab="heroes"]'); await page.locator(".browse-hero").first().click(); await page.waitForTimeout(500); await page.keyboard.press("Escape"); });
  await step("post-match review by hand", async () => {
    await page.click('nav [data-tab="review"]'); await page.click("#rv-manual");
    await page.evaluate(() => { const s = document.getElementById("rv-map"); s.value = s.options[1].value; s.dispatchEvent(new Event("change")); });
    for (const i of [1, 5, 6, 7]) { await page.locator(".rv-hero").nth(i).click(); await page.locator(".picker-grid button").first().click(); await page.waitForTimeout(200); }
    await page.click(".rv-go .primary"); await page.waitForTimeout(400);
    if (!(await page.locator(".rv-verdict").count())) throw new Error("no rating after filling the teams");
  });
  console.log(`${label}: ${errors.length ? errors.length + " problem(s)" : "ok"}`);
  await ctx.close();
}
await browser.close();
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log("Smoke test passed.");
