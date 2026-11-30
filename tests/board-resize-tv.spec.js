// 1. Resizing a board tile moves only the neighbours on the side that grows. 2. TradingView tiles are not reloaded when the
// board is redrawn. 3. TradingView colours: match on369 / dark / light.
const { test, expect } = require("./fixtures");

// 8 columns:  A(0,0 2x2) B(2,0 2x2) D(4,0 2x2)    C(0,2 2x2) below A    E(6,2 2x2) and F(4,4 2x1) far away
const L = [["A", 0, 0, 2, 2], ["B", 2, 0, 2, 2], ["D", 4, 0, 2, 2], ["C", 0, 2, 2, 2], ["E", 6, 2, 2, 2], ["F", 4, 4, 2, 1]].map(([id, col, row, w, h]) => ({ id, type: "note", col, row, w, h, p: {} }));
const resize = (page, id, w, h, tiles = L) => page.evaluate(([t, id, w, h]) => Object.fromEntries(resizeLayout(t, 8, id, w, h).map((x) => [x.id, [x.col, x.row, x.w, x.h]])), [tiles, id, w, h]);
const same = (r, ids) => ids.forEach((id) => expect(r[id], id + " must not move").toEqual(L.find((t) => t.id === id) && [L.find((t) => t.id === id).col, L.find((t) => t.id === id).row, L.find((t) => t.id === id).w, L.find((t) => t.id === id).h]));

test("growing wider pushes only the tiles to the right, further right, and nothing else moves", async ({ openApp }) => {
  const page = await openApp("laptop");
  const r = await resize(page, "A", 3, 2);
  expect(r.A).toEqual([0, 0, 3, 2]);
  expect(r.B).toEqual([3, 0, 2, 2]);       // pushed one column right
  expect(r.D).toEqual([5, 0, 2, 2]);       // B bumped into D, so D moved right too
  same(r, ["C", "E", "F"]);                // tile below, and the far-away tiles, stay put
});

test("growing taller pushes only the tiles below, further down, and nothing else moves", async ({ openApp }) => {
  const page = await openApp("laptop");
  const r = await resize(page, "A", 2, 3);
  expect(r.A).toEqual([0, 0, 2, 3]);
  expect(r.C).toEqual([0, 3, 2, 2]);       // pushed one row down
  same(r, ["B", "D", "E", "F"]);           // the tile beside it is not touched
});

test("growing at the corner pushes the right neighbours right and the lower ones down, and nobody else", async ({ openApp }) => {
  const page = await openApp("laptop");
  const r = await resize(page, "A", 3, 3);
  expect(r.A).toEqual([0, 0, 3, 3]);
  expect(r.B).toEqual([3, 0, 2, 2]); expect(r.D).toEqual([5, 0, 2, 2]); expect(r.C).toEqual([0, 3, 2, 2]);
  same(r, ["E", "F"]);
});

test("a tile that has room to grow into pushes nothing", async ({ openApp }) => {
  const page = await openApp("laptop");
  const r = await resize(page, "F", 3, 2);                     // F has empty space right of it and below
  expect(r.F).toEqual([4, 4, 3, 2]);
  same(r, ["A", "B", "C", "D", "E"]);
});

test("a chain of tiles is only pushed as far as it must be, not all the way", async ({ openApp }) => {
  const page = await openApp("laptop");
  const tiles = [["A", 0, 0, 1, 1], ["B", 1, 0, 1, 1], ["C", 3, 0, 1, 1]].map(([id, col, row, w, h]) => ({ id, type: "note", col, row, w, h, p: {} }));
  const r = await resize(page, "A", 2, 1, tiles);
  expect(r.B).toEqual([2, 0, 1, 1]);
  expect(r.C).toEqual([3, 0, 1, 1]);                          // there was a gap, so C is not touched
});

test("when the right side is full the tile stops growing wider instead of pushing others off the board", async ({ openApp }) => {
  const page = await openApp("laptop");
  const row = ["A", "B", "C", "D"].map((id, i) => ({ id, type: "note", col: i * 2, row: 0, w: 2, h: 1, p: {} }));     // fills all 8 columns
  const r = await resize(page, "A", 4, 1, row);
  expect(r.A).toEqual([0, 0, 2, 1]);
  const tall = await resize(page, "A", 4, 2, row);             // but it can still grow taller
  expect(tall.A).toEqual([0, 0, 2, 2]);
});

test("making a tile smaller moves nothing", async ({ openApp }) => {
  const page = await openApp("laptop");
  const r = await resize(page, "B", 1, 1);
  expect(r.B).toEqual([2, 0, 1, 1]);
  same(r, ["A", "C", "D", "E", "F"]);
});

async function boardWith(page, tiles, editing) {
  return page.evaluate(([tiles, editing]) => {
    state.icons.length = 0;
    const b = makeBoard({ id: "t", name: "Test", cols: 8, tiles: tiles.map(([type, c, r, w, h, p]) => [type, c, r, w, h, p || {}]) });
    state.icons.push(b); if (editing) boardEditing.add(b.id); save(); render();
    return b.id;
  }, [tiles, editing]);
}

test("dragging the corner handle of a tile resizes it and moves only its neighbours", async ({ openApp }) => {
  const page = await openApp("laptop");
  await boardWith(page, L.map((t) => ["note", t.col, t.row, t.w, t.h]), true);
  const ids = await page.evaluate(() => state.icons.find((i) => i.kind === "board").tiles.map((t) => [t.col, t.row].join(",")));
  const first = page.locator('.tile[data-id]').first();
  const tileA = await page.evaluate(() => state.icons.find((i) => i.kind === "board").tiles.find((t) => t.col === 0 && t.row === 0).id);
  const tileEl = page.locator(`.tile[data-id="${tileA}"]`);
  await tileEl.hover();
  const grip = tileEl.locator(".tile-grip"), g = await grip.boundingBox(), t = await tileEl.boundingBox();
  const cell = t.width / 2;                                    // tile A is 2 columns wide
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 + cell, g.y + g.height / 2, { steps: 6 }); await page.mouse.up();
  const after = await page.evaluate(() => Object.fromEntries(state.icons.find((i) => i.kind === "board").tiles.map((t) => [t.col + "," + t.row + "," + t.w + "x" + t.h, 1])));
  const board = await page.evaluate(() => state.icons.find((i) => i.kind === "board").tiles.map((t) => [t.col, t.row, t.w, t.h]));
  expect(board).toContainEqual([0, 0, 3, 2]);                  // A is wider
  expect(board).toContainEqual([3, 0, 2, 2]);                  // B pushed right
  expect(board).toContainEqual([0, 2, 2, 2]);                  // C below: untouched
  expect(board).toContainEqual([6, 2, 2, 2]);                  // E far away: untouched
  expect(board).toContainEqual([4, 4, 2, 1]);                  // F far away: untouched
});

/* ---------- TradingView ---------- */
const stubTV = (page) => page.context().route("https://s3.tradingview.com/**", (r) => r.fulfill({ status: 200, contentType: "application/javascript",
  body: "window.__tvLoads = (window.__tvLoads || 0) + 1; (window.__tvCfg = window.__tvCfg || []).push(JSON.parse(document.currentScript.textContent));" }));
const loads = (page) => page.evaluate(() => window.__tvLoads || 0);

test("redrawing the board, opening menus and changing board settings does not reload a TradingView tile", async ({ openApp }) => {
  const page = await openApp("laptop"); await stubTV(page);
  const boardId = await boardWith(page, [["tvchart", 0, 0, 4, 3, { mode: "chart", symbol: "OANDA:XAUUSD" }], ["note", 4, 0, 2, 2]], false);
  await expect.poll(() => loads(page)).toBe(1);
  const host0 = await page.evaluate(() => [...tvHosts.values()][0].host.dataset.probe = "same");
  for (let i = 0; i < 4; i++) { await page.evaluate(() => render()); await page.waitForTimeout(60); }
  await page.locator(".board-btn", { hasText: "\u2699" }).click();                // open the board's settings menu
  await page.waitForTimeout(200);
  await page.evaluate((id) => { state.icons.find((x) => x.id === id).opacity = 0.5; save(); render(); }, boardId);    // a setting changes
  await page.waitForTimeout(300);
  expect(await loads(page)).toBe(1);                                                   // never reloaded
  expect(await page.evaluate(() => [...tvHosts.values()][0].host.dataset.probe)).toBe("same");   // and it is the very same embed
  // the embed sits right over the tile
  const slot = await page.locator(".tv-slot").boundingBox(), host = await page.locator("#tvLayer .tv-host").boundingBox();
  expect(Math.abs(slot.x - host.x)).toBeLessThan(2); expect(Math.abs(slot.y - host.y)).toBeLessThan(2);
  expect(Math.abs(slot.width - host.width)).toBeLessThan(2); expect(Math.abs(slot.height - host.height)).toBeLessThan(2);
});

test("a tile's own settings do reload it, and editing a board draws the embed inside the tile", async ({ openApp }) => {
  const page = await openApp("laptop"); await stubTV(page);
  const boardId = await boardWith(page, [["tvchart", 0, 0, 4, 3, { mode: "chart", symbol: "OANDA:XAUUSD" }]], false);
  await expect.poll(() => loads(page)).toBe(1);
  await page.evaluate((id) => { state.icons.find((x) => x.id === id).tiles[0].p.symbol = "FX:EURUSD"; render(); }, boardId);
  await expect.poll(() => loads(page)).toBe(2);
  expect((await page.evaluate(() => window.__tvCfg.at(-1))).symbol).toBe("FX:EURUSD");
  await page.evaluate((id) => { boardEditing.add(id); render(); }, boardId);
  await expect(page.locator(".tile .tradingview-widget-container")).toHaveCount(1);     // inside the tile while editing
  await page.evaluate((id) => { boardEditing.delete(id); render(); }, boardId);
  await expect(page.locator("#tvLayer .tv-host")).toHaveCount(1);
});

test("TradingView colours can be matched to on369, or forced dark or light, and back", async ({ openApp }) => {
  const page = await openApp("laptop"); await stubTV(page);
  const boardId = await boardWith(page, [["tvchart", 0, 0, 4, 3, { mode: "quotes" }]], false);
  await expect.poll(() => loads(page)).toBe(1);
  const set = async (theme, n) => { await page.evaluate(([id, th]) => { state.icons.find((x) => x.id === id).tiles[0].p.theme = th; render(); }, [boardId, theme]); await expect.poll(() => loads(page)).toBe(n); return page.evaluate(() => window.__tvCfg.at(-1)); };
  const auto0 = await page.evaluate(() => window.__tvCfg[0]);
  expect(auto0.isTransparent).toBe(true);
  const light = await set("light", 2); expect(light.colorTheme).toBe("light"); expect(light.isTransparent).toBe(false);
  const dark = await set("dark", 3); expect(dark.colorTheme).toBe("dark"); expect(dark.isTransparent).toBe(false);
  const back = await set("auto", 4); expect(back.isTransparent).toBe(true);
  // the setting is in the tile's settings panel
  await page.evaluate((id) => { boardEditing.add(id); render(); }, boardId);
  await page.locator(".tile .tile-btn", { hasText: "\u2699" }).first().click();
  await expect(page.locator(".widget-pop select").first()).toBeVisible();
  expect(await page.locator(".widget-pop label", { hasText: "Colours" }).count()).toBe(1);
  expect(await page.locator(".widget-pop label", { hasText: "Colours" }).locator("option").allTextContents()).toEqual(["Match on369", "Dark", "Light"]);
});
