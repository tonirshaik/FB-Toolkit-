const $ = (id) => document.getElementById(id);
let tabId = null;
function verb() {
  const m = $("mode").value;
  return m === "sent" ? "cancelled" : m === "add" ? "sent" : m === "unf" ? "unfollowed" : "deleted";
}

function send(m, cb) {
  if ($("mode").value === "chat") m = { ...m, type: "chat-" + m.type, exclude: $("exclude").value };
  if ($("mode").value === "msgs") m = { ...m, type: "msgs-" + m.type, how: $("how").value };
  if ($("mode").value === "add") m = { ...m, type: "add-" + m.type, minMutual: $("mutual").value };
  if ($("mode").value === "unf") m = { ...m, type: "unf-" + m.type, names: $("unfnames").value };
  chrome.tabs.sendMessage(tabId, m, (res) => {
    if (chrome.runtime.lastError || !res) {
      $("msg").textContent = "Refresh the Facebook page (F5) and reopen this popup";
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
      ? s.done + " / " + s.total + " " + verb()
      : s.msg
      ? s.msg + " (" + s.done + " " + verb() + ")"
      : "Waiting";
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
    ? "Cancel " + limit + " sent friend requests. Are you sure?"
    : $("mode").value === "chat"
    ? "All chats except excluded ones (up to " + limit + ") will be permanently deleted and cannot be restored. Are you sure?"
    : $("mode").value === "add"
    ? "Send up to " + limit + " friend requests to people with " + $("mutual").value + "+ mutual friends. Are you sure?"
    : "Delete " + limit + " friend requests. Are you sure?";
  const q2 = $("mode").value === "msgs"
    ? "Up to " + limit + " messages in the open chat will be " + ($("how").value === "unsend" ? "unsent for everyone and cannot be restored" : "removed for you") + ". Are you sure?"
    : q;
  if ($("mode").value === "unf") {
    const nm = $("unfnames").value.trim();
    const qu = nm
      ? "Unfollow only these people: " + nm + " (up to " + limit + "). Are you sure?"
      : "Unfollow " + limit + " people from the top of your Following list. Are you sure?";
    if (!confirm(qu)) return;
  } else if ($("mode").value !== "msgs" && !confirm(q2)) return;
  send({ type: "start", limit, min, max, mode: $("mode").value, scroll: $("scroll").checked }, refresh);
};
$("stop").onclick = () => {
  ["stop", "chat-stop", "msgs-stop", "add-stop", "unf-stop"].forEach((ty) => {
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
  $("limitlbl").textContent = sent ? "How many to cancel" : "How many to delete";
  $("go").textContent = sent ? "Start cancelling all" : "Start deleting all";
}
$("mode").onchange = () => { applyMode(); refresh(); };
applyMode();

function applyChat() {
  const chat = $("mode").value === "chat";
  $("excl").style.display = chat ? "block" : "none";
  $("sub").textContent = chat
    ? "Keep facebook.com/messages or messenger.com open while running"
    : "Keep facebook.com/friends/requests open while running";
  if (chat) {
    $("limitlbl").textContent = "How many chats to delete";
    $("go").textContent = "Start deleting all chats";
  }
}
$("mode").addEventListener("change", applyChat);
applyChat();

function applyMsgs() {
  const msgs = $("mode").value === "msgs";
  $("howwrap").style.display = msgs ? "block" : "none";
  if (msgs) {
    $("sub").textContent = "Keep the chat you want to clear open while running";
    $("limitlbl").textContent = "How many messages to delete";
    $("go").textContent = "Start deleting all messages";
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

const KEYS = ["mode", "how", "exclude", "limit", "speed", "scroll", "mutual", "unfnames"];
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
  if (s.running && stopping) { col = "#b26a00"; txt = "Stopping…"; }
  else if (s.running) { col = "#2e7d32"; txt = "Running"; }
  else if (s.msg && s.msg.indexOf("Stopped") !== -1) { col = "#c62828"; txt = "Stopped"; }
  else if (s.msg) { col = "#777"; txt = "Done"; }
  if (!txt) { box.style.display = "none"; }
  else {
    box.style.display = "flex";
    $("dot").style.background = col;
    $("stt").style.color = col;
    $("stt").textContent = txt;
  }
  $("stop").textContent = s.running && stopping ? "Stopping…" : "Stop";
}

let powerOn = true;
try { powerOn = localStorage.getItem("frc_on") !== "0"; } catch (e) {}
function paintPower() {
  $("pw").style.background = powerOn ? "#2e7d32" : "#bbb";
  $("knob").style.left = powerOn ? "auto" : "2px";
  $("knob").style.right = powerOn ? "2px" : "auto";
  $("pwt").textContent = powerOn ? "On" : "Off";
  $("pwt").style.color = powerOn ? "#2e7d32" : "#888";
  $("main").style.opacity = powerOn ? "1" : "0.45";
  $("main").style.pointerEvents = powerOn ? "auto" : "none";
}
$("pw").onclick = () => {
  powerOn = !powerOn;
  try { localStorage.setItem("frc_on", powerOn ? "1" : "0"); } catch (e) {}
  if (!powerOn) {
    ["stop", "chat-stop", "msgs-stop", "add-stop", "unf-stop"].forEach((ty) => {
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

function applyAdd() {
  const add = $("mode").value === "add";
  $("mutualwrap").style.display = add ? "block" : "none";
  const sp = $("speed");
  [...sp.options].forEach((o) => {
    if (add) o.hidden = o.value !== "4,8";
    else o.hidden = o.value === "4,8" || (o.value === "0,0" && $("mode").value !== "msgs");
    o.disabled = o.hidden;
  });
  if (add && sp.value !== "4,8") sp.value = "4,8";
  if (!add && sp.value === "4,8") sp.value = "2,4";
  if (add) {
    $("sub").textContent = "Keep facebook.com/friends/suggestions open while running";
    $("limitlbl").textContent = "How many requests to send";
    $("go").textContent = "Start sending";
  } else if ($("sub").textContent.indexOf("suggestions") !== -1) {
    $("sub").textContent = "Keep facebook.com/friends/requests open while running";
  }
}
$("mode").addEventListener("change", () => {
  applyAdd();
  if ($("mode").value === "add" && (parseInt($("limit").value, 10) || 0) > 100) $("limit").value = "20";
  saveSt();
  refresh();
});
applyAdd();

function applyUnf() {
  const u = $("mode").value === "unf";
  $("unfwrap").style.display = u ? "block" : "none";
  if (u) {
    $("sub").textContent = "Keep your Following list open while running";
    $("limitlbl").textContent = "How many to unfollow";
    $("go").textContent = "Start unfollowing";
  }
}
$("mode").addEventListener("change", () => { applyUnf(); refresh(); });
applyUnf();
