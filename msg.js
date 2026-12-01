(() => {
  if (window.__fbMsgLoaded) return;
  window.__fbMsgLoaded = true;

  const MORE_RE = /^(more|more options|আরও|আরো|আরও বিকল্প)$/i;
  const REMOVE_ITEMS = ["remove", "remove message", "মুছুন", "সরান", "সরিয়ে ফেলুন", "রিমুভ"];
  const UNSEND_ITEMS = ["unsend", "unsend message", "আনসেন্ড", "আনসেন্ড করুন"];
  const CONFIRM = ["remove", "unsend", "delete", "মুছুন", "সরান", "আনসেন্ড", "আনসেন্ড করুন", "ডিলিট", "মুছে ফেলুন", "রিমুভ"];
  const KEYS_REMOVE = ["remove for you", "আপনার জন্য", "আপনার কাছ থেকে"];
  const KEYS_UNSEND = ["unsend for everyone", "everyone", "সবার জন্য", "সবার"];
  const state = { running: false, done: 0, total: 0, found: 0, msg: "" };
  let stopFlag = false;
  let autoScroll = true;
  let how = "remove";
  const tried = new WeakSet();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = () => document.querySelector('[role="main"]') || document;
  const visible = (e) => e.offsetParent !== null;
  const firstLine = (e) => ((e.innerText || "").split("\n")[0] || "").trim().toLowerCase();

  function candidates() {
    return [...root().querySelectorAll('[role="row"]')].filter((r) => {
      if (tried.has(r) || r.offsetParent === null) return false;
      if (r.querySelector('a[href*="/t/"]')) return false;
      return (r.innerText || "").trim().length > 0 || !!r.querySelector("img, video");
    });
  }

  function hover(el) {
    ["pointerover", "pointerenter", "mouseover", "mouseenter", "mousemove"].forEach((t) =>
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }))
    );
  }

  function moreBtn(row) {
    let el = row;
    for (let i = 0; i < 4 && el; i++) {
      const b = [...el.querySelectorAll('[role="button"], button, [aria-label]')].find((x) =>
        MORE_RE.test((x.getAttribute("aria-label") || "").trim())
      );
      if (b) return b;
      el = el.parentElement;
      if (el && el.querySelectorAll('[role="row"]').length > 1) break;
    }
    return null;
  }

  function esc() {
    const ev = { key: "Escape", keyCode: 27, bubbles: true };
    document.dispatchEvent(new KeyboardEvent("keydown", ev));
    if (document.activeElement) document.activeElement.dispatchEvent(new KeyboardEvent("keydown", ev));
  }

  function scrollUp() {
    root().querySelectorAll("*").forEach((e) => {
      if (e.scrollHeight > e.clientHeight + 20) {
        const o = getComputedStyle(e).overflowY;
        if (o === "auto" || o === "scroll" || o === "overlay") e.scrollTop = 0;
      }
    });
  }

  const radioText = (r) => ((r.closest("label") || r.parentElement || r).innerText || "").toLowerCase();

  async function deleteOne(row) {
    tried.add(row);
    row.scrollIntoView({ block: "center" });
    let b = null;
    for (let i = 0; i < 3 && !b; i++) {
      hover(row);
      [...row.querySelectorAll("div")].slice(0, 6).forEach(hover);
      await sleep(400);
      b = moreBtn(row);
    }
    if (!b) return "skip";
    b.click();
    await sleep(700);

    const items = [...document.querySelectorAll('[role="menuitem"]')].filter(visible);
    const pick = (labels) => items.find((e) => labels.includes(firstLine(e)));
    const rem = pick(REMOVE_ITEMS);
    const uns = pick(UNSEND_ITEMS);
    let item;
    let viaUnsend = false;
    if (how === "unsend") {
      item = uns || rem;
      viaUnsend = !!uns;
    } else {
      item = rem || uns;
      viaUnsend = !rem && !!uns;
    }
    if (!item) { esc(); return "fail"; }
    item.click();
    await sleep(900);

    const dl = [...document.querySelectorAll('[role="dialog"]')];
    const d = dl[dl.length - 1];
    if (!d) return "fail";

    const radios = [...d.querySelectorAll('[role="radio"], input[type="radio"]')];
    if (radios.length) {
      const want = how === "unsend" ? KEYS_UNSEND : KEYS_REMOVE;
      const other = how === "unsend" ? KEYS_REMOVE : KEYS_UNSEND;
      const target = radios.find((r) => {
        const t = radioText(r);
        return want.some((k) => t.includes(k)) && !other.some((k) => t.includes(k));
      });
      if (!target) { esc(); return how === "unsend" ? "skip" : "fail"; }
      (target.closest("label") || target).click();
      await sleep(300);
    } else {
      if (how === "unsend" && !viaUnsend) { esc(); return "skip"; }
      if (how === "remove" && viaUnsend) { esc(); return "fail"; }
    }

    const btns = [...d.querySelectorAll('[role="button"], button')].filter(
      (e) => visible(e) && CONFIRM.includes(firstLine(e))
    );
    const ok = btns[btns.length - 1];
    if (!ok) { esc(); return "fail"; }
    ok.click();
    await sleep(1500);
    if (document.contains(d)) { esc(); return "fail"; }
    return "ok";
  }

  async function run(limit, minS, maxS, scroll, howArg) {
    state.running = true;
    state.done = 0;
    state.total = limit;
    state.msg = "";
    stopFlag = false;
    autoScroll = scroll !== false;
    how = howArg === "unsend" ? "unsend" : "remove";
    let empty = 0;
    let fails = 0;
    while (!stopFlag && state.done < limit) {
      const list = candidates();
      state.found = list.length;
      if (list.length === 0) {
        empty++;
        if (!autoScroll || empty > 4) { state.msg = "আর কোনো মেসেজ পাওয়া যায়নি"; break; }
        scrollUp();
        await sleep(2500);
        continue;
      }
      empty = 0;
      let r = "fail";
      try { r = await deleteOne(list[0]); } catch (e) { r = "fail"; }
      if (r === "ok") {
        state.done++;
        fails = 0;
        await sleep((minS + Math.random() * (maxS - minS)) * 1000);
      } else if (r === "fail") {
        fails++;
        if (fails >= 5) { state.msg = "৫ বার ধরে মেসেজ ডিলিট হয়নি, থামানো হয়েছে"; break; }
        await sleep(800);
      }
      if (autoScroll && list.length < 5) scrollUp();
    }
    if (!state.msg) state.msg = stopFlag ? "থামানো হয়েছে" : "শেষ";
    state.running = false;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (m.type === "msgs-status") {
      if (!state.running) state.found = candidates().length;
      reply({ ...state });
      return true;
    }
    if (m.type === "msgs-start") {
      if (!state.running) run(m.limit, m.min, m.max, m.scroll, m.how);
      reply({ ok: true });
      return true;
    }
    if (m.type === "msgs-stop") {
      stopFlag = true;
      reply({ ok: true });
      return true;
    }
  });
})();
