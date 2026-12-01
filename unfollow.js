(() => {
  if (window.__fbUnfLoaded) return;
  window.__fbUnfLoaded = true;

  const OPT_RE = /more|options|menu|আরও|আরো|বিকল্প|মেনু/i;
  const UNF_BN = ["আনফলো", "ফলো করা বন্ধ"];
  const CONFIRM = ["unfollow", "confirm", "ok", "আনফলো", "আনফলো করুন", "নিশ্চিত করুন", "ঠিক আছে"];
  const BLOCK_RE = /temporarily|blocked|limit|restrict|try again later|সাময়িক|সীমা|ব্লক|পরে আবার/i;
  const BTN = '[role="button"], button';
  const state = { running: false, done: 0, total: 0, found: 0, msg: "" };
  let stopFlag = false;
  let lastLabels = "";
  const tried = new WeakSet();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (e) => e.offsetParent !== null;
  const firstLine = (e) => ((e.innerText || "").split("\n")[0] || "").trim().toLowerCase();
  const norm = (s) =>
    (s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
  const parseNames = (s) => (s || "").split(",").map(norm).filter(Boolean);

  const isUnf = (e) => {
    const t = firstLine(e);
    if (/unfriend|আনফ্রেন্ড/.test(t)) return false;
    return t.startsWith("unfollow") || UNF_BN.some((k) => t.includes(k));
  };

  function hover(el) {
    const q = el.getBoundingClientRect();
    ["pointerover", "pointerenter", "mouseover", "mouseenter", "mousemove"].forEach((t) =>
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window, clientX: q.left + q.width / 2, clientY: q.top + q.height / 2 }))
    );
  }

  async function waitFor(fn, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      let v = null;
      try { v = fn(); } catch (e) { v = null; }
      if (v) return v;
      await sleep(80);
    }
    return null;
  }

  function esc() {
    const dl0 = [...document.querySelectorAll('[role="dialog"]')];
    const d0 = dl0[dl0.length - 1];
    if (d0) {
      const c0 = [...d0.querySelectorAll(BTN)].find((e) =>
        ["cancel", "বাতিল", "বাতিল করুন", "close", "বন্ধ করুন"].includes(firstLine(e))
      );
      if (c0) c0.click();
    }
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

  function optButtons() {
    const rt = document.querySelector('[role="main"]') || document;
    return [...rt.querySelectorAll('[role="button"][aria-label], button[aria-label]')].filter((b) => {
      if (!visible(b)) return false;
      const q = b.getBoundingClientRect();
      return q.width <= 80 && q.height <= 80 && OPT_RE.test(b.getAttribute("aria-label") || "");
    });
  }

  function rowOf(b, all) {
    let row = null;
    let e = b.parentElement;
    for (let i = 0; i < 10 && e && e !== document.body; i++) {
      if (all.filter((x) => e.contains(x)).length !== 1) break;
      row = e;
      e = e.parentElement;
    }
    return row;
  }

  function hasAvatar(row) {
    return [...row.querySelectorAll("img, svg, image")].some((x) => {
      const q = x.getBoundingClientRect();
      return q.width >= 40 && q.height >= 40;
    });
  }

  function rowName(row) {
    const s = row.querySelector('span[dir="auto"]');
    return ((s ? s.innerText : (row.innerText || "").split("\n")[0]) || "").trim();
  }

  function candidates(names) {
    const all = optButtons();
    return all
      .map((b) => ({ b, row: rowOf(b, all) }))
      .filter((o) => o.row && !tried.has(o.b) && hasAvatar(o.row))
      .map((o) => ({ ...o, name: rowName(o.row) }))
      .filter((o) => o.name && (!names.length || names.includes(norm(o.name))))
      .sort((x, y) => x.b.getBoundingClientRect().top - y.b.getBoundingClientRect().top);
  }

  async function unfollowOne(o) {
    tried.add(o.b);
    o.row.scrollIntoView({ block: "center" });
    await sleep(300);
    let p = o.row;
    for (let k = 0; k < 4 && p; k++) { hover(p); p = p.parentElement; }
    await sleep(200);
    o.b.click();
    const items = await waitFor(() => {
      const l = [...document.querySelectorAll('[role="menuitem"]')].filter(visible);
      return l.length ? l : null;
    }, 1800);
    if (!items) { esc(); return "fail"; }
    const item = items.find(isUnf);
    if (!item) { lastLabels = "Menu: " + items.map(firstLine).join(" | "); esc(); return "fail"; }
    item.click();
    await sleep(900);
    const dl = [...document.querySelectorAll('[role="dialog"]')].filter(visible);
    if (dl.length) {
      const d = dl[dl.length - 1];
      if (BLOCK_RE.test(d.innerText || "")) { esc(); return "blocked"; }
      const ok = [...d.querySelectorAll(BTN)].filter((e) => visible(e) && CONFIRM.includes(firstLine(e)));
      if (ok.length) { ok[ok.length - 1].click(); await sleep(700); }
      else { esc(); }
    }
    return "ok";
  }

  async function run(limit, minS, maxS, scroll, namesStr) {
    state.running = true;
    state.done = 0;
    state.total = limit;
    state.msg = "";
    stopFlag = false;
    const names = parseNames(namesStr);
    esc();
    let empty = 0;
    let fails = 0;
    while (!stopFlag && state.done < limit) {
      const list = candidates(names);
      state.found = list.length;
      if (list.length === 0) {
        empty++;
        if (scroll === false || empty > 4) {
          state.msg = optButtons().length === 0 ? "Menu button not found on this page" : "No more matching people found";
          break;
        }
        scrollAll();
        await sleep(2500);
        continue;
      }
      empty = 0;
      let r = "fail";
      try { r = await unfollowOne(list[0]); } catch (e) { r = "fail"; }
      if (r === "blocked") { state.msg = "Facebook showed a warning, stopped"; break; }
      if (r === "ok") {
        state.done++;
        fails = 0;
      } else {
        fails++;
        if (fails >= 5) { state.msg = "Unfollow failed 5 times. " + lastLabels; break; }
        await sleep(800);
      }
      if (scroll !== false && list.length < 4) scrollAll();
      await sleep((minS + Math.random() * (maxS - minS)) * 1000);
    }
    if (!state.msg) state.msg = stopFlag ? "Stopped" : "Done";
    state.running = false;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (m.type === "unf-status") {
      if (!state.running) state.found = candidates(parseNames(m.names)).length;
      reply({ ...state });
      return true;
    }
    if (m.type === "unf-start") {
      if (!state.running) run(m.limit, m.min, m.max, m.scroll, m.names);
      reply({ ok: true });
      return true;
    }
    if (m.type === "unf-stop") {
      stopFlag = true;
      reply({ ok: true });
      return true;
    }
  });
})();
