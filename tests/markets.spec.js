// Market news sources and mixes, the Market prices tile, the TradingView tile and the Trader preset. All network is mocked:
// nothing here talks to a real news site, price service or TradingView, so it proves the wiring, not that the live services
// still answer the same way.
const { test, expect } = require("./fixtures");

const cors = { "access-control-allow-origin": "*" };
const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${items.map(([t, l, d]) => `<item><title>${t}</title><link>${l}</link><pubDate>${d}</pubDate></item>`).join("")}</channel></rss>`;
const ago = (min) => new Date(Date.now() - min * 60000).toUTCString();

async function marketsPage(openApp, device = "laptop") {
  const page = await openApp(device), ctx = page.context();
  await ctx.route("https://feeds.bloomberg.com/**", (r) => r.fulfill({ status: 200, contentType: "application/rss+xml", headers: cors, body: rss([["Bloomberg: stocks slip", "https://bloomberg.example/1", ago(30)], ["Bloomberg: oil jumps", "https://bloomberg.example/2", ago(5)]]) }));
  await ctx.route("https://www.cnbc.com/**", (r) => r.fulfill({ status: 200, contentType: "application/rss+xml", headers: cors, body: rss([["CNBC: Fed holds rates", "https://cnbc.example/1", ago(10)]]) }));
  await ctx.route("https://feeds.content.dowjones.io/**", (r) => r.fulfill({ status: 200, contentType: "application/rss+xml", headers: cors, body: rss([["MarketWatch: dollar firms", "https://mw.example/1", ago(60)]]) }));
  await ctx.route("https://www.investing.com/**", (r) => r.abort());                        // one source is down
  await ctx.route("https://api.rss2json.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"status":"error","items":[]}' }));
  return page;
}

test("the news list has the market sources, and the mixes come right after the original five", async ({ openApp }) => {
  const page = await openApp("laptop");
  const feeds = await page.evaluate(() => HEADLINE_FEEDS.map(([u, l]) => [u, l]));
  expect(feeds[0][1]).toBe("Hacker News");                                                // the default is unchanged
  expect(feeds.slice(5, 8).map((f) => f[0])).toEqual(["mix:markets", "mix:forexcom", "mix:crypto"]);
  const labels = feeds.map((f) => f[1]).join("|");
  for (const name of ["Bloomberg", "CNBC", "MarketWatch", "Wall Street Journal", "Yahoo Finance", "Financial Times", "FXStreet", "CoinDesk", "OilPrice"]) expect(labels).toContain(name);
  expect(feeds.length).toBeGreaterThanOrEqual(25);
  for (const [u] of feeds) expect(u.startsWith("mix:") || /^https:\/\//.test(u)).toBe(true);
});

test("the market summary mix blends the sources, newest first, tags each headline, and survives a source being down", async ({ openApp }) => {
  const page = await marketsPage(openApp);
  await page.evaluate(() => addTileWidget("headlines", 40, 150, { feed: "mix:markets", count: 10 }));
  const rows = page.locator(".t-hl");
  await expect(rows.first()).toContainText("Bloomberg: oil jumps");                     // 5 minutes old: the newest
  expect(await rows.allTextContents()).toEqual(["Bloomberg Bloomberg: oil jumps", "CNBC CNBC: Fed holds rates", "Bloomberg Bloomberg: stocks slip", "MarketWatch MarketWatch: dollar firms"]);   // newest first: 5, 10, 30, 60 minutes old
  expect(await page.locator(".t-hl-src").allTextContents()).toEqual(["Bloomberg", "CNBC", "Bloomberg", "MarketWatch"]);   // newest first: oil, Fed, stocks, dollar
  await expect(rows).toHaveCount(4);                                                     // Investing.com is down: the other four headlines still show
});

test("a single market source still works as before", async ({ openApp }) => {
  const page = await marketsPage(openApp);
  await page.evaluate(() => addTileWidget("headlines", 40, 150, { feed: "https://www.cnbc.com/id/10000664/device/rss/rss.html" }));
  await expect(page.locator(".t-hl")).toHaveText(["CNBC: Fed holds rates"]);
  await expect(page.locator(".t-hl-src")).toHaveCount(0);
});

const COINS = ["bitcoin", "ethereum", "solana"].map((id, i) => ({ id, symbol: ["btc", "eth", "sol"][i], name: id, current_price: [97000.5, 3400.25, 210.1][i], price_change_percentage_24h: [2.5, -1.25, 0][i], sparkline_in_7d: { price: [1, 2, 3, 2.5, 4, 3.5, 5] } }));
const FX = { rates: { "2026-11-26": { EUR: 0.9, GBP: 0.75, JPY: 150, AUD: 1.5, CAD: 1.4, CHF: 0.88, CNY: 7.2, ZAR: 18 }, "2026-11-27": { EUR: 0.8, GBP: 0.75, JPY: 156, AUD: 1.5, CAD: 1.4, CHF: 0.88, CNY: 7.2, ZAR: 18 } } };

test("Market prices shows crypto and currencies with changes and mini charts", async ({ openApp }) => {
  const page = await openApp("laptop"), ctx = page.context();
  await ctx.route("https://api.coingecko.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(COINS) }));
  await ctx.route("https://api.frankfurter.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(FX) }));
  await page.evaluate(() => addTileWidget("markets", 40, 150));
  const rows = page.locator(".mk-row");
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toContainText("BTC"); await expect(rows.nth(0)).toContainText("$97,001"); await expect(rows.nth(0)).toContainText("+2.50%");
  await expect(rows.nth(0).locator(".mk-chg")).toHaveClass(/mk-up/);
  await expect(rows.nth(1).locator(".mk-chg")).toHaveClass(/mk-down/);
  await expect(rows.nth(3)).toContainText("EUR/USD"); await expect(rows.nth(3)).toContainText("1.25");     // 1 / 0.8, the way traders quote it
  await expect(rows.nth(5)).toContainText("USD/JPY"); await expect(rows.nth(5).locator(".mk-chg")).toHaveClass(/mk-up/);   // 150 -> 156
  await expect(rows.first().locator("svg polyline")).toHaveCount(1);
  await expect(page.locator(".mk-foot")).toContainText("Not financial advice");
});

test("Market prices keeps working when one of the two services is down, and says so when both are", async ({ openApp }) => {
  const page = await openApp("laptop"), ctx = page.context();
  await ctx.route("https://api.coingecko.com/**", (r) => r.fulfill({ status: 429, body: "slow down" }));
  await ctx.route("https://api.frankfurter.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(FX) }));
  await page.evaluate(() => addTileWidget("markets", 40, 150));
  await expect(page.locator(".mk-row")).toHaveCount(3);                                   // currencies only
  await expect(page.locator(".mk-sym").first()).toHaveText("EUR/USD");
  await page.evaluate(() => { marketCache.clear(); });
  await ctx.route("https://api.frankfurter.dev/**", (r) => r.fulfill({ status: 500, body: "" }));
  await page.evaluate(() => { state.icons.filter((i) => i.tileType === "markets").forEach((i) => i.tileProps.count = 5); render(); });
  await expect(page.locator(".t-markets .mk-list")).toContainText("unavailable");
});

test("the TradingView tile embeds the right TradingView script with the right settings, and refuses odd symbols", async ({ openApp }) => {
  const page = await openApp("laptop");
  await page.context().route("https://s3.tradingview.com/**", (r) => r.fulfill({ status: 200, contentType: "application/javascript",
    body: "(window.__tv = window.__tv || []).push({ src: document.currentScript.src, cfg: JSON.parse(document.currentScript.textContent) });" }));
  const embed = async (props) => { await page.evaluate((p) => { window.__tv = []; state.icons = state.icons.filter((i) => i.tileType !== "tvchart"); addTileWidget("tvchart", 40, 150, p); }, props); await expect.poll(() => page.evaluate(() => (window.__tv || []).length)).toBe(1); return page.evaluate(() => window.__tv[0]); };
  let e = await embed({ mode: "quotes" });
  expect(e.src).toBe("https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js");
  expect(e.cfg.symbolsGroups.map((g) => g.name)).toEqual(["Indices", "Commodities", "Forex", "Crypto", "Stocks"]);
  expect(e.cfg.symbolsGroups[1].symbols[0]).toEqual({ name: "OANDA:XAUUSD", displayName: "Gold" });
  e = await embed({ mode: "chart", symbol: "FX:EURUSD", custom: "" });
  expect(e.src).toContain("embed-widget-mini-symbol-overview.js"); expect(e.cfg.symbol).toBe("FX:EURUSD");
  e = await embed({ mode: "chart", symbol: "FX:EURUSD", custom: "nasdaq:amd" });
  expect(e.cfg.symbol).toBe("NASDAQ:AMD");                                               // your own symbol wins, tidied up
  e = await embed({ mode: "chart", symbol: "FX:EURUSD", custom: "javascript:alert(1)" });
  expect(e.cfg.symbol).toBe("FX:EURUSD");                                                 // anything odd is ignored
  e = await embed({ mode: "tape" });
  expect(e.src).toContain("embed-widget-ticker-tape.js"); expect(e.cfg.symbols.length).toBeGreaterThan(5);
  expect(e.cfg.symbols[0]).toHaveProperty("proName");
});

test("the Trader preset only uses things that exist, and fits its grid", async ({ openApp }) => {
  const page = await openApp("laptop");
  const r = await page.evaluate(() => {
    const p = BOARD_PRESETS.find((x) => x.id === "trader"); if (!p) return null;
    const cells = new Set(); let overlap = false, outside = false;
    p.tiles.forEach(([type, c, row, w, h]) => {
      if (!TILE_RENDER[type]) return;
      if (c + w > p.cols) outside = true;
      for (let x = c; x < c + w; x++) for (let y = row; y < row + h; y++) { const k = x + "," + y; if (cells.has(k)) overlap = true; cells.add(k); }
    });
    return { types: p.tiles.map((t) => t[0]), unknownTypes: p.tiles.filter((t) => !TILE_RENDER[t[0]]).map((t) => t[0]), missingApps: p.apps.filter((a) => !APP_CATALOG[a]), overlap, outside, appCount: p.apps.length,
             clocks: p.tiles.filter((t) => t[0] === "clock").map((t) => t[5].tz), mixFeed: (p.tiles.find((t) => t[0] === "headlines")[5]).feed };
  });
  expect(r).not.toBeNull();
  expect(r.unknownTypes).toEqual([]); expect(r.missingApps).toEqual([]);
  expect(r.overlap).toBe(false); expect(r.outside).toBe(false);
  expect(r.types).toEqual(expect.arrayContaining(["tvchart", "markets", "headlines", "clock", "todo", "note", "shelf"]));
  expect(r.clocks).toEqual(["America/New_York", "Europe/London", "Asia/Tokyo", "Australia/Sydney"]);
  expect(r.mixFeed).toBe("mix:markets");
  expect(r.appCount).toBeGreaterThanOrEqual(10);
});
