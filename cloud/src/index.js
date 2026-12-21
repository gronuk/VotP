// Same API as the IRIS version (see api/openapi.yaml)
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// TEMPORARY: one shared test token. Google sign-in replaces this function.
// If the secret is not set, every request is refused.
function currentUser(request, env) {
  const ok = env.TEST_TOKEN && request.headers.get("Authorization") === `Bearer ${env.TEST_TOKEN}`;
  return ok ? "test-user" : null;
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
    const userId = currentUser(request, env);
    if (!userId) return json({ error: "not signed in" }, 401);
    const [, videoId, isRating] = match;
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return json({ error: "invalid video id" }, 400);

    const method = request.method;
    if (method === "GET") {
      return json(isRating ? { score: await myScore(env, userId, videoId) } : await breakdown(env, videoId));
    }
    if (!isRating || (method !== "PUT" && method !== "DELETE")) return json({ error: "not allowed" }, 405);

    if (method === "PUT") {
      if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
        return json({ error: "send application/json" }, 415);
      }
      const score = (await request.json().catch(() => null))?.score;
      if (!Number.isInteger(score) || score < 0 || score > 5) {
        return json({ error: "score must be a whole number from 0 to 5" }, 400);
      }
      // ? placeholders keep user input out of the SQL text
      await env.DB.prepare(
        `INSERT INTO ratings (user_id, video_id, score) VALUES (?, ?, ?)
         ON CONFLICT (user_id, video_id) DO UPDATE SET score = excluded.score, updated_at = CURRENT_TIMESTAMP`
      ).bind(userId, videoId, score).run();
    } else {
      await env.DB.prepare("DELETE FROM ratings WHERE user_id = ? AND video_id = ?").bind(userId, videoId).run();
    }
    return json({ ...(await breakdown(env, videoId)), score: await myScore(env, userId, videoId) });
  },
};
