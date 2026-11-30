const $ = (id) => document.getElementById(id);
let tabId = null;

function send(m, cb) {
  chrome.tabs.sendMessage(tabId, m, (res) => {
    if (chrome.runtime.lastError || !res) {
      $("msg").textContent = "Facebook পেজটি রিফ্রেশ (F5) করে আবার খুলুন";
      return;
    }
    cb && cb(res);
  });
}

function refresh() {
  send({ type: "status" }, (s) => {
    $("found").textContent = s.found;
    const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
    $("fill").style.width = pct + "%";
    $("msg").textContent = s.running
      ? s.done + " / " + s.total + " ডিলিট হয়েছে"
      : s.msg
      ? s.msg + " (" + s.done + " টি ডিলিট)"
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
  if (!confirm(limit + " টি ফ্রেন্ড রিকুয়েস্ট ডিলিট হবে। নিশ্চিত?")) return;
  send({ type: "start", limit, min, max }, refresh);
};
$("stop").onclick = () => send({ type: "stop" }, refresh);
