// Settings → Look: fonts, font size, icon sizes down to 10%, screen-aware scaling and the reset button.
const { test, expect, addBookmarks } = require("./fixtures");

// No real font servers in tests: answer their requests with an empty style sheet.
const stubFontServers = (page) => page.route(/fonts\.googleapis\.com|api\.fontshare\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
const css = (page, sel, prop) => page.evaluate(([s, p]) => parseFloat(getComputedStyle(document.querySelector(s))[p]) || getComputedStyle(document.querySelector(s))[p], [sel, prop]);
const rootVar = (page, name) => page.evaluate((n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)), name);
const openLook = async (page) => { await page.evaluate(() => document.getElementById("settingsBtn").click()); await expect(page.locator("#fontSelect")).toBeVisible(); };

test("the Look tab has the font settings right after the themes, then font size, then icon size and the reset button", async ({ openApp }) => {
  const page = await openApp("laptop");
  const order = await page.evaluate(() => [...document.querySelectorAll('[data-pane="look"] > *')].map((e) => e.id || e.className.split(" ")[0]));
  const at = (x) => order.indexOf(x);
  expect(at("themeGrid")).toBeGreaterThan(-1);
  expect(at("fontSelect")).toBe(at("themeGrid") + 2);   // the "Font" label sits between
  const ids = await page.evaluate(() => [...document.querySelectorAll('[data-pane="look"] [id]')].map((e) => e.id));
  expect(ids.indexOf("fontSelect")).toBeLessThan(ids.indexOf("fontSizeRange"));
  expect(ids.indexOf("fontSizeRange")).toBeLessThan(ids.indexOf("iconSizeRange"));
  expect(ids.indexOf("iconSizeRange")).toBeLessThan(ids.indexOf("resetScreenSize"));
});

test("there is a good choice of fonts, in groups", async ({ openApp }) => {
  const page = await openApp("laptop");
  const n = await page.locator("#fontSelect option").count();
  expect(n).toBeGreaterThanOrEqual(25);
  const groups = await page.locator("#fontSelect optgroup").evaluateAll((g) => g.map((x) => x.label));
  expect(groups).toEqual(expect.arrayContaining(["System", "Clean sans-serif", "Serif", "Code", "Fun"]));
});

test("picking a font changes the whole app, including icon names, loads it on demand and remembers it", async ({ openApp }) => {
  const page = await openApp("laptop");
  await stubFontServers(page);
  await addBookmarks(page, ["Alpha"]);
  expect(await page.locator('link[id^="fontLink-"]').count()).toBe(0);          // nothing is fetched until a font is picked
  await openLook(page);
  await page.selectOption("#fontSelect", "satoshi");
  expect(await page.locator("#fontLink-satoshi").getAttribute("href")).toContain("api.fontshare.com");
  await page.selectOption("#fontSelect", "lora");
  expect(await page.locator("#fontLink-lora").getAttribute("href")).toContain("fonts.googleapis.com");
  expect(await css(page, ".icon-label", "fontFamily")).toContain("Lora");
  expect(await css(page, "body", "fontFamily")).toContain("Lora");
  await page.reload(); await expect.poll(() => page.evaluate(() => typeof state !== "undefined" && !!state.icons)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.dataset.font)).toBe("lora");
  expect(await page.evaluate(() => state.fontFamily)).toBe("lora");
});

test("an unknown font id (from an old backup) falls back to the default instead of breaking", async ({ openApp }) => {
  const page = await openApp("laptop");
  await page.evaluate(() => { state.fontFamily = "no-such-font"; applyFont(); });
  expect(await page.evaluate(() => document.documentElement.dataset.font)).toBe("default");
});

test("font size changes the text, icon names included, and the readout follows", async ({ openApp }) => {
  const page = await openApp("laptop");
  await addBookmarks(page, ["Alpha"]);
  const before = await css(page, ".icon-label", "fontSize");
  await openLook(page);
  await page.locator("#fontSizeRange").fill("130");
  await expect(page.locator("#fontSizeReadout")).toHaveText("130%");
  expect(await css(page, ".icon-label", "fontSize")).toBeCloseTo(before * 1.3, 0);
  const pop = await css(page, ".pop-label", "fontSize");
  await page.locator("#fontSizeRange").fill("70");
  expect(await css(page, ".pop-label", "fontSize")).toBeLessThan(pop);          // the settings text follows too
  await page.locator("#fontSizeUp").click();
  await expect(page.locator("#fontSizeReadout")).toHaveText("75%");
});

test("icons can be made as small as 10%, names shrink with them and hide when tiny", async ({ openApp }) => {
  const page = await openApp("laptop");
  await addBookmarks(page, ["Alpha"]);
  const big = await rootVar(page, "--icon-size"), bigLabel = await css(page, ".icon-label", "fontSize");
  await page.evaluate(() => setIconScale(0.4));
  expect(await rootVar(page, "--icon-size")).toBeCloseTo(big * 0.4, 0);
  expect(await css(page, ".icon-label", "fontSize")).toBeLessThan(bigLabel);
  expect(await page.locator(".icon-label").first().isVisible()).toBe(true);
  await page.evaluate(() => setIconScale(0.1));
  expect(await page.evaluate(() => state.iconScale)).toBe(0.1);
  expect(await rootVar(page, "--icon-size")).toBeCloseTo(big * 0.1, 0);
  expect(await page.locator(".icon-label").first().isVisible()).toBe(false);      // too small for names
  await page.evaluate(() => setIconScale(0.05));
  expect(await page.evaluate(() => state.iconScale)).toBe(0.1);                   // never below 10%
  await openLook(page);
  await expect(page.locator("#iconSizeReadout")).toHaveText("10%");
});

test("one size for every screen: a big choice is a little smaller on a phone, a small choice a little bigger", async ({ openApp, browser }) => {
  const sizes = {};
  for (const [name, dev] of [["laptop", "laptop"], ["phone", "phone390"]]) {
    const page = await openApp(dev);
    await page.evaluate(() => setIconScale(1));
    const base = await rootVar(page, "--icon-size");
    await page.evaluate(() => setIconScale(1.5)); const large = await rootVar(page, "--icon-size");
    await page.evaluate(() => setIconScale(0.5)); const small = await rootVar(page, "--icon-size");
    sizes[name] = { large: large / base, small: small / base };
  }
  expect(sizes.laptop.large).toBeCloseTo(1.5, 1);
  expect(sizes.laptop.small).toBeCloseTo(0.5, 1);
  expect(sizes.phone.large).toBeGreaterThan(1);
  expect(sizes.phone.large).toBeLessThan(sizes.laptop.large - 0.1);               // a little smaller than on the computer
  expect(sizes.phone.small).toBeGreaterThan(sizes.laptop.small + 0.1);            // a little bigger than on the computer
});

test("Reset screen size puts icon size and font size back to 100% and nothing else", async ({ openApp }) => {
  const page = await openApp("laptop");
  await addBookmarks(page, ["Alpha"]);
  await openLook(page);
  await page.evaluate(() => { setIconScale(0.3); setFontScale(1.3); setFontFamily("default"); });
  await page.getByRole("button", { name: "Reset screen size" }).click();
  await expect(page.locator("#iconSizeReadout")).toHaveText("100%");
  await expect(page.locator("#fontSizeReadout")).toHaveText("100%");
  expect(await page.evaluate(() => [state.iconScale, state.fontScale, state.icons.some((i) => i.label === "Alpha")])).toEqual([1, 1, true]);
});

test("font and size choices are included in backups", async ({ openApp }) => {
  const page = await openApp("laptop");
  await page.evaluate(() => { setFontFamily("lora"); setFontScale(1.2); setIconScale(0.5); });
  const prefs = await page.evaluate(async () => Object.fromEntries((await cloudSnapshot(true)).prefs.map((p) => [p.key, p.value])));
  expect([prefs.fontFamily, prefs.fontScale, prefs.iconScale]).toEqual(["lora", 1.2, 0.5]);
});
