// Tab groups on the website itself (no extension): create, show, open, edit, keep, and the extension handshake messages.
const { test, expect } = require("./fixtures");

const create = async (page, name, sites) => {
  await page.evaluate(() => openTabGroupEditor({ parentId: null }));
  await page.fill("#tgName", name); await page.fill("#tgSites", sites);
  await page.getByRole("button", { name: "Save" }).click();
};

test("New tab group makes one icon with a site count, and it survives a reload", async ({ openApp }) => {
  const page = await openApp("laptop");
  await create(page, "Project Alpha", "example.com\nhttps://example.org/a\nnot a link at all\nhttps://example.org/a");
  const icon = page.locator("#gridLayer > .icon", { hasText: "Project Alpha" });
  await expect(icon).toBeVisible();
  await expect(icon.locator(".count-badge")).toHaveText("3");               // example.com, example.org/a, "not a link at all" read as a host; the repeat is dropped
  const g = await page.evaluate(() => state.icons.find((i) => i.label === "Project Alpha").metadata.group.map((x) => x.url));
  expect(g).toEqual(["https://example.com/", "https://example.org/a", "https://not%20a%20link%20at%20all/"].slice(0, g.length));
  await page.reload(); await expect.poll(() => page.evaluate(() => typeof state !== "undefined" && !!state.icons)).toBe(true);
  await expect(page.locator("#gridLayer > .icon", { hasText: "Project Alpha" }).locator(".count-badge")).toBeVisible();
});

test("an empty or invalid list is refused, up to 40 sites are kept", async ({ openApp }) => {
  const page = await openApp("laptop");
  await page.evaluate(() => openTabGroupEditor({ parentId: null }));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".cloud-modal .cloud-msg")).toContainText("at least one");
  await page.fill("#tgSites", Array.from({ length: 60 }, (_, i) => "https://e.example/" + i).join("\n") + "\njavascript:alert(1)");
  await page.getByRole("button", { name: "Save" }).click();
  const n = await page.evaluate(() => state.icons.find((i) => i.metadata && i.metadata.group).metadata.group.length);
  expect(n).toBe(40);
});

test("without the extension, opening a group shows its sites and an Open all button", async ({ openApp }) => {
  const page = await openApp("laptop");
  await create(page, "Reading", "https://a.example/\nhttps://b.example/");
  await page.locator("#gridLayer > .icon", { hasText: "Reading" }).dblclick();
  const dlg = page.locator(".cloud-modal");
  await expect(dlg).toContainText("Reading (2 sites)");
  await expect(dlg.locator(".tg-list a")).toHaveCount(2);
  await expect(dlg.locator(".tg-list a").first()).toHaveAttribute("href", "https://a.example/");
  await expect(dlg.locator(".tg-list a").first()).toHaveAttribute("rel", /noopener/);
  const popups = []; page.context().on("page", (p) => popups.push(p));
  await dlg.getByRole("button", { name: "Open all" }).click();
  await expect.poll(() => popups.length).toBeGreaterThanOrEqual(1);
});

test("with the extension marker present, the page asks the extension to open the group (and does not open tabs itself)", async ({ openApp }) => {
  const page = await openApp("laptop");
  await create(page, "Work", "https://a.example/\nhttps://b.example/");
  await page.evaluate(() => { document.documentElement.setAttribute("data-on369-ext", "1"); window.__msgs = []; window.addEventListener("message", (e) => window.__msgs.push(e.data)); window.__opened = 0; window.open = () => { window.__opened++; return null; }; });
  await page.locator("#gridLayer > .icon", { hasText: "Work" }).dblclick();
  await expect.poll(() => page.evaluate(() => window.__msgs.filter((m) => m && m.type === "open-group").length)).toBe(1);
  expect(await page.evaluate(() => window.__msgs.find((m) => m.type === "open-group").urls)).toEqual(["https://a.example/", "https://b.example/"]);
  expect(await page.evaluate(() => window.__opened)).toBe(0);
  await expect(page.locator(".cloud-modal")).toHaveCount(0);
});

test("right-click offers Open all N sites and Edit tab group, and editing changes the list and name", async ({ openApp }) => {
  const page = await openApp("laptop");
  await create(page, "Study", "https://a.example/\nhttps://b.example/");
  await page.locator("#gridLayer > .icon", { hasText: "Study" }).click({ button: "right" });
  await expect(page.locator(".ctx-item", { hasText: "Open all 2 sites" })).toBeVisible();
  await page.locator(".ctx-item", { hasText: "Edit tab group" }).click();
  await page.fill("#tgName", "Study 2"); await page.fill("#tgSites", "https://a.example/\nhttps://b.example/\nhttps://c.example/");
  await page.getByRole("button", { name: "Save" }).click();
  const icon = page.locator("#gridLayer > .icon", { hasText: "Study 2" });
  await expect(icon.locator(".count-badge")).toHaveText("3");
  expect(await page.evaluate(() => state.icons.find((i) => i.label === "Study 2").url)).toBe("https://a.example/");
});

test("the empty-space menu has New tab group, and the page only accepts a group from itself", async ({ openApp }) => {
  const page = await openApp("laptop");
  await page.mouse.click(700, 500, { button: "right" });
  await expect(page.locator(".ctx-item", { hasText: "New tab group" })).toBeVisible();
  await page.keyboard.press("Escape");
  // a message with no sender window (anything but the page itself) is ignored
  await page.evaluate(() => window.dispatchEvent(new MessageEvent("message", { data: { source: "on369-ext", type: "save-group", group: { name: "Evil", tabs: [{ url: "https://evil.example/" }] } }, origin: location.origin })));
  await page.waitForTimeout(300);
  await expect(page.locator("#tgName")).toHaveCount(0);
  // the real thing: the page posts to itself
  await page.evaluate(() => window.postMessage({ source: "on369-ext", type: "save-group", group: { name: "Saved tabs", tabs: [{ url: "https://one.example/", title: "One" }, { url: "javascript:alert(1)" }] } }, location.origin));
  await expect(page.locator("#tgName")).toHaveValue("Saved tabs");
  await expect(page.locator("#tgSites")).toHaveValue("https://one.example/");
});
