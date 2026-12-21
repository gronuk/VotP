// All API calls happen here, never in the YouTube page
import { API_BASE, API_TOKEN } from "./config.js";

async function call(path, options = {}) {
  const headers = { ...options.headers, Authorization: `Bearer ${API_TOKEN}` };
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
