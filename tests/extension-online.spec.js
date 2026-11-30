// Browser extension, ONLINE mode (the default build): a light companion to the website. It does not touch the new tab, stores
// nothing, and opens the website's Add bookmark form. Tests run against this repo's own site (the test server) instead of
// https://on369.top. Not covered: Firefox (only that it builds), the native right-click menu click, the real popup window.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect, chromium } = require("@playwright/test");

test.describe.configure({ mode: "serial" });

const ROOT = path.resolve(__dirname, "..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "on369-online-"));
const READY = () => typeof state !== "undefined" && state.icons && !!document.querySelector("#gridLayer .icon, #gridLayer .widget, #webtop .board-widget, #lockScreen");
const built = {};
function build(site, browser = "chrome", granted = false) {
  const key = site + browser + granted;
  if (!built[key]) {
    const out = fs.mkdtempSync(path.join(TMP, "out-"));
    execFileSync(process.execPath, [path.join(ROOT, "extension", "build.js"), browser], { env: { ...process.env, ON369_EXT_OUT: out, ON369_SITE: site, ...(granted ? { ON369_EXT_TEST_GRANT_HOSTS: "1" } : {}) } });   // granted = test-only build with the optional "tabs" permission pre-granted
    built[key] = out;
  }
  return built[key];
}
test.afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

async function launch(site, granted = false) {
  const dir = build(site, "chrome", granted) + "/chrome", profile = fs.mkdtempSync(path.join(TMP, "profile-"));
  const ctx = await chromium.launchPersistentContext(profile, {
    headless: false,
    ...(process.env.ON369_CHROMIUM ? { executablePath: process.env.ON369_CHROMIUM } : {}),
    args: ["--headless=new", "--no-sandbox", `--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  const errors = [];
  ctx.on("page", (p) => p.on("pageerror", (e) => errors.push("pageerror: " + e.message)));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
  const id = new URL(sw.url()).host;
  const siteReady = async (page) => { await page.waitForLoadState(); await expect.poll(() => page.evaluate(READY)).toBe(true); await page.waitForTimeout(500); };
  return { ctx, sw, id, siteReady, close: async () => { await ctx.close(); expect(errors, "JavaScript errors").toEqual([]); } };
}

test("the package is tiny: no new-tab override, no bundled app, only activeTab and contextMenus", async ({ baseURL }) => {
  const dir = build(baseURL) + "/chrome", m = JSON.parse(fs.readFileSync(dir + "/manifest.json", "utf8"));
  expect(m.chrome_url_overrides).toBeUndefined();
  expect(m.permissions.sort()).toEqual(["activeTab", "contextMenus", "storage"]);
  expect(m.optional_permissions).toEqual(["tabs"]);                       // asked only when you press "Save open tabs as a group"
  expect(m.content_scripts).toHaveLength(1);                              // the one permission you chose: on369's own pages only
  expect(m.content_scripts[0].matches).toEqual([new URL(baseURL).protocol + "//" + new URL(baseURL).hostname + "/*"]);
  expect(m.host_permissions).toBeUndefined();
  expect(m.optional_host_permissions).toBeUndefined();
  expect(fs.existsSync(dir + "/index.html")).toBe(false);
  expect(fs.existsSync(dir + "/js")).toBe(false);
  expect(fs.readFileSync(dir + "/shared.js", "utf8")).toContain(`const EXT_SITE = "${baseURL}"`);
});

test("the default site is https://on369.top", async () => {
  const out = fs.mkdtempSync(path.join(TMP, "default-"));
  execFileSync(process.execPath, [path.join(ROOT, "extension", "build.js"), "chrome"], { env: { ...process.env, ON369_EXT_OUT: out, ON369_SITE: "" } });
  expect(fs.readFileSync(out + "/chrome/shared.js", "utf8")).toContain('const EXT_SITE = "https://on369.top"');
});

test("the Firefox package has its own manifest shape (built, not loaded)", async ({ baseURL }) => {
  const m = JSON.parse(fs.readFileSync(build(baseURL, "firefox") + "/firefox/manifest.json", "utf8"));
  expect(m.background).toEqual({ scripts: ["shared.js", "background.js"] });
  expect(m.browser_specific_settings.gecko.id).toBeTruthy();
  expect(m.permissions.sort()).toEqual(["activeTab", "contextMenus", "storage"]);
  expect(m.optional_permissions).toEqual(["tabs"]);
  expect(m.content_scripts[0].js).toEqual(["content.js"]);
  expect(m.chrome_url_overrides).toBeUndefined();
});

test("a new tab is the browser's own, not on369", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const tab = await x.ctx.newPage();
  await tab.goto("chrome://newtab");
  expect(tab.url()).not.toContain("chrome-extension://");
  expect(tab.url()).not.toContain(new URL(baseURL).host);
  await x.close();
});

test("the popup's Open on369 button opens the website, and Add is off on pages that can't be added", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const pop = await x.ctx.newPage();
  await pop.goto(`chrome-extension://${x.id}/popup/popup.html`);   // opened as a tab, so it sees itself: not a web page
  await expect(pop.locator("#add")).toBeDisabled();
  await expect(pop.locator("#msg")).toContainText("normal web page");
  const [site] = await Promise.all([x.ctx.waitForEvent("page"), pop.click("#open")]);
  await site.waitForLoadState();
  expect(site.url()).toBe(baseURL + "/");
  await x.close();
});

test("Add this page opens on369's Add bookmark form filled in, and Save puts it on the home screen", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const pop = await x.ctx.newPage();
  await pop.goto(`chrome-extension://${x.id}/popup/popup.html`);
  // (a popup opened as a tab sees itself as the current page, so give it the page to add)
  const [add] = await Promise.all([x.ctx.waitForEvent("page"), pop.evaluate(() => popupAddTab({ url: "https://example.com/some page?x=1&y=2", title: "Example & Co: Home", index: 0 }))]);
  await x.siteReady(add);
  await expect(add.locator("#itemLabel")).toHaveValue("Example & Co: Home");
  await expect(add.locator("#itemUrl")).toHaveValue("https://example.com/some%20page?x=1&y=2");
  expect(add.url()).toBe(baseURL + "/");                            // the parameters are cleared, so a reload can't add it twice
  await add.getByRole("button", { name: "Save" }).first().click();
  await expect(add.locator("#gridLayer > .icon .icon-label", { hasText: "Example & Co: Home" })).toBeVisible();
  await x.close();
});

test("the right-click menu's path opens the form for a link, and refuses addresses that aren't web pages", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const [form] = await Promise.all([x.ctx.waitForEvent("page"), x.sw.evaluate(() => extOpenAdd(extCleanLink("https://www.mozilla.org/en-US/firefox/", "")))]);
  await x.siteReady(form);
  await expect(form.locator("#itemUrl")).toHaveValue("https://www.mozilla.org/en-US/firefox/");
  expect(await x.sw.evaluate(() => [extCleanLink("javascript:alert(1)", "x"), extCleanLink("chrome://settings", "x"), extCleanLink("file:///etc/passwd", "x")])).toEqual([null, null, null]);
  await x.close();
});

/* ---------- tab groups ---------- */
const READY_SITE = () => typeof state !== "undefined" && state.icons && !!document.querySelector("#gridLayer .icon, #gridLayer .widget, #lockScreen");
async function siteTab(x, baseURL) { const page = await x.ctx.newPage(); await page.goto(baseURL + "/"); await expect.poll(() => page.evaluate(READY_SITE)).toBe(true); return page; }
const makeGroup = (page, name, urls) => page.evaluate(([name, urls]) => { const s = nextFreeSlot(null); const it = createItem("bookmark", { label: name, url: urls[0], color: COLORS[0], x: s.x, y: s.y, parentId: null, metadata: { group: urls.map((u) => ({ url: u, title: "" })) } }); it.space = state.activeWebtop; state.icons.push(it); save(); render(); }, [name, urls]);

test("the content script marks on369's page so it knows the extension is installed, and only there", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const page = await siteTab(x, baseURL);
  expect(await page.evaluate(() => extensionPresent())).toBe(true);
  const other = await x.ctx.newPage(); await other.goto("data:text/html,<p>hi</p>");
  expect(await other.evaluate(() => document.documentElement.getAttribute("data-on369-ext"))).toBeNull();
  await x.close();
});

test("clicking a tab group on the webtop opens every site at once", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const page = await siteTab(x, baseURL);
  const urls = ["a", "b", "c"].map((n) => `${baseURL}/page-${n}.html`);       // (plain pages: a .json file would be downloaded, not shown)
  await makeGroup(page, "Project", urls);
  const opened = [];
  x.ctx.on("page", (p) => opened.push(p));
  await page.locator("#gridLayer > .icon", { hasText: "Project" }).dispatchEvent("dblclick");   // (Playwright's own double-click waits forever once tabs start opening)
  await expect.poll(() => opened.length).toBe(3);
  await expect.poll(() => opened.map((p) => p.url()).sort()).toEqual(urls.slice().sort());
  await x.close();
});

test("the extension only opens groups for on369's own page, never for other senders, and ignores non-web addresses", async ({ baseURL }) => {
  const x = await launch(baseURL);
  const pop = await x.ctx.newPage(); await pop.goto(`chrome-extension://${x.id}/popup/popup.html`);
  const opened = []; x.ctx.on("page", (p) => opened.push(p));
  await pop.evaluate((u) => extApi.runtime.sendMessage({ type: "open-group", urls: [u] }), `${baseURL}/page-z.html`);   // a popup is not on369's page
  await pop.waitForTimeout(700);
  expect(opened.length).toBe(0);
  expect(await x.sw.evaluate(() => extCleanGroup(["javascript:alert(1)", "chrome://settings", "https://a.example/", "https://a.example/", "file:///x"]).map((g) => g.url))).toEqual(["https://a.example/"]);
  expect(await x.sw.evaluate(() => extCleanGroup(Array.from({ length: 80 }, (_, i) => "https://e.example/" + i)).length)).toBe(40);
  await x.close();
});

test("Save open tabs as a group lists the web tabs, and on369 shows its New tab group window filled in; Save adds the icon", async ({ baseURL }) => {
  const x = await launch(baseURL, true);
  const t1 = await x.ctx.newPage(); await t1.goto(`${baseURL}/manifest.json?one`);
  const t2 = await x.ctx.newPage(); await t2.goto(`${baseURL}/sw.js?two`);
  const pop = await x.ctx.newPage(); await pop.goto(`chrome-extension://${x.id}/popup/popup.html`);
  await pop.click("#saveTabs");
  await expect(pop.locator("#tablist input")).toHaveCount(2);                          // the two web tabs; the popup itself is not a web page
  await pop.locator("#tablist input").nth(1).uncheck();
  await pop.fill("#gname", "Client work");
  const [site] = await Promise.all([x.ctx.waitForEvent("page"), pop.click("#gsave")]);
  await site.waitForLoadState();
  await expect(site.locator("#tgName")).toHaveValue("Client work");
  await expect(site.locator("#tgSites")).toHaveValue(`${baseURL}/manifest.json?one`);
  await site.locator("#tgSites").fill(`${baseURL}/manifest.json?one\n${baseURL}/sw.js?two`);          // can still be edited before saving
  await site.getByRole("button", { name: "Save" }).click();
  await expect(site.locator("#gridLayer > .icon", { hasText: "Client work" })).toBeVisible();
  await expect(site.locator("#gridLayer > .icon", { hasText: "Client work" }).locator(".count-badge")).toHaveText("2");
  await x.close();
});
