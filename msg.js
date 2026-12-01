(() => {
  if (window.__fbMsgLoaded) return;
  window.__fbMsgLoaded = true;

  const MORE_RE = /^(more|more options|আরও|আরো|আরও বিকল্প)$/i;
  const REMOVE_ITEMS = ["remove", "remove message", "মুছুন", "সরান", "সরিয়ে ফেলুন", "রিমুভ"];
  const UNSEND_ITEMS = ["unsend", "unsend message", "আনসেন্ড", "আনসেন্ড করুন"];
  const CONFIRM = ["remove", "unsend", "delete", "মুছুন", "সরান", "আনসেন্ড", "আনসেন্ড করুন", "ডিলিট", "মুছে ফেলুন", "রিমুভ"];
  const KEYS_REMOVE = ["remove for you", "unsend for you", "for you", "আপনার জন্য", "আপনার কাছ থেকে"];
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

  function chatPane() {
    const tb = document.querySelector('[role="textbox"][contenteditable="true"]') || document.querySelector('[contenteditable="true"]');
    if (!tb) return null;
    let e = tb.parentElement;
    while (e && e !== document.body) {
      if (e.clientHeight > 400 && e.clientWidth > 300 && !e.querySelector('a[href*="/t/"]')) return e;
      e = e.parentElement;
    }
    return null;
  }

  function findScroller() {
    return chatPane();
  }

  function candidates() {
    const sc = chatPane();
    if (!sc) return [];
    const tb = document.querySelector('[contenteditable="true"]');
    const top = sc.getBoundingClientRect().top + 70;
    const bottom = tb ? tb.getBoundingClientRect().top - 4 : 1e9;
    const inZone = (e) => {
      const q = e.getBoundingClientRect();
      const c = q.top + q.height / 2;
      return c >= top && c <= bottom;
    };
    const pr = sc.getBoundingClientRect();
    const centered = (e) => {
      const q = e.getBoundingClientRect();
      return Math.abs(q.left + q.width / 2 - (pr.left + pr.width / 2)) < pr.width * 0.12;
    };
    const gone_re = /(deleted|unsent|removed) a message|message (was )?(unsent|deleted|removed)|this message (was|has been) (unsent|deleted|removed)|আপনি.*(ডিলিট|আনসেন্ড|মুছে|সরিয়ে)|মেসেজ.*(আনসেন্ড|ডিলিট|মুছে).*(হয়েছে|করেছেন)/i;
    const noise = /^(\d{1,2}:\d{2}(\s?[ap]m)?|sent.*|seen.*|delivered.*|.*\bago|today|yesterday|\d{1,2}\/\d{1,2}\/\d{2,4}.*)$/i;
    const texts = [...sc.querySelectorAll('[dir="auto"]')].filter((e) => {
      if (tried.has(e) || !visible(e) || !inZone(e)) return false;
      if (e.querySelector('[dir="auto"], a') || e.closest("a")) return false;
      if (centered(e)) return false;
      const x = (e.innerText || "").trim();
      return x && !noise.test(x) && !gone_re.test(x) && !/end-to-end|encrypt/i.test(x);
    });
    const pics = [...sc.querySelectorAll("img, svg")].filter((e) => {
      if (tried.has(e) || !visible(e) || !inZone(e)) return false;
      const q = e.getBoundingClientRect();
      const isPhoto = e.tagName.toLowerCase() === "img" && q.width >= 80 && q.height >= 60;
      if (isPhoto) return true;
      if (e.closest('[role="button"], button, a')) return false;
      return e.tagName.toLowerCase() === "svg" && !centered(e) && q.width >= 28 && q.height >= 28 && q.width <= 500;
    });
    return [...texts, ...pics].sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top);
  }

  function hover(el) {
    ["pointerover", "pointerenter", "mouseover", "mouseenter", "mousemove"].forEach((t) =>
      el.dispatchEvent((() => { const q = el.getBoundingClientRect(); return new MouseEvent(t, { bubbles: true, cancelable: true, view: window, clientX: q.left + q.width / 2, clientY: q.top + q.height / 2 }); })())
    );
  }

  let lastLabels = "";
  const SKIPLBL = /voice|record|clip|mic|send|ভয়েস|রেকর্ড|মাইক|পাঠান|react|reply|emoji|like|forward|sticker|gif|সাড়া|রিঅ্যাক্ট|উত্তর|রিপ্লাই|ফরওয়ার্ড/i;
  const MORELBL = /^(more|more options|see more|options|আরও|আরো|আরও বিকল্প|বিকল্প)$/i;

  function moreBtn(el) {
    const r = el.getBoundingClientRect();
    const cy = r.top + r.height / 2;
    const cx = r.left + r.width / 2;
    const sc = findScroller() || root();
    const band = [...sc.querySelectorAll('[role="button"], button, [aria-label]')].filter((x) => {
      if (!visible(x)) return false;
      const q = x.getBoundingClientRect();
      if (q.width < 8 || q.width > 80 || q.height < 8) return false;
      const tbx = document.querySelector('[contenteditable="true"]');
      if (tbx && q.top + q.height / 2 > tbx.getBoundingClientRect().top - 4) return false;
      return Math.abs(q.top + q.height / 2 - cy) <= Math.max(30, r.height / 2 + 10);
    });
    lastLabels = band.map((x) => (x.getAttribute("aria-label") || "unnamed").trim()).slice(0, 8).join(" | ");
    const named = band.find((x) => MORELBL.test((x.getAttribute("aria-label") || "").trim()));
    if (named) return named;
    const rest = band.filter(
      (x) =>
        x.matches('[role="button"], button') &&
        !x.querySelector("img") &&
        !SKIPLBL.test(x.getAttribute("aria-label") || "") &&
        !(x.innerText || "").trim()
    );
    rest.sort((p, q) => {
      const a1 = p.getBoundingClientRect(), b1 = q.getBoundingClientRect();
      return Math.abs(b1.left + b1.width / 2 - cx) - Math.abs(a1.left + a1.width / 2 - cx);
    });
    return rest.length ? rest[0] : null;
  }

  function esc() {
    const dl0 = [...document.querySelectorAll('[role="dialog"]')];
    const d0 = dl0[dl0.length - 1];
    if (d0) {
      const c0 = [...d0.querySelectorAll('[role="button"], button')].find((e) =>
        ["cancel", "বাতিল", "বাতিল করুন", "close", "বন্ধ করুন"].includes(firstLine(e))
      );
      if (c0) c0.click();
    }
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

  function radioBlock(r) {
    let e = r;
    while (e.parentElement) {
      const p = e.parentElement;
      if (p.querySelectorAll('[role="radio"], input[type="radio"]').length > 1) break;
      e = p;
    }
    return e;
  }
  const radioText = (r) => (radioBlock(r).innerText || "").toLowerCase();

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

  async function deleteOne(row) {
    tried.add(row);
    row.scrollIntoView({ block: "center" });
    let b = null;
    for (let i = 0; i < 3 && !b; i++) {
      let p = row;
      for (let k = 0; k < 7 && p; k++) { hover(p); p = p.parentElement; }
      b = await waitFor(() => moreBtn(row), 700);
    }
    if (!b) return "skip";
    b.click();

    const items = (await waitFor(() => {
      const l = [...document.querySelectorAll('[role="menuitem"]')].filter(visible);
      return l.length ? l : null;
    }, 1500)) || [];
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
    if (!item) { lastLabels = "Menu: " + (items.map(firstLine).join(" | ") || "empty"); esc(); return "fail"; }
    item.click();

    const d = await waitFor(() => {
      const dl = [...document.querySelectorAll('[role="dialog"]')].filter(visible);
      return dl.length ? dl[dl.length - 1] : null;
    }, 2000);
    if (!d) return "fail";
    await sleep(150);

    const radios = [...d.querySelectorAll('[role="radio"], input[type="radio"]')];
    if (radios.length) {
      const want = how === "unsend" ? KEYS_UNSEND : KEYS_REMOVE;
      const other = how === "unsend" ? KEYS_REMOVE : KEYS_UNSEND;
      const target = radios.find((r) => {
        const x = radioText(r);
        return want.some((k) => x.includes(k)) && !other.some((k) => x.includes(k));
      });
      if (!target) { esc(); return how === "unsend" ? "skip" : "fail"; }
      const isOn = (r) => r.getAttribute("aria-checked") === "true" || r.checked === true;
      (target.closest("label") || target).click();
      await sleep(150);
      if (!isOn(target)) { radioBlock(target).click(); await sleep(150); }
      const known = radios.some((r) => r.hasAttribute("aria-checked") || r.type === "radio");
      if (known && !isOn(target)) { esc(); return "fail"; }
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
    const gone = await waitFor(() => (!document.contains(d) || !visible(d) ? true : null), 3000);
    if (!gone) { esc(); return "fail"; }
    await sleep(250);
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
    let skips = 0;
    esc();
    while (!stopFlag && state.done < limit) {
      const list = candidates();
      state.found = list.length;
      if (list.length === 0) {
        empty++;
        if (!autoScroll || empty > 4) { state.msg = "No more messages found"; break; }
        scrollUp();
        await sleep(2500);
        continue;
      }
      empty = 0;
      let r = "fail";
      try { r = await deleteOne(list[0]); } catch (e) { r = "fail"; }
      if (r === "skip") {
        skips++;
        if (skips > 15) { state.msg = "Menu button not found. Nearby buttons: " + (lastLabels || "none"); break; }
        await sleep(400);
      } else {
        skips = 0;
      }
      if (r === "ok") {
        state.done++;
        fails = 0;
        await sleep((minS + Math.random() * (maxS - minS)) * 1000);
      } else if (r === "fail") {
        fails++;
        if (fails >= 5) { state.msg = "Delete failed 5 times. " + lastLabels; break; }
        await sleep(800);
      }
      if (autoScroll && list.length < 5) scrollUp();
    }
    if (!state.msg) state.msg = stopFlag ? "Stopped" : "Done";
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
