(() => {
  if (window.__frcLoaded) return;
  window.__frcLoaded = true;

  const LABELS_DELETE = ["delete", "delete request", "মুছুন", "মুছে ফেলুন", "অনুরোধ মুছুন", "অনুরোধ মুছে ফেলুন"];
  const LABELS_CANCEL = ["cancel request", "অনুরোধ বাতিল করুন", "অনুরোধ বাতিল"];
  let activeLabels = LABELS_CANCEL;
  const state = { running: false, done: 0, total: 0, found: 0, msg: "" };
  let stopFlag = false;
  const clicked = new WeakSet();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function findButtons() {
    return [...document.querySelectorAll('[role="button"]')].filter((b) => {
      const t = (b.innerText || "").trim().toLowerCase();
      return activeLabels.includes(t) && b.offsetParent !== null && !clicked.has(b);
    });
  }

  let autoScroll = true;
  function scrollAll() {
    window.scrollTo(0, document.body.scrollHeight);
    document.querySelectorAll("*").forEach((e) => {
      if (e.scrollHeight > e.clientHeight + 20) {
        const o = getComputedStyle(e).overflowY;
        if (o === "auto" || o === "scroll" || o === "overlay") e.scrollTop = e.scrollHeight;
      }
    });
  }

  async function run(limit, minS, maxS, mode, scroll) {
    autoScroll = scroll !== false;
    activeLabels = mode === "sent" ? LABELS_CANCEL : LABELS_DELETE;
    state.running = true;
    state.done = 0;
    state.total = limit;
    state.msg = "";
    stopFlag = false;
    let emptyTries = 0;
    while (!stopFlag && state.done < limit) {
      const list = findButtons();
      state.found = list.length;
      if (list.length === 0) {
        emptyTries++;
        if (emptyTries > 4) {
          state.msg = "আর কোনো রিকুয়েস্ট পাওয়া যায়নি";
          break;
        }
        scrollAll();
        document.querySelectorAll('[role="dialog"] *').forEach((e) => {
          if (e.scrollHeight > e.clientHeight + 20) e.scrollTop = e.scrollHeight;
        });
        await sleep(2500);
        continue;
      }
      emptyTries = 0;
      const btn = list[0];
      clicked.add(btn);
      btn.click();
      state.done++;
      if (autoScroll) scrollAll();
      await sleep((minS + Math.random() * (maxS - minS)) * 1000);
    }
    if (!state.msg) state.msg = stopFlag ? "থামানো হয়েছে" : "শেষ";
    state.running = false;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (m.type === "status") {
      if (!state.running) {
        if (m.mode) activeLabels = m.mode === "sent" ? LABELS_CANCEL : LABELS_DELETE;
        state.found = findButtons().length;
      }
      reply({ ...state });
    } else if (m.type === "start") {
      if (!state.running) run(m.limit, m.min, m.max, m.mode, m.scroll);
      reply({ ok: true });
    } else if (m.type === "stop") {
      stopFlag = true;
      reply({ ok: true });
    }
    return true;
  });
})();
