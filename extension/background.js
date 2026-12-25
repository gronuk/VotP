// All API calls happen here, never in the YouTube page
const API_BASE = new URL("/votp", chrome.runtime.getManifest().host_permissions[0]).origin + "/votp";
async function getUserId() {
  const area = chrome.storage.sync ?? chrome.storage.local;
  let { userId } = await area.get("userId").catch(() => chrome.storage.local.get("userId"));
  if (!userId) {
    userId = crypto.randomUUID();
    await area.set({ userId }).catch(() => chrome.storage.local.set({ userId }));
   }
   return userId;
 }

async function call(path, options = {}) {
  const userId = await getUserId();
  const headers = { ...options.headers, Authorization: `Bearer ${userId}` };
  const res = await fetch(API_BASE + path, { cache: "no-store", ...options, headers });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

async function handle({ type, videoId, surface, score }) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("bad video id");
  const video = `/videos/${videoId}`;
  const query = `?surface=${surface === "shorts" ? "shorts" : "watch"}`;
  const rating = `${video}/rating${query}`;

  if (type === "get") {
    const [breakdown, mine] = await Promise.all([call(video + query), call(rating)]);
    return { ...breakdown, score: mine.score };
  }
  if (type === "set") {
    return call(rating, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ score }),
    });
  }
  if (type === "clear") return call(rating, { method: "DELETE" });
  throw new Error("unknown message");
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handle(message).then(
    (data) => sendResponse({ ok: true, data }),
    (error) => sendResponse({ ok: false, error: error.message })
  );
  return true; // reply asynchronously
});
