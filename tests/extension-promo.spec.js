// Settings → More: the "Browser extension" row with store links (hidden until real store addresses are filled in).
const { test, expect } = require("./fixtures");

const STORES = { chrome: "https://chromewebstore.example/on369", edge: "https://edge.example/on369", firefox: "https://addons.example/on369" };

const openMore = async (page) => {
  await page.evaluate(() => document.getElementById("settingsBtn").click());
  await page.locator('.stab[data-tab="more"]').click();
};
const setStores = (page, stores) => page.evaluate((s) => { Object.assign(EXTENSION_STORES, { chrome: "", edge: "", firefox: "" }, s); renderExtensionPromo(); }, stores);

test("the row stays hidden until a store address has been filled in", async ({ openApp }) => {
  const page = await openApp("laptop");
  await openMore(page);
  await expect(page.locator("#extPromo")).toBeHidden();
  await expect(page.getByRole("button", { name: /Replay the Getting Started guide/ })).toBeVisible();   // the rest of the pane is unchanged
});

test("with addresses set it shows real links, this browser's store first, opening in a new tab", async ({ openApp }) => {
  const page = await openApp("laptop");
  await setStores(page, STORES);
  await openMore(page);
  await expect(page.locator("#extPromo")).toBeVisible();
  const links = page.locator("#extPromoLinks a");
  await expect(links).toHaveCount(3);
  await expect(links.first()).toHaveText("Chrome Web Store");               // the test browser is Chromium
  await expect(links.first()).toHaveClass(/ext-promo-mine/);
  await expect(links.first()).toHaveAttribute("href", STORES.chrome);
  for (const a of await links.all()) { await expect(a).toHaveAttribute("target", "_blank"); await expect(a).toHaveAttribute("rel", /noopener/); }
});

test("only a store that has an https address is listed", async ({ openApp }) => {
  const page = await openApp("laptop");
  await setStores(page, { chrome: "http://insecure.example/x", edge: "javascript:alert(1)", firefox: STORES.firefox });
  await openMore(page);
  await expect(page.locator("#extPromoLinks a")).toHaveText(["Firefox Add-ons"]);
  await setStores(page, { chrome: "http://insecure.example/x", edge: "not a link" });
  await expect(page.locator("#extPromo")).toBeHidden();
});

test("it picks the right store for each browser and offers nothing where there is no extension", async ({ openApp }) => {
  const page = await openApp("laptop");
  const pick = (ua) => page.evaluate((u) => extensionPromoBrowser(u), ua);
  expect(await pick("Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0")).toBe("firefox");
  expect(await pick("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0")).toBe("edge");
  expect(await pick("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36")).toBe("chrome");
  expect(await pick("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0")).toBe("chrome");
  expect(await pick("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15")).toBeNull();
  expect(await pick("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1")).toBeNull();
  expect(await pick("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36")).toBeNull();
});

test("on a phone the row is not offered", async ({ openApp }) => {
  const page = await openApp("phone390", { context: { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36" } });
  await setStores(page, STORES);
  await openMore(page);
  await expect(page.locator("#extPromo")).toBeHidden();
});
