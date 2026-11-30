"use strict";
/* Toolbar popup: shows the current page's name and address, and files it on confirm. */
(function(){
  const t = document.getElementById("t"), u = document.getElementById("u"), add = document.getElementById("add"),
        open = document.getElementById("open"), msg = document.getElementById("msg");
  const say = (text, err)=>{ msg.textContent = text; msg.className = err ? "err" : ""; };

  extApi.tabs.query({ active: true, currentWindow: true }).then(tabs=>{
    const tab = tabs && tabs[0];
    t.value = (tab && tab.title) || "";
    u.value = (tab && tab.url) || "";
    if(!extCleanLink(u.value, "")){ say("This kind of page can't be added. Open a normal web page first.", true); add.disabled = true; }
    else add.focus();
  }).catch(()=>{ say("Couldn't read this tab.", true); add.disabled = true; });

  add.addEventListener("click", async ()=>{
    const link = extCleanLink(u.value, t.value);
    if(!link){ say("Enter a web address that starts with http:// or https://", true); u.focus(); return; }
    add.disabled = true;
    try{
      await extInboxAdd(link);
      say("Added. It is in on369 now, or the next time you open a new tab.");
      add.textContent = "Added";
    }catch(e){ say("Couldn't save. Please try again.", true); add.disabled = false; }
  });
  open.addEventListener("click", ()=>{ extApi.tabs.create({}).then(()=> window.close()); });   // a new tab is on369
  document.addEventListener("keydown", e=>{ if(e.key === "Enter" && !add.disabled && document.activeElement !== open) add.click(); });
})();
