const $ = (id) => document.getElementById(id);
let tabId = null;
function verb() {
  return $("mode").value === "sent" ? "ক্যানসেল" : "ডিলিট";
}

function send(m, cb) {
  if ($("mode").value === "chat") m = { ...m, type: "chat-" + m.type, exclude: $("exclude").value };
  if ($("mode").value === "msgs") m = { ...m, type: "msgs-" + m.type, how: $("how").value };
  chrome.tabs.sendMessage(tabId, m, (res) => {
    if (chrome.runtime.lastError || !res) {
      $("msg").textContent = "Facebook পেজটি রিফ্রেশ (F5) করে আবার খুলুন";
      return;
    }
    cb && cb(res);
  });
}

function refresh() {
  send({ type: "status", mode: $("mode").value }, (s) => {
    $("found").textContent = s.found;
    paintSt(s);
    const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
    $("fill").style.width = pct + "%";
    $("msg").textContent = s.running
      ? s.done + " / " + s.total + " " + verb() + " হয়েছে"
      : s.msg
      ? s.msg + " (" + s.done + " টি " + verb() + ")"
      : "অপেক্ষা";
  });
}

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  tabId = tabs[0].id;
  refresh();
  setInterval(refresh, 1000);
});

$("go").onclick = () => {
  const limit = parseInt($("limit").value, 10) || 1;
  const [min, max] = $("speed").value.split(",").map(Number);
  const q = $("mode").value === "sent"
    ? limit + " টি পাঠানো ফ্রেন্ড রিকুয়েস্ট ক্যানসেল হবে। নিশ্চিত?"
    : $("mode").value === "chat"
    ? "বাদ দেওয়া চ্যাট ছাড়া সব চ্যাট (সর্বোচ্চ " + limit + " টি) স্থায়ীভাবে ডিলিট হবে, ফেরত আসবে না। নিশ্চিত?"
    : limit + " টি ফ্রেন্ড রিকুয়েস্ট ডিলিট হবে। নিশ্চিত?";
  const q2 = $("mode").value === "msgs"
    ? "খোলা চ্যাটের সর্বোচ্চ " + limit + " টি মেসেজ " + ($("how").value === "unsend" ? "সবার জন্য আনসেন্ড হবে, ফেরত আসবে না" : "আপনার দিক থেকে মুছবে") + "। নিশ্চিত?"
    : q;
  if ($("mode").value !== "msgs" && !confirm(q2)) return;
  send({ type: "start", limit, min, max, mode: $("mode").value, scroll: $("scroll").checked }, refresh);
};
$("stop").onclick = () => {
  ["stop", "chat-stop", "msgs-stop"].forEach((ty) => {
    chrome.tabs.sendMessage(tabId, { type: ty }, () => {
      void chrome.runtime.lastError;
    });
  });
  stopping = true;
  paintSt({ running: true, msg: "" });
  setTimeout(refresh, 300);
};

function applyMode() {
  const sent = $("mode").value === "sent";
  $("limitlbl").textContent = sent ? "কতগুলো ক্যানসেল করবেন" : "কতগুলো ডিলিট করবেন";
  $("go").textContent = sent ? "সব ক্যানসেল শুরু" : "সব ডিলিট শুরু";
}
$("mode").onchange = () => { applyMode(); refresh(); };
applyMode();

function applyChat() {
  const chat = $("mode").value === "chat";
  $("excl").style.display = chat ? "block" : "none";
  $("sub").textContent = chat
    ? "facebook.com/messages বা messenger.com খোলা রেখে চালান"
    : "facebook.com/friends/requests পেজ খোলা রেখে চালান";
  if (chat) {
    $("limitlbl").textContent = "কতগুলো চ্যাট ডিলিট করবেন";
    $("go").textContent = "সব চ্যাট ডিলিট শুরু";
  }
}
$("mode").addEventListener("change", applyChat);
applyChat();

function applyMsgs() {
  const msgs = $("mode").value === "msgs";
  $("howwrap").style.display = msgs ? "block" : "none";
  if (msgs) {
    $("sub").textContent = "যে চ্যাটের মেসেজ মুছবেন সেটা খোলা রেখে চালান";
    $("limitlbl").textContent = "কতগুলো মেসেজ মুছবেন";
    $("go").textContent = "সব মেসেজ ডিলিট শুরু";
  }
}
$("mode").addEventListener("change", () => { applyMsgs(); refresh(); });
applyMsgs();

function applySpeed() {
  const msgs = $("mode").value === "msgs";
  const o = $("speed").querySelector('option[value="0,0"]');
  if (o) { o.hidden = !msgs; o.disabled = !msgs; }
  if (!msgs && $("speed").value === "0,0") $("speed").value = "2,4";
}
$("mode").addEventListener("change", applySpeed);

const KEYS = ["mode", "how", "exclude", "limit", "speed", "scroll"];
function saveSt() {
  try {
    const o = {};
    KEYS.forEach((k) => { o[k] = $(k).type === "checkbox" ? $(k).checked : $(k).value; });
    localStorage.setItem("frc", JSON.stringify(o));
  } catch (e) {}
}
try {
  const sv = JSON.parse(localStorage.getItem("frc") || "{}");
  KEYS.forEach((k) => {
    if (!(k in sv)) return;
    const el = $(k);
    if (el.type === "checkbox") el.checked = !!sv[k];
    else if (el.tagName === "SELECT") {
      if ([...el.options].some((x) => x.value === sv[k])) el.value = sv[k];
    } else el.value = sv[k];
  });
} catch (e) {}
applyMode();
applyChat();
applyMsgs();
applySpeed();
KEYS.forEach((k) => {
  $(k).addEventListener("change", saveSt);
  $(k).addEventListener("input", saveSt);
});

let stopping = false;
function paintSt(s) {
  const box = $("st");
  if (!s.running) stopping = false;
  let col = "", txt = "";
  if (s.running && stopping) { col = "#b26a00"; txt = "থামানো হচ্ছে…"; }
  else if (s.running) { col = "#2e7d32"; txt = "চলছে"; }
  else if (s.msg && s.msg.indexOf("থামানো") !== -1) { col = "#c62828"; txt = "থেমে গেছে"; }
  else if (s.msg) { col = "#777"; txt = "শেষ"; }
  if (!txt) { box.style.display = "none"; }
  else {
    box.style.display = "flex";
    $("dot").style.background = col;
    $("stt").style.color = col;
    $("stt").textContent = txt;
  }
  $("stop").textContent = s.running && stopping ? "থামানো হচ্ছে…" : "থামান";
}

let powerOn = true;
try { powerOn = localStorage.getItem("frc_on") !== "0"; } catch (e) {}
function paintPower() {
  $("pw").style.background = powerOn ? "#2e7d32" : "#bbb";
  $("knob").style.left = powerOn ? "auto" : "2px";
  $("knob").style.right = powerOn ? "2px" : "auto";
  $("pwt").textContent = powerOn ? "চালু" : "বন্ধ";
  $("pwt").style.color = powerOn ? "#2e7d32" : "#888";
  $("main").style.opacity = powerOn ? "1" : "0.45";
  $("main").style.pointerEvents = powerOn ? "auto" : "none";
}
$("pw").onclick = () => {
  powerOn = !powerOn;
  try { localStorage.setItem("frc_on", powerOn ? "1" : "0"); } catch (e) {}
  if (!powerOn) {
    ["stop", "chat-stop", "msgs-stop"].forEach((ty) => {
      chrome.tabs.sendMessage(tabId, { type: ty }, () => {
        void chrome.runtime.lastError;
      });
    });
  }
  paintPower();
};
const _goOrig = $("go").onclick;
$("go").onclick = () => {
  if (!powerOn) return;
  _goOrig();
};
paintPower();
