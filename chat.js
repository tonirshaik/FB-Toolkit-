(() => {
  if (window.__fbChatLoaded) return;
  window.__fbChatLoaded = true;

  const ROW_SEL = 'a[href*="/messages/t/"], a[href*="/messages/e2ee/t/"]';
  const OPT_RE = /more options|options for|menu|আরও|বিকল্প|মেনু/i;
  const DEL_LABELS = ["delete chat", "delete", "চ্যাট মুছুন", "চ্যাট ডিলিট করুন", "মুছুন", "মুছে ফেলুন", "ডিলিট"];
  const state = { running: false, done: 0, total: 0, found: 0, msg: "" };
  let stopFlag = false;
  let autoScroll = true;
  const skipped = new Set();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) =>
    (s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
  const parseEx = (s) => (s || "").split(",").map(norm).filter(Boolean);

  function rowName(a) {
    const s = a.querySelector('span[dir="auto"]');
    return ((s ? s.innerText : (a.innerText || "").split("\n")[0]) || "").trim();
  }

  function candidates(ex) {
    const seen = new Set();
    return [...document.querySelectorAll(ROW_SEL)].filter((a) => {
      const h = a.getAttribute("href");
      if (seen.has(h)) return false;
      seen.add(h);
      if (a.offsetParent === null || skipped.has(h)) return false;
      const n = norm(rowName(a));
      return n && !ex.includes(n);
    });
  }

  function hover(el) {
    ["pointerover", "pointerenter", "mouseover", "mouseenter", "mousemove"].forEach((t) =>
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }))
    );
  }

  function optBtn(a) {
    let el = a.parentElement;
    for (let i = 0; i < 8 && el; i++) {
      if (el.querySelectorAll(ROW_SEL).length > 1) break;
      const b = [...el.querySelectorAll('[role="button"], button')].find((x) =>
        OPT_RE.test(x.getAttribute("aria-label") || "")
      );
      if (b) return b;
      el = el.parentElement;
    }
    return null;
  }

  function findByText(root, labels, sel) {
    return [...root.querySelectorAll(sel)].find((e) => {
      const t = ((e.innerText || "").split("\n")[0] || "").trim().toLowerCase();
      return labels.includes(t) && e.offsetParent !== null;
    });
  }

  function esc() {
    const ev = { key: "Escape", keyCode: 27, bubbles: true };
    document.dispatchEvent(new KeyboardEvent("keydown", ev));
    if (document.activeElement) document.activeElement.dispatchEvent(new KeyboardEvent("keydown", ev));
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

  async function deleteOne(a) {
    const h = a.getAttribute("href");
    a.scrollIntoView({ block: "center" });
    let b = null;
    for (let i = 0; i < 4 && !b; i++) {
      hover(a);
      if (a.parentElement) hover(a.parentElement);
      await sleep(400);
      b = optBtn(a);
    }
    if (!b) return false;
    b.click();
    await sleep(700);
    const item = findByText(document, DEL_LABELS, '[role="menuitem"]');
    if (!item) { esc(); return false; }
    item.click();
    await sleep(900);
    const dl = [...document.querySelectorAll('[role="dialog"]')];
    const d = dl[dl.length - 1];
    if (!d) return false;
    const ok = findByText(d, DEL_LABELS, '[role="button"], button');
    if (!ok) { esc(); return false; }
    ok.click();
    await sleep(1500);
    return ![...document.querySelectorAll(ROW_SEL)].some((x) => x.getAttribute("href") === h);
  }

  async function run(limit, minS, maxS, scroll, exclude) {
    state.running = true;
    state.done = 0;
    state.total = limit;
    state.msg = "";
    stopFlag = false;
    autoScroll = scroll !== false;
    skipped.clear();
    const ex = parseEx(exclude);
    let empty = 0;
    let fails = 0;
    while (!stopFlag && state.done < limit) {
      const list = candidates(ex);
      state.found = list.length;
      if (list.length === 0) {
        empty++;
        if (empty > 4) { state.msg = "আর কোনো চ্যাট পাওয়া যায়নি"; break; }
        scrollAll();
        await sleep(2500);
        continue;
      }
      empty = 0;
      const a = list[0];
      const h = a.getAttribute("href");
      let ok = false;
      try { ok = await deleteOne(a); } catch (e) { ok = false; }
      if (ok) {
        state.done++;
        fails = 0;
      } else {
        skipped.add(h);
        fails++;
        if (fails >= 5) { state.msg = "৫ বার ধরে ডিলিট হয়নি, থামানো হয়েছে"; break; }
      }
      if (autoScroll && list.length < 5) scrollAll();
      await sleep((minS + Math.random() * (maxS - minS)) * 1000);
    }
    if (!state.msg) state.msg = stopFlag ? "থামানো হয়েছে" : "শেষ";
    state.running = false;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (m.type === "chat-status") {
      if (!state.running) state.found = candidates(parseEx(m.exclude)).length;
      reply({ ...state });
      return true;
    }
    if (m.type === "chat-start") {
      if (!state.running) run(m.limit, m.min, m.max, m.scroll, m.exclude);
      reply({ ok: true });
      return true;
    }
    if (m.type === "chat-stop") {
      stopFlag = true;
      reply({ ok: true });
      return true;
    }
  });
})();
