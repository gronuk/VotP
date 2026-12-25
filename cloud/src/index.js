// Same API as the IRIS version (see api/openapi.yaml)
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// TEMPORARY: one shared test token. Google sign-in replaces this function.
// If the secret is not set, every request is refused.
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function currentUser(request, env) {
  const auth = request.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (env.TEST_TOKEN && token === env.TEST_TOKEN) return { userId: "test-user", isTest: true };
  return UUID_V4.test(token) ? { userId: token.toLowerCase(), isTest: false } : null;
}

async function hashIp(request) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function checkRateLimit(env, userId, ipHash) {
  const row = await env.DB.prepare(
    `SELECT
       SUM(CASE WHEN updated_at > datetime('now', '-3 seconds') THEN 1 ELSE 0 END) AS burst,
       SUM(CASE WHEN ip_hash = ? AND updated_at > datetime('now', '-1 hour') THEN 1 ELSE 0 END) AS hourly
     FROM ratings
     WHERE user_id = ? OR ip_hash = ?`
  ).bind(ipHash, userId, ipHash).first();
  if ((row?.burst ?? 0) > 0) return "Please wait a few seconds between ratings";
  if ((row?.hourly ?? 0) >= 60) return "Hourly rating limit reached";
  return null;
}

async function breakdown(env, videoId) {
  const { results } = await env.DB.prepare("SELECT score, total FROM rating_counts WHERE video_id = ?")
    .bind(videoId).all();
  const counts = [0, 0, 0, 0, 0, 0];
  for (const row of results) counts[row.score] = row.total;
  return { videoId, counts, total: counts.reduce((a, b) => a + b, 0) };
}

async function myScore(env, userId, videoId) {
  const row = await env.DB.prepare("SELECT score FROM ratings WHERE user_id = ? AND video_id = ?")
    .bind(userId, videoId).first();
  return row ? row.score : null;
}

export default {
  async fetch(request, env) {
    const match = new URL(request.url).pathname.match(/^\/votp\/videos\/([^/]+)(\/rating)?$/);
    if (!match) return json({ error: "not found" }, 404);
    const auth = currentUser(request, env);
    if (!auth) return json({ error: "not signed in" }, 401);
    const { userId, isTest } = auth;
    const [, videoId, isRating] = match;
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return json({ error: "invalid video id" }, 400);

    const method = request.method;
    if (method === "GET") {
      return json(isRating ? { score: await myScore(env, userId, videoId) } : await breakdown(env, videoId));
    }
    if (!isRating || (method !== "PUT" && method !== "DELETE")) return json({ error: "not allowed" }, 405);

    if (!isTest) {
      const origin = request.headers.get("Origin") ?? "";
      if (!origin.startsWith("chrome-extension://") && !origin.startsWith("moz-extension://")) {
        return json({ error: "invalid origin" }, 403);
      }
    }

    if (method === "PUT") {
      if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
        return json({ error: "send application/json" }, 415);
      }
      const score = (await request.json().catch(() => null))?.score;
      if (!Number.isInteger(score) || score < 0 || score > 5) {
        return json({ error: "score must be a whole number from 0 to 5" }, 400);
      }
      const ipHash = await hashIp(request);
      if (!isTest) {
        const limited = await checkRateLimit(env, userId, ipHash);
        if (limited) return json({ error: limited }, 429);
      }

      // ? placeholders keep user input out of the SQL text
      await env.DB.prepare(
        `INSERT INTO ratings (user_id, video_id, score, ip_hash, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT (user_id, video_id) DO UPDATE SET score = excluded.score, ip_hash = excluded.ip_hash, updated_at = CURRENT_TIMESTAMP`
      ).bind(userId, videoId, score, ipHash).run();

    } else {
      await env.DB.prepare("DELETE FROM ratings WHERE user_id = ? AND video_id = ?").bind(userId, videoId).run();
    }
    return json({ ...(await breakdown(env, videoId)), score: await myScore(env, userId, videoId) });
  },
};
