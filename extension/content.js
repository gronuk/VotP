(() => {
  const DELAY_MS = 700;        // video must stay on screen this long
  const TTL_MS = 2 * 60_000;   // cache lifetime
  const BACKOFF_MS = 30_000;   // pause after a failed request
  const cache = new Map();     // videoId -> { data, at }
  const loading = new Set();
  const saving = new Set();
  let videoId = null, surface = "watch", timer = null, blockedUntil = 0;

  // Own floating element + shadow DOM: no dependence on YouTube's layout or CSS
  const host = document.createElement("div");
  host.id = "yt-stars";
  host.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:2147483647;display:none";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      .bar{display:flex;align-items:center;gap:12px;padding:6px 14px;border-radius:10px;
           background:#181818;color:#eee;font:12px Arial,sans-serif;box-shadow:0 2px 10px #0008;white-space:nowrap}
      button{background:none;border:0;padding:0;color:inherit;cursor:pointer}
      button:disabled{cursor:default;opacity:.5}
      .star{position:relative;vertical-align:middle;display:inline-block;width:24px;height:24px;font-size:24px;line-height:24px;color:#555}
      .fill{position:absolute;left:0;top:0;overflow:hidden;color:#ffc107;width:0}
      .avg{display:flex;align-items:center;gap:5px}
      .meter{position:relative;color:#555;font-size:16px}
      .meter span{position:absolute;left:0;top:0;overflow:hidden;color:#ffc107;width:0}
      .zero,.clear{border:1px solid #555;border-radius:4px;padding:2px 6px}
      .zero.on{border-color:#ffc107;color:#ffc107}
      .chart{display:flex;gap:3px;align-items:flex-end}
      .col{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-width:18px;font-size:10px}
      .col i{width:10px;background:#ffc107}
      .col small{color:#999}
    </style>
    <div class="bar">
      <button class="zero" title="0 stars">0</button>
      <span class="stars"></span>
      <button class="clear" title="Remove my rating">Clear</button>
      <span class="chart"></span>
      <span class="avg"><span class="meter">★★★★★<span>★★★★★</span></span><b></b></span>
      <span class="status" role="status"></span>
    </div>`;
  const $ = (selector) => root.querySelector(selector);

  const fills = [];
  for (let score = 1; score <= 5; score++) {
    const button = document.createElement("button");
    button.className = "star";
    button.innerHTML = '★<span class="fill">★</span>';
    button.title = button.ariaLabel = `${score} star${score === 1 ? "" : "s"}`;
    button.onclick = () => save("set", score);
    fills.push(button.querySelector(".fill"));
    $(".stars").append(button);
  }
  $(".zero").onclick = () => save("set", 0);
  $(".clear").onclick = () => save("clear");

  function render(data, status = "") {
    const score = data?.score ?? null;   // null = not rated
    fills.forEach((fill, i) => {
      fill.style.width = i < (score ?? 0) ? "100%" : "0";
    });
    $(".zero").classList.toggle("on", score === 0);
    root.querySelectorAll("button").forEach((b) => (b.disabled = !data || saving.has(videoId)));
    $(".clear").disabled ||= score === null;

    // Average rounded UP to the next half star
    const sum = (data?.counts ?? []).reduce((total, count, stars) => total + count * stars, 0);
    const average = data?.total ? Math.ceil((2 * sum) / data.total) / 2 : null;
    $(".avg").style.display = average === null ? "none" : "flex";
    $(".meter span").style.width = (average ?? 0) * 20 + "%";
    $(".avg b").textContent = average ?? "";

    const max = Math.max(1, ...(data?.counts ?? []));
    $(".chart").replaceChildren(...(data?.counts ?? []).map((count, i) => {
      const col = document.createElement("span");
      col.className = "col";
      col.title = `${i} stars: ${count}`;
      const number = document.createElement("span");
      number.textContent = count;
      const bar = document.createElement("i");
      bar.style.height = Math.round((count / max) * 20) + "px";
      const label = document.createElement("small");
      label.textContent = i;
      col.append(number, bar, label);
      return col;
    }));
    $(".status").textContent = status || (data ? `${data.total} rating${data.total === 1 ? "" : "s"}` : "");
  }

  async function send(message) {
    const reply = await chrome.runtime.sendMessage(message);
    if (!reply?.ok) throw new Error(reply?.error ?? "no reply");
    return reply.data;
  }

  function remember(id, data) {
    cache.delete(id);
    cache.set(id, { data, at: Date.now() });
    if (cache.size > 200) cache.delete(cache.keys().next().value);
  }

  async function load(id) {
    if (id !== videoId || loading.has(id)) return;
    const wait = blockedUntil - Date.now();
    if (wait > 0) { timer = setTimeout(load, wait, id); return; }
    loading.add(id);
    try {
      const data = await send({ type: "get", videoId: id, surface });
      remember(id, data);
      if (id === videoId) render(data);
    } catch {
      blockedUntil = Date.now() + BACKOFF_MS;
      if (id === videoId) {
        render(null, "Server unavailable, retrying soon");
        clearTimeout(timer);
        timer = setTimeout(load, BACKOFF_MS, id);
      }
    } finally {
      loading.delete(id);
    }
  }

  async function save(type, score) {
    const id = videoId;
    const before = cache.get(id)?.data;
    if (!before || saving.has(id)) return;
    saving.add(id);
    render(before, "Saving…");
    let data = before, error = "";
    try {
      data = await send({ type, videoId: id, surface, score });
      remember(id, data);
    } catch {
      error = "Not saved, try again";
    }
    saving.delete(id);
    if (id === videoId) render(data, error);
  }

  function currentVideo() {
    const url = new URL(location.href);
    const short = url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (short) return { id: short[1], surface: "shorts" };
    const id = url.pathname === "/watch" ? url.searchParams.get("v") : null;
    return { id: /^[A-Za-z0-9_-]{11}$/.test(id ?? "") ? id : null, surface: "watch" };
  }

  function showOrHide() {
    host.style.display = videoId && !document.fullscreenElement ? "block" : "none";
  }

  // YouTube changes videos without reloading the page, so watch the URL
  function check() {
    const next = currentVideo();
    if (next.id === videoId) return;
    videoId = next.id;
    surface = next.surface;
    clearTimeout(timer);
    showOrHide();
    if (!videoId) return;
    const hit = cache.get(videoId);
    if (hit && Date.now() - hit.at < TTL_MS) return render(hit.data);
    render(null, "…");
    timer = setTimeout(load, DELAY_MS, videoId);
  }

  document.documentElement.append(host);
  document.addEventListener("fullscreenchange", showOrHide);
  setInterval(check, 250);
  check();
})();
