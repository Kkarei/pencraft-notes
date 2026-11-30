"use strict";

/* ============ FONTS AND FONT SIZE ============
   Settings → Look → Font / Font size. The chosen font applies everywhere, including icon names.
   System fonts cost nothing. The others are loaded from Google Fonts or Fontshare ONLY when you pick them (nothing is
   requested for a font you don't use), and a normal system font is used until they arrive, so the page never goes blank.
   (FontSpace and Mixfont are download sites without a hosting service, so their fonts can't be linked from here.) */
const FONT_CHOICES = [
  // id, label, group, CSS stack, source (null = already on the device)
  { id:"default",   label:"Default (system)",   group:"System",  stack:'-apple-system, "Segoe UI", ui-sans-serif, system-ui, sans-serif' },
  { id:"georgia",   label:"Georgia",            group:"System",  stack:'Georgia, "Times New Roman", serif' },
  { id:"mono",      label:"Monospace",          group:"System",  stack:'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace' },
  { id:"inter",     label:"Inter",              group:"Clean sans-serif", stack:'"Inter", system-ui, sans-serif',            g:"Inter:wght@400;500;600;700" },
  { id:"roboto",    label:"Roboto",             group:"Clean sans-serif", stack:'"Roboto", system-ui, sans-serif',           g:"Roboto:wght@400;500;700" },
  { id:"opensans",  label:"Open Sans",          group:"Clean sans-serif", stack:'"Open Sans", system-ui, sans-serif',        g:"Open+Sans:wght@400;600;700" },
  { id:"lato",      label:"Lato",               group:"Clean sans-serif", stack:'"Lato", system-ui, sans-serif',             g:"Lato:wght@400;700" },
  { id:"dmsans",    label:"DM Sans",            group:"Clean sans-serif", stack:'"DM Sans", system-ui, sans-serif',          g:"DM+Sans:wght@400;500;700" },
  { id:"worksans",  label:"Work Sans",          group:"Clean sans-serif", stack:'"Work Sans", system-ui, sans-serif',        g:"Work+Sans:wght@400;500;700" },
  { id:"satoshi",   label:"Satoshi",            group:"Clean sans-serif", stack:'"Satoshi", system-ui, sans-serif',          f:"satoshi@400,500,700" },
  { id:"generalsans",label:"General Sans",      group:"Clean sans-serif", stack:'"General Sans", system-ui, sans-serif',    f:"general-sans@400,500,600" },
  { id:"switzer",   label:"Switzer",            group:"Clean sans-serif", stack:'"Switzer", system-ui, sans-serif',          f:"switzer@400,500,700" },
  { id:"poppins",   label:"Poppins",            group:"Rounded & friendly", stack:'"Poppins", system-ui, sans-serif',        g:"Poppins:wght@400;500;600" },
  { id:"nunito",    label:"Nunito",             group:"Rounded & friendly", stack:'"Nunito", system-ui, sans-serif',         g:"Nunito:wght@400;600;700" },
  { id:"quicksand", label:"Quicksand",          group:"Rounded & friendly", stack:'"Quicksand", system-ui, sans-serif',      g:"Quicksand:wght@400;500;700" },
  { id:"comfortaa", label:"Comfortaa",          group:"Rounded & friendly", stack:'"Comfortaa", system-ui, sans-serif',      g:"Comfortaa:wght@400;500;700" },
  { id:"lexend",    label:"Lexend (easy to read)", group:"Easy to read", stack:'"Lexend", system-ui, sans-serif',            g:"Lexend:wght@400;500;600" },
  { id:"atkinson",  label:"Atkinson Hyperlegible", group:"Easy to read", stack:'"Atkinson Hyperlegible", system-ui, sans-serif', g:"Atkinson+Hyperlegible:wght@400;700" },
  { id:"montserrat",label:"Montserrat",         group:"Bold & modern", stack:'"Montserrat", system-ui, sans-serif',          g:"Montserrat:wght@400;500;600;700" },
  { id:"space",     label:"Space Grotesk",      group:"Bold & modern", stack:'"Space Grotesk", system-ui, sans-serif',       g:"Space+Grotesk:wght@400;500;700" },
  { id:"clash",     label:"Clash Display",      group:"Bold & modern", stack:'"Clash Display", system-ui, sans-serif',       f:"clash-display@400,500,600" },
  { id:"merriweather",label:"Merriweather",     group:"Serif", stack:'"Merriweather", Georgia, serif',                       g:"Merriweather:wght@400;700" },
  { id:"lora",      label:"Lora",               group:"Serif", stack:'"Lora", Georgia, serif',                               g:"Lora:wght@400;500;700" },
  { id:"playfair",  label:"Playfair Display",   group:"Serif", stack:'"Playfair Display", Georgia, serif',                   g:"Playfair+Display:wght@400;600;700" },
  { id:"jetbrains", label:"JetBrains Mono",     group:"Code", stack:'"JetBrains Mono", ui-monospace, monospace',             g:"JetBrains+Mono:wght@400;500;700" },
  { id:"firacode",  label:"Fira Code",          group:"Code", stack:'"Fira Code", ui-monospace, monospace',                  g:"Fira+Code:wght@400;500;700" },
  { id:"caveat",    label:"Caveat (handwriting)", group:"Fun", stack:'"Caveat", "Comic Sans MS", cursive',                    g:"Caveat:wght@400;600;700" },
  { id:"pacifico",  label:"Pacifico (script)",  group:"Fun", stack:'"Pacifico", cursive',                                    g:"Pacifico" },
  { id:"pressstart",label:"Press Start 2P (retro)", group:"Fun", stack:'"Press Start 2P", monospace',                       g:"Press+Start+2P" }
];
const FONT_SCALE_MIN = 0.7, FONT_SCALE_MAX = 1.5;

function fontChoice(id){ return FONT_CHOICES.find(f=> f.id === id) || FONT_CHOICES[0]; }
function fontSourceUrl(f){
  if(f.g) return "https://fonts.googleapis.com/css2?family=" + f.g + "&display=swap";
  if(f.f) return "https://api.fontshare.com/v2/css?f[]=" + f.f + "&display=swap";
  return null;
}

// Puts the chosen font and size on the page. Safe to call any time (and with unknown ids from an old backup).
function applyFont(){
  const f = fontChoice(state.fontFamily), root = document.documentElement;
  const url = fontSourceUrl(f);
  if(url && !document.getElementById("fontLink-" + f.id)){
    const link = document.createElement("link");
    link.id = "fontLink-" + f.id; link.rel = "stylesheet"; link.href = url;
    document.head.appendChild(link);
  }
  root.style.setProperty("--font-body", f.stack);
  root.style.setProperty("--font-display", f.stack);
  const s = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Number(state.fontScale) || 1));
  root.style.setProperty("--fs", String(s));
  root.dataset.font = f.id;
  const sel = document.getElementById("fontSelect"), rd = document.getElementById("fontSizeReadout"), rg = document.getElementById("fontSizeRange"), pv = document.getElementById("fontPreview");
  if(sel) sel.value = f.id;
  if(rd) rd.textContent = Math.round(s * 100) + "%";
  if(rg) rg.value = Math.round(s * 100);
  if(pv){ pv.style.fontFamily = f.stack; }
}

function setFontFamily(id){ state.fontFamily = fontChoice(id).id; applyFont(); save(); }
function setFontScale(v){
  state.fontScale = Math.round(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, v)) * 100) / 100;
  applyFont(); save();
}

/* Runs once at startup (see main.js). */
function initUiFonts(){
  const sel = document.getElementById("fontSelect");
  if(!sel) return;
  const groups = {};
  FONT_CHOICES.forEach(f=>{
    let og = groups[f.group];
    if(!og){ og = groups[f.group] = document.createElement("optgroup"); og.label = f.group; sel.appendChild(og); }
    const o = document.createElement("option"); o.value = f.id; o.textContent = f.label; og.appendChild(o);
  });
  sel.addEventListener("change", ()=> setFontFamily(sel.value));
  document.getElementById("fontSizeDown").addEventListener("click", ()=> setFontScale((state.fontScale || 1) - 0.05));
  document.getElementById("fontSizeUp").addEventListener("click", ()=> setFontScale((state.fontScale || 1) + 0.05));
  document.getElementById("fontSizeRange").addEventListener("input", (e)=> setFontScale(Number(e.target.value) / 100));
  applyFont();
}
