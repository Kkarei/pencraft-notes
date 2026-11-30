#!/usr/bin/env node
"use strict";
/* Builds the on369 extension from the website's own files. No dependencies; Node 18+.
     node extension/build.js            -> dist/chrome and dist/firefox (+ .zip each)
     node extension/build.js chrome     -> only the Chrome/Edge/Chromium package
     node extension/build.js firefox    -> only the Firefox package
   The website files are COPIED at build time (never edited); the only changes are made to the copy of index.html. */
const fs = require("fs"), path = require("path"), zlib = require("zlib");

const EXT = __dirname, ROOT = path.resolve(EXT, "..");
const OUT = process.env.ON369_EXT_OUT ? path.resolve(process.env.ON369_EXT_OUT) : path.join(EXT, "dist");
const COPY_DIRS = ["css", "js", "icons", "wallpapers"];               // the website's own folders, copied as they are
const FIREFOX_ID = "on369@on369.app";                                  // TODO: replace with your own add-on id before submitting to AMO

function rmrf(p){ fs.rmSync(p, { recursive: true, force: true }); }
function copyDir(src, dst){ fs.cpSync(src, dst, { recursive: true }); }

// index.html for the extension: no manifest/PWA tags, no inline script (extension pages forbid it), plus the two extension scripts.
function makeIndex(){
  let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const before = html;
  html = html.replace(/<link rel="manifest"[^>]*>\s*/g, "");
  html = html.replace(/<link rel="apple-touch-icon"[^>]*>\s*/g, "");
  // remove every inline <script> (no src attribute): today only the service-worker registration
  html = html.replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>\s*/g, "");
  if(/<script(?![^>]*\bsrc=)/.test(html)) throw new Error("index.html still has an inline script");
  if(html === before) throw new Error("index.html was not changed; the build patterns no longer match");
  const inject = '<script src="shared-queue.js"></script>\n<script src="ext/ext-bridge.js"></script>\n<script src="ext/ext-hosts.js"></script>\n';
  if(!html.includes("</body>")) throw new Error("index.html has no </body>");
  return html.replace("</body>", inject + "</body>");
}

function makeManifest(browser){
  const m = JSON.parse(fs.readFileSync(path.join(EXT, "manifest.base.json"), "utf8"));
  if(browser === "chrome"){
    m.background = { service_worker: "background.js" };
  }else{
    m.background = { scripts: ["shared-queue.js", "background.js"] };
    m.browser_specific_settings = { gecko: { id: FIREFOX_ID, strict_min_version: "128.0",
      data_collection_permissions: { required: ["none"] } } };
    // Firefox lists optional site access under optional_permissions.
    m.optional_permissions = m.optional_host_permissions; delete m.optional_host_permissions;
  }
  if(process.env.ON369_EXT_TEST_GRANT_HOSTS){                          // TEST BUILDS ONLY: browsers can't click a permission prompt for us
    const key = browser === "chrome" ? "optional_host_permissions" : "optional_permissions";
    m.host_permissions = m[key]; delete m[key];
  }
  return m;
}

// Minimal zip writer (deflate) so the build needs no `zip` program.
function crc32(buf){ let c, crc = ~0; for(let i = 0; i < buf.length; i++){ c = (crc ^ buf[i]) & 0xff; for(let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function listFiles(dir, base = dir){ return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? listFiles(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join("/")]).sort(); }
function zipDir(dir, zipPath){
  const parts = [], central = []; let offset = 0;
  for(const name of listFiles(dir)){
    const data = fs.readFileSync(path.join(dir, name)), comp = zlib.deflateRawSync(data), nb = Buffer.from(name), crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt16LE(0, 10); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    parts.push(h, nb, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt16LE(0, 12); c.writeUInt16LE(0x21, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nb); offset += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); const n = central.length / 2;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(zipPath, Buffer.concat([...parts, cd, end]));
}

function build(browser){
  const dir = path.join(OUT, "bundled-" + browser);
  rmrf(dir); fs.mkdirSync(dir, { recursive: true });
  COPY_DIRS.forEach(d => copyDir(path.join(ROOT, d), path.join(dir, d)));
  copyDir(path.join(EXT, "icons"), path.join(dir, "icons"));            // 16/32/48/128 toolbar + store icons (added beside the website's icons)
  copyDir(path.join(EXT, "src", "popup"), path.join(dir, "popup"));
  copyDir(path.join(EXT, "src", "ext"), path.join(dir, "ext"));
  for(const f of ["background.js", "shared-queue.js"]) fs.copyFileSync(path.join(EXT, "src", f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, "index.html"), makeIndex());
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(makeManifest(browser), null, 2) + "\n");
  const zip = path.join(OUT, "on369-bundled-" + browser + ".zip");
  zipDir(dir, zip);
  console.log("built bundled " + browser + ": " + path.relative(process.cwd(), dir) + "  +  " + path.relative(process.cwd(), zip) + " (" + (fs.statSync(zip).size / 1048576).toFixed(1) + " MB)");
}

// ONLINE (default): a light companion to the website. No new-tab override, no bundled app, no stored data.
// It opens https://on369.top (or ON369_SITE) and its Add bookmark form. Needs only activeTab + contextMenus.
function buildOnline(browser){
  const site = (process.env.ON369_SITE || "https://on369.top").replace(/\/+$/, "");
  if(!/^https?:\/\/[^\s"]+$/.test(site)) throw new Error("ON369_SITE must be an http(s) address");
  const dir = path.join(OUT, browser);
  rmrf(dir); fs.mkdirSync(dir, { recursive: true });
  copyDir(path.join(EXT, "icons"), path.join(dir, "icons"));
  copyDir(path.join(EXT, "src", "online", "popup"), path.join(dir, "popup"));
  fs.copyFileSync(path.join(EXT, "src", "online", "background.js"), path.join(dir, "background.js"));
  fs.copyFileSync(path.join(EXT, "src", "online", "content.js"), path.join(dir, "content.js"));
  fs.writeFileSync(path.join(dir, "shared.js"), fs.readFileSync(path.join(EXT, "src", "online", "shared.js"), "utf8").replace("__ON369_SITE__", site));
  const m = makeManifest(browser);
  delete m.chrome_url_overrides; delete m.optional_host_permissions; delete m.optional_permissions; delete m.host_permissions;
  m.permissions = ["activeTab", "contextMenus", "storage"];                   // storage: only holds a group for a few seconds while on369 opens
  m.optional_permissions = ["tabs"];                                          // asked only when you press "Save open tabs as a group"
  if(process.env.ON369_EXT_TEST_GRANT_HOSTS){ m.permissions.push("tabs"); delete m.optional_permissions; }   // TEST BUILDS ONLY
  // the content script runs ONLY on the on369 website (port numbers are not part of a match pattern)
  const su = new URL(site); m.content_scripts = [{ matches: [su.protocol + "//" + su.hostname + "/*"], js: ["content.js"], run_at: "document_start" }];
  m.description = "Add the page you are on to your on369 home screen, and open on369, from the toolbar or the right-click menu.";
  m.action.default_title = "on369";
  if(browser === "firefox") m.background = { scripts: ["shared.js", "background.js"] };
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(m, null, 2) + "\n");
  const zip = path.join(OUT, "on369-" + browser + ".zip");
  zipDir(dir, zip);
  console.log("built online " + browser + " (site " + site + "): " + path.relative(process.cwd(), dir) + "  +  " + path.relative(process.cwd(), zip) + " (" + (fs.statSync(zip).size / 1024).toFixed(0) + " KB)");
}

const args = process.argv.slice(2), bundled = args.includes("--bundled"), want = args.find(a=> !a.startsWith("--")) || "all";
if(!["all", "chrome", "edge", "firefox"].includes(want)){ console.error("usage: node extension/build.js [chrome|edge|firefox|all] [--bundled]"); process.exit(1); }
if(want === "all" || want === "chrome" || want === "edge") (bundled ? build : buildOnline)("chrome");   // Edge and other Chromium browsers use the Chrome package
if(want === "all" || want === "firefox") (bundled ? build : buildOnline)("firefox");
