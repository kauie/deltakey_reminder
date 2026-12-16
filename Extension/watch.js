(() => {
  if (globalThis.watchingRenewal) return;
  globalThis.watchingRenewal = true;
  function check() {
    const text = document.body?.innerText || "";
    if (!/Successfully\s+whitelisted!/i.test(text)) return;
    const m = text.match(/you have\s+(?:(\d+)\s+hours?\s*(?:and\s*)?)?(?:(\d+)\s+minutes?\s+)?left\b/i);
    if (!m || (!m[1] && !m[2]) || Number(m[2]) >= 60) return;
    const minutes = Number(m[1] || 0)*60 + Number(m[2] || 0);
    if (minutes < 1 || minutes > 1440) return;
    observer.disconnect();
    chrome.runtime.sendMessage({minutes});
  }
  const observer = new MutationObserver(check);
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true});
  check();
})();
