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
  host.id = "votp";
  host.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:2147483647;display:none";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      .bar{display:flex;min-height:36px;align-items:center;gap:12px;padding:6px 14px;border-radius:10px;
           background:#181818;color:#eee;font:12px Arial,sans-serif;box-shadow:0 2px 10px #0008;white-space:nowrap}
      button{background:none;border:0;padding:0;color:inherit;cursor:pointer}
      button:disabled{cursor:default;opacity:.5}
      .icons{display:flex;gap:8px}
      .icon{width:28px;height:28px;font-size:22px;line-height:28px;text-align:center}
      .star{font-size:26px;color:#555}
      .star.on{color:#ffc107}
      .emoji{filter:grayscale(1);opacity:.45}
      .emoji.on{filter:none;opacity:1}
      .icon:not(:disabled):hover{transform:scale(1.2)}
      .clear,.toggle{font-size:14px;font-weight:bold;min-width:22px;height:22px}
      .panel{display:flex;align-items:center;gap:8px}
      .panel[hidden]{display:none}
      .ps{font-size:14px;font-weight:bold;color:#ffc83d}
      .chart{display:flex;gap:3px;align-items:flex-end}
      .col{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-width:18px;font-size:10px}
      .col i{width:10px;background:#ffc107}
      .col small{color:#999}
      .bar[hidden],.handle[hidden],.menu[hidden]{display:none}
      .handle{display:block;width:90px;height:8px;border-radius:4px;background:#181818;opacity:.6;box-shadow:0 0 0 1px #fff6}
      .more{font-size:18px;font-weight:bold;min-width:22px}
      .menu{position:absolute;right:0;top:calc(100% + 2px);padding:8px 10px;border-radius:8px;background:#181818;
            color:#eee;font:12px Arial,sans-serif;box-shadow:0 2px 10px #0008;white-space:nowrap}
      .delays{display:flex;gap:4px;margin-top:6px}
      .like input[type="number"]{width:34px;padding:1px 3px;border:1px solid #555;border-radius:4px;background:#222;color:#eee;font:inherit;text-align:center}
      .delays button{border:1px solid #555;border-radius:4px;padding:3px 7px}
      .delays button.on{border-color:#ffc107;color:#ffc107}
      .like{display:flex;align-items:center;gap:5px;margin-top:8px;cursor:pointer}
      .about{margin-top:8px;padding-top:8px;border-top:1px solid #444;line-height:1.5}
      .about small{display:block;max-width:260px;margin-top:4px;color:#aaa;white-space:normal}
    </style>
    <button class="handle" aria-label="Show VotP bar" hidden></button>
    <div class="bar">
      <span class="icons"></span>
      <button class="clear" title="Clear rating" aria-label="Clear rating">X</button>
      <button class="toggle" title="Breakdown" aria-label="Breakdown" aria-expanded="false">&gt;&gt;</button>
      <span class="panel" hidden><span class="chart"></span><span class="total"></span></span>
      <span class="status" role="status"></span>
      <span class="ps" title="People's Score">PS: <b>–</b></span>
      <button class="more" title="Settings" aria-label="Settings" aria-expanded="false">⋯</button>
    </div>
    <div class="menu" hidden>
      <div>Auto-hide delay (seconds)</div>
      <div class="delays"></div>
      <label class="like"><input type="checkbox" class="autolike" checked> Auto-like when I rate <input type="number" class="autolike-min" min="1" max="5" value="1"> to 5</label>
      <label class="like"><input type="checkbox" class="autodislike"> Auto-dislike when I rate 0 to <input type="number" class="autodislike-max" min="0" max="5" value="0"></label>
      <div class="about">
        <small>About</small>
        <div>Voice of the People</div>
        <small>Gronuk Labs, Inc.</small>
        <small>AI ass. - Claude to start, switched to Gemeni</small>
      </div>
    </div>`;
  const $ = (selector) => root.querySelector(selector);

  // Index = score. A string of "★" is a drawn star; anything else is an emoji.
  const ICONS = ["👎", "👍", "★", "★", "★", "🤯"];
  const buttons = ICONS.map((icon, score) => {
    const button = document.createElement("button");
    button.className = "icon " + (icon === "★" ? "star" : "emoji");
    button.textContent = icon;
    button.title = button.ariaLabel = `${score} star${score === 1 ? "" : "s"}`;
    button.onclick = () => save("set", score);
    $(".icons").append(button);
    return button;
  });
  $(".clear").onclick = () => save("clear");
  // Stays open or closed as you move between videos
  $(".toggle").onclick = () => {
    const open = $(".panel").hidden;
    $(".panel").hidden = !open;
    $(".toggle").textContent = open ? "<<" : ">>";
    $(".toggle").setAttribute("aria-expanded", open);
  };

  // Auto-hide: a small handle stays behind; hovering it brings the bar back
  const DELAYS = [1, 2, 3, 5, 8, 13, 0];   // 0 = never hide
  let hideDelay = 2, hideTimer = null, hovering = false;

  function setMenu(open) {
    $(".menu").hidden = !open;
    $(".more").setAttribute("aria-expanded", open);
  }
  function reveal() {
    clearTimeout(hideTimer);
    $(".bar").hidden = false;
    $(".handle").hidden = true;
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    if (!hideDelay || hovering) return;
    hideTimer = setTimeout(() => {
      if (root.activeElement?.matches(":focus-visible")) return;   // keyboard user
      setMenu(false);
      $(".bar").hidden = true;
      $(".handle").hidden = false;
    }, hideDelay * 1000);
  }
  host.addEventListener("mouseenter", () => { hovering = true; reveal(); });
  host.addEventListener("mouseleave", () => { hovering = false; scheduleHide(); });
  host.addEventListener("focusin", reveal);
  host.addEventListener("focusout", scheduleHide);

  const delayButtons = DELAYS.map((seconds) => {
    const button = document.createElement("button");
    button.textContent = seconds || "Never hide";
    button.onclick = () => {
      applyDelay(seconds);
      chrome.storage.local.set({ hideDelay: seconds });
    };
    $(".delays").append(button);
    return button;
  });
  function applyDelay(seconds) {
    hideDelay = seconds;
    delayButtons.forEach((b, i) => {
      b.classList.toggle("on", DELAYS[i] === seconds);
      b.setAttribute("aria-pressed", DELAYS[i] === seconds);
    });
    reveal();
    scheduleHide();
  }
  $(".more").onclick = () => setMenu($(".menu").hidden);
  chrome.storage.local.get({ hideDelay: 2 }).then((saved) => applyDelay(saved.hideDelay));

  let autoLike = true, autoLikeMin = 1, autoDislike = false, autoDislikeMax = 0;
  function clampScore(value, min, max, fallback) {
   const n = Number.parseInt(value, 10);
   return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
  }
  function syncThresholdBounds() {
    $(".autolike-min").min = Math.min(5, autoDislikeMax + 1);
    $(".autodislike-max").max = Math.max(0, autoLikeMin - 1);
  }  
  $(".autolike").onchange = (event) => {
    autoLike = event.target.checked;
    chrome.storage.local.set({ autoLike });
  };
  $(".autolike-min").onchange = (event) => {
    autoLikeMin = clampScore(event.target.value, 1, 5, 1);
    if (autoDislikeMax >= autoLikeMin) autoDislikeMax = autoLikeMin - 1;
    event.target.value = autoLikeMin;
    $(".autodislike-max").value = autoDislikeMax;
    syncThresholdBounds();
    chrome.storage.local.set({ autoLikeMin, autoDislikeMax });  
  };
  $(".autodislike").onchange = (event) => {
    autoDislike = event.target.checked;
    chrome.storage.local.set({ autoDislike });
  };
  $(".autodislike-max").onchange = (event) => {
    autoDislikeMax = clampScore(event.target.value, 0, 4, 0);
    if (autoLikeMin <= autoDislikeMax) autoLikeMin = autoDislikeMax + 1;
    event.target.value = autoDislikeMax;
    $(".autolike-min").value = autoLikeMin;
    syncThresholdBounds();
    chrome.storage.local.set({ autoDislikeMax, autoDislikeMax });
  };
  chrome.storage.local.get({ autoLike: true, autoLikeMin: 1, autoDislike: false, autoDislikeMax: 0 }).then((saved) => {
    autoLike = $(".autolike").checked = saved.autoLike;
    autoLikeMin = $(".autolike-min").value = clampScore(saved.autoLikeMin, 1, 5, 1);
    autoDislike = $(".autodislike").checked = saved.autoDislike;
    autoDislikeMax = $(".autodislike-max").value = clampScore(saved.autoDislikeMax, 0, autoLikeMin - 1, 0);
    syncThresholdBounds();
  });

   // The only code that depends on YouTube's page layout. Returns false if not found.
   function reactOnYouTube(kind) {
     const shorts = surface === "shorts";
     const tag = kind === "dislike" ? "dislike-button-view-model" : "like-button-view-model";
     const selector = shorts
       ? `ytd-reel-video-renderer ${tag} button, reel-action-bar-view-model ${tag} button`
       : `ytd-watch-metadata ${tag} button`;
     // Shorts keeps neighbouring videos in the page, so take only the one on screen
     const button = [...document.querySelectorAll(selector)].find((b) => {
       const box = b.getBoundingClientRect();
       const middle = box.top + box.height / 2;
       return box.height > 0 && (!shorts || (middle > 0 && middle < innerHeight));
     });
     const pressed = button?.getAttribute("aria-pressed");
     if (pressed === "false") button.click();   // never click an active button: that would undo it
     return pressed === "false" || pressed === "true";
   }

  function render(data, status = "") {
    const score = data?.score ?? null;   // null = not rated
    // Thumbs down lights only for 0; the others light up to your score
    buttons.forEach((button, i) => {
      const on = score !== null && (i === 0 ? score === 0 : i <= score);
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", score === i);
      button.disabled = !data || saving.has(videoId);
    });
    $(".clear").disabled = score === null || saving.has(videoId);

    // Average rounded UP to the next half star
    const sum = (data?.counts ?? []).reduce((total, count, stars) => total + count * stars, 0);
    const average = data?.total ? Math.ceil((2 * sum) / data.total) / 2 : null;
    $(".ps b").textContent = average ?? "–";

    const max = Math.max(1, ...(data?.counts ?? []));
    $(".chart").replaceChildren(...(data?.counts ?? []).map((count, i) => {
      const col = document.createElement("span");
      col.className = "col";
      col.title = `${i} star${i === 1 ? "" : "s"}: ${count}`;
      const number = document.createElement("span");
      number.textContent = count;
      const bar = document.createElement("i");
      bar.style.height = Math.round((count / max) * 20) + "px";
      const label = document.createElement("small");
      label.textContent = ICONS[i] === "★" ? i : ICONS[i];
      col.append(number, bar, label);
      return col;
    }));
    $(".total").textContent = data ? `${data.total} rating${data.total === 1 ? "" : "s"}` : "";
    $(".status").textContent = status;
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
      if (type === "set" && id === videoId && currentVideo().id === id) {
        if (autoLike && score >= autoLikeMin) {
          if (!reactOnYouTube("like")) error = "Rated, but couldn't find Like";
        } else if (autoDislike && score <= autoDislikeMax) {
          if (!reactOnYouTube("dislike")) error = "Rated, but couldn't find Dislike";
        }
      }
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
    reveal();
    scheduleHide();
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
