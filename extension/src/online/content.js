"use strict";
/* Runs only on the on369 website (see the manifest). It is the go-between for the page and the extension:
   - the page asks it to open a tab group  -> it passes the list to the extension, which opens the tabs;
   - the extension has a group to save      -> it hands it to the page, which shows its "New tab group" window.
   It only listens to messages from the page itself, and marks the page so on369 knows the extension is installed. */
(function(){
  const api = globalThis.browser || globalThis.chrome;
  document.documentElement.setAttribute("data-on369-ext", "1");
  window.addEventListener("message", (e)=>{
    if(e.source !== window || e.origin !== location.origin) return;
    const d = e.data;
    if(!d || d.source !== "on369-page") return;
    if(d.type === "open-group" && Array.isArray(d.urls)) api.runtime.sendMessage({ type:"open-group", urls: d.urls.slice(0, 40) }).catch(()=>{});
    if(d.type === "ready"){
      api.runtime.sendMessage({ type:"hello" }).then(r=>{
        if(r && r.group) window.postMessage({ source:"on369-ext", type:"save-group", group: r.group }, location.origin);
      }).catch(()=>{});
    }
  });
})();
