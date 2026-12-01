(() => {
  if (window.__fbAddLoaded) return;
  window.__fbAddLoaded = true;

  const ADD_LABELS = ["add friend", "বন্ধু যোগ করুন", "বন্ধু যুক্ত করুন", "বন্ধু হিসেবে যোগ করুন", "বন্ধু হিসেবে যুক্ত করুন", "ফ্রেন্ড যোগ করুন"];
  const MUTUAL_RE = /(\d[\d,]*)\s*(?:টি|জন|টা|other|others)?\s*(?:mutual|মিউচুয়াল|মিউচ্যুয়াল|মিউচুয়েল|মিউচ্যুয়েল)/i;
  const BLOCK_RE = /temporarily|blocked|limit|restrict|try again later|সাময়িক|সীমা|ব্লক|পরে আবার/i;
  const BTN = '[role="button"], button';
  const state = { running: false, done: 0, total: 0, found: 0, msg: "" };
  let stopFlag = false;
  const tried = new WeakSet();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const firstLine = (e) => ((e.innerText || "").split("\n")[0] || "").trim().toLowerCase();
  const isAdd = (e) => ADD_LABELS.includes(firstLine(e));
  const norm = (s) => (s || "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));
  const countAdd = (e) => [...e.querySelectorAll(BTN)].filter(isAdd).length;

  function mutualOf(btn) {
    let e = btn.parentElement;
    for (let i = 0; i < 12 && e && e !== document.body; i++) {
      if (countAdd(e) > 1) return null;
      const m = norm(e.innerText).match(MUTUAL_RE);
      if (m) return parseInt(m[1].replace(/,/g, ""), 10) || 0;
      e = e.parentElement;
    }
    return null;
  }

  function candidates(min) {
    return [...document.querySelectorAll(BTN)].filter((b) => {
      if (tried.has(b) || b.offsetParent === null || !isAdd(b)) return false;
      const n = mutualOf(b);
      return n !== null && n >= min;
    });
  }

  function scrollAll() {
    window.scrollTo(0, document.body.scrollHeight);
    document.querySelectorAll("*").forEach((e) => {
      if (e.scrollHeight > e.clientHeight + 20) {
        const o = getComputedStyle(e).overflowY;
        if (o === "auto" || o === "scroll" || o === "overlay") e.scrollTop = e.scrollHeight;
      }
    });
  }

  async function run(limit, minS, maxS, scroll, minMutual) {
    state.running = true;
    state.done = 0;
    state.total = limit;
    state.msg = "";
    stopFlag = false;
    const min = parseInt(minMutual, 10) || 200;
    let empty = 0;
    while (!stopFlag && state.done < limit) {
      const list = candidates(min);
      state.found = list.length;
      if (list.length === 0) {
        empty++;
        if (scroll === false || empty > 4) { state.msg = "No more matching people found"; break; }
        scrollAll();
        await sleep(2500);
        continue;
      }
      empty = 0;
      const btn = list[0];
      tried.add(btn);
      btn.scrollIntoView({ block: "center" });
      await sleep(300);
      btn.click();
      state.done++;
      await sleep(900);
      const dl = [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.offsetParent !== null);
      if (dl.length && BLOCK_RE.test(dl[dl.length - 1].innerText || "")) {
        state.msg = "Facebook showed a warning, stopped";
        break;
      }
      if (scroll !== false && list.length < 3) scrollAll();
      await sleep((minS + Math.random() * (maxS - minS)) * 1000);
    }
    if (!state.msg) state.msg = stopFlag ? "Stopped" : "Done";
    state.running = false;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (m.type === "add-status") {
      if (!state.running) state.found = candidates(parseInt(m.minMutual, 10) || 200).length;
      reply({ ...state });
      return true;
    }
    if (m.type === "add-start") {
      if (!state.running) run(m.limit, m.min, m.max, m.scroll, m.minMutual);
      reply({ ok: true });
      return true;
    }
    if (m.type === "add-stop") {
      stopFlag = true;
      reply({ ok: true });
      return true;
    }
  });
})();
