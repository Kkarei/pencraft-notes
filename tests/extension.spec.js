// Browser extension, BUNDLED mode (`build.js --bundled`: on369 inside the extension as the new tab; the default online mode is in extension-online.spec.js): builds extension/ into a temp folder, loads it unpacked in Chromium and checks
// the new tab, toolbar popup, the inbox the right-click menu uses, cloud sign-in message and optional site access.
// Not covered here: Firefox, the native right-click menu click, real permission prompts, and real clipboard/notification
// prompts (a test browser can't answer those). See extension/README.md, "What is tested".
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { execFileSync } = require("child_process");
const base = require("@playwright/test");
const { test, expect, chromium } = base;

test.describe.configure({ mode: "serial" });   // one worker builds once and runs every test below

const ROOT = path.resolve(__dirname, "..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "on369-ext-"));
const BUILDS = { normal: path.join(TMP, "normal"), granted: path.join(TMP, "granted") };
const READY = () => typeof state !== "undefined" && state.icons && !!document.querySelector("#gridLayer .icon, #gridLayer .widget, #webtop .board-widget, #lockScreen");
let site, SITE;

test.beforeAll(async () => {
  const run = (out, extra) => execFileSync(process.execPath, [path.join(ROOT, "extension", "build.js"), "chrome", "--bundled"], { env: { ...process.env, ON369_EXT_OUT: out, ...extra } });
  run(BUILDS.normal, {});
  run(BUILDS.granted, { ON369_EXT_TEST_GRANT_HOSTS: "1" });     // test-only build: optional sites pre-granted (a prompt can't be clicked)
  // A tiny site with no CORS headers, like most real sites: /ok -> 200, /missing -> 404, /feed.xml -> an RSS feed.
  const rss = '<?xml version="1.0"?><rss version="2.0"><channel><title>t</title><item><title>Hello feed</title><link>https://example.com/a</link></item></channel></rss>';
  site = http.createServer((req, res) => {
    const code = req.url.startsWith("/missing") ? 404 : 200, body = req.url.startsWith("/feed") ? rss : "x";
    res.writeHead(code, { "Content-Length": Buffer.byteLength(body) }); res.end(req.method === "HEAD" ? undefined : body);
  });
  await new Promise((r) => site.listen(0, "127.0.0.1", r));
  SITE = "http://127.0.0.1:" + site.address().port;
});
test.afterAll(async () => { site && site.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

// Opens the built extension in a fresh Chromium profile. Fails the test on any uncaught JavaScript error.
async function launch(kind = "normal") {
  const dir = BUILDS[kind] + "/bundled-chrome", profile = fs.mkdtempSync(path.join(TMP, "profile-"));
  const ctx = await chromium.launchPersistentContext(profile, {
    headless: false,        // extensions need a real (new-headless) Chromium
    ...(process.env.ON369_CHROMIUM ? { executablePath: process.env.ON369_CHROMIUM } : {}),
    args: ["--headless=new", "--no-sandbox", `--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  const errors = [];
  const watch = (p) => {
    p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push("console.error: " + m.text()); });
  };
  ctx.on("page", watch);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
  const id = new URL(sw.url()).host;
  const newTab = async () => {
    const page = await ctx.newPage();
    await page.goto("chrome://newtab");
    await expect.poll(() => page.evaluate(READY)).toBe(true);
    return page;
  };
  const labels = (page) => page.locator("#gridLayer > .icon .icon-label").allTextContents().then((l) => l.map((s) => s.trim()));
  return { ctx, sw, id, errors, newTab, labels, close: async () => { await ctx.close(); expect(errors, "the extension threw JavaScript errors").toEqual([]); } };
}

test("the new tab is on369, from files bundled in the extension, with no JavaScript errors", async () => {
  const x = await launch();
  const page = await x.newTab();
  expect(page.url()).toBe(`chrome-extension://${x.id}/index.html`);
  await expect(page).toHaveTitle(/on369/);
  expect((await x.labels(page)).length).toBeGreaterThan(0);
  // the website's "get the extension" row never shows inside the extension itself, even with store addresses filled in
  await page.evaluate(() => { EXTENSION_STORES.chrome = "https://chromewebstore.example/on369"; renderExtensionPromo(); });
  expect(await page.evaluate(() => document.getElementById("extPromo").hidden)).toBe(true);
  await x.close();
});

test("the TradingView tile says it can't run inside the extension, instead of loading TradingView's script", async () => {
  const x = await launch();
  const tab = await x.newTab();
  await tab.evaluate(() => addTileWidget("tvchart", 40, 150));
  await expect(tab.locator(".t-tvchart .t-hint")).toContainText("can't load inside the browser extension");
  expect(await tab.locator('script[src*="tradingview"]').count()).toBe(0);
  await x.close();
});

test("the package has only the permissions it needs and no PWA files or inline scripts", async () => {
  const dir = BUILDS.normal + "/bundled-chrome", m = JSON.parse(fs.readFileSync(dir + "/manifest.json", "utf8"));
  expect(m.manifest_version).toBe(3);
  expect(m.permissions.sort()).toEqual(["activeTab", "contextMenus", "storage"]);
  expect(m.host_permissions).toBeUndefined();                              // nothing is requested at install
  expect(m.optional_host_permissions).toEqual(["https://*/*", "http://*/*"]);
  expect(m.chrome_url_overrides).toEqual({ newtab: "index.html" });
  expect(fs.existsSync(dir + "/sw.js")).toBe(false);
  const html = fs.readFileSync(dir + "/index.html", "utf8");
  expect(html).not.toMatch(/<link rel="manifest"|serviceWorker/);
  expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/);
  const ff = JSON.parse(fs.readFileSync(BUILDS.normal + "/bundled-chrome/manifest.json", "utf8"));
  expect(ff.browser_specific_settings).toBeUndefined();                    // Chrome build only; Firefox settings are checked below
});

test("the Firefox package has its own manifest shape (built, not loaded)", async () => {
  const out = path.join(TMP, "ff");
  execFileSync(process.execPath, [path.join(ROOT, "extension", "build.js"), "firefox", "--bundled"], { env: { ...process.env, ON369_EXT_OUT: out } });
  const m = JSON.parse(fs.readFileSync(out + "/bundled-firefox/manifest.json", "utf8"));
  expect(m.background).toEqual({ scripts: ["shared-queue.js", "background.js"] });
  expect(m.browser_specific_settings.gecko.id).toBeTruthy();
  expect(m.optional_permissions).toEqual(["https://*/*", "http://*/*"]);
  expect(m.service_worker).toBeUndefined();
});

test("the toolbar popup adds a page, and it shows on an open new tab and survives a reload", async () => {
  const x = await launch();
  const tab = await x.newTab(), before = await x.labels(tab);
  const pop = await x.ctx.newPage();
  await pop.goto(`chrome-extension://${x.id}/popup/popup.html`);
  // (opened as a tab here, so it sees itself as the current page and correctly refuses it)
  await expect(pop.locator("#msg")).toContainText("can't be added");
  await pop.evaluate(() => { document.getElementById("add").disabled = false; document.getElementById("t").value = "Example Domain"; document.getElementById("u").value = "https://example.com/page"; });
  await pop.click("#add");
  await expect(pop.locator("#msg")).toContainText("Added");
  await pop.close();
  await tab.bringToFront();
  await expect.poll(() => x.labels(tab)).toContain("Example Domain");
  expect((await x.labels(tab)).length).toBe(before.length + 1);
  await tab.reload(); await expect.poll(() => tab.evaluate(READY)).toBe(true);
  expect(await x.labels(tab)).toContain("Example Domain");                // really saved, not just drawn
  await x.close();
});

test("the popup refuses addresses that are not web pages", async () => {
  const x = await launch();
  const pop = await x.ctx.newPage();
  await pop.goto(`chrome-extension://${x.id}/popup/popup.html`);
  await pop.evaluate(() => { document.getElementById("add").disabled = false; document.getElementById("u").value = "javascript:alert(1)"; });
  await pop.click("#add");
  await expect(pop.locator("#msg")).toContainText("http://");
  expect(await pop.evaluate(async () => (await extApi.storage.local.get("on369.inbox"))["on369.inbox"])).toBeUndefined();
  await x.close();
});

test("links added from the right-click menu's path while no tab is open appear on the next new tab, none lost", async () => {
  const x = await launch();
  // The menu handler calls these same two functions (the native menu click itself can't be automated).
  await Promise.all([
    x.sw.evaluate(() => extInboxAdd(extCleanLink("https://www.mozilla.org/en-US/firefox/", ""))),
    x.sw.evaluate(() => extInboxAdd(extCleanLink("https://example.org/doc", "Example Doc"))),
  ]);
  const tab = await x.newTab();
  await expect.poll(() => x.labels(tab)).toEqual(expect.arrayContaining(["Mozilla", "Example Doc"]));
  await expect.poll(() => x.sw.evaluate(async () => (await extApi.storage.local.get("on369.inbox"))["on369.inbox"])).toBeUndefined();
  await x.close();
});

test("cloud sign-in says it is unavailable in the extension; export backup still works", async () => {
  const x = await launch();
  const tab = await x.newTab();
  const msg = await tab.evaluate(() => { try { cloudSignInGoogle(); return ""; } catch (e) { return e.message; } });
  expect(msg).toContain("isn't available in the browser extension");
  await tab.evaluate(() => AppManager.launch("backup"));
  const [download] = await Promise.all([tab.waitForEvent("download"), tab.getByRole("button", { name: /Export everything \(JSON\)/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.json$/);
  await x.close();
});

test("the app's own flows still work in the extension (add a bookmark, command palette)", async () => {
  const x = await launch();
  const tab = await x.newTab();
  await tab.evaluate(() => { const s = nextFreeSlot(null); state.icons.push(createItem("bookmark", { label: "Zebra Bank", url: "https://zebra.example.com", x: s.x, y: s.y, parentId: null })); save(); render(); });
  expect(await x.labels(tab)).toContain("Zebra Bank");
  await tab.keyboard.press("Control+K");
  await tab.keyboard.type("Zebra");
  await expect(tab.getByText("Zebra Bank").first()).toBeVisible();
  await x.close();
});

test("without site access the Link checker works as on the website and offers the optional access", async () => {
  const x = await launch("normal");
  const tab = await x.newTab();
  await x.sw.evaluate((u) => extInboxAdd(extCleanLink(u, "Missing page")), SITE + "/missing");
  await expect.poll(() => x.labels(tab)).toContain("Missing page");
  await tab.evaluate(() => AppManager.launch("linkcheck"));
  await expect(tab.locator(".lc-app .ext-access")).toContainText("real status code");
  await tab.locator(".lc-bar button.primary").click();
  await expect(tab.locator(".lc-row.lc-ok", { hasText: "Missing page" })).toBeVisible();   // a browser can't see the 404: same as the website
  await x.close();
});

test("with site access granted the Link checker reads real status codes and Headlines fetch the feed directly", async () => {
  const x = await launch("granted");
  const tab = await x.newTab();
  await x.sw.evaluate((u) => extInboxAdd(extCleanLink(u, "Missing page")), SITE + "/missing");
  await x.sw.evaluate((u) => extInboxAdd(extCleanLink(u, "Fine site")), SITE + "/ok");
  await expect.poll(() => x.labels(tab)).toEqual(expect.arrayContaining(["Missing page", "Fine site"]));
  await tab.evaluate(() => AppManager.launch("linkcheck"));
  await expect(tab.locator(".lc-app .ext-access")).toContainText("Real status codes are on");
  await tab.locator(".lc-bar button.primary").click();
  await expect(tab.locator(".lc-row.lc-down", { hasText: "Missing page" })).toBeVisible();
  await expect(tab.locator(".lc-row.lc-ok", { hasText: "Fine site" })).toBeVisible();
  expect(await tab.evaluate((u) => loadHeadlines(u).then((i) => i[0].title), SITE + "/feed.xml")).toBe("Hello feed");
  await x.close();
});
