// npm test  ->  fresh local database, local Worker, contract tests. Touches nothing in the cloud.
import { spawn, spawnSync } from "node:child_process";
import { rmSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cloud = fileURLToPath(new URL("..", import.meta.url));
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const run = (args, opts = {}) => spawnSync(npx, args, { cwd: cloud, stdio: "inherit", ...opts });

const PORT = 8799, TOKEN = "local-test-token";

rmSync(cloud + ".wrangler/state", { recursive: true, force: true });
if (run(["wrangler", "d1", "migrations", "apply", "DB", "--local"]).status) process.exit(1);

const backup = existsSync(cloud + ".dev.vars");
if (backup) process.exit(console.error("Remove or rename cloud/.dev.vars first; this test writes its own."), 1);
writeFileSync(cloud + ".dev.vars", `TEST_TOKEN=${TOKEN}\n`);


const server = spawn(npx, ["wrangler", "dev", "--ip", "127.0.0.1", "--port", String(PORT)], { cwd: cloud, stdio: "ignore" });

let status = 1;
try {
  for (let i = 0; i < 60; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
  const test = spawnSync("node", ["../api/contract-test.mjs"], {
    cwd: cloud, stdio: "inherit",
    env: { ...process.env, API_BASE: `http://127.0.0.1:${PORT}/votp`, TOKEN },
  });
  status = test.status ?? 1;
} finally {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  else spawnSync("pkill", ["-P", String(server.pid)], { stdio: "ignore" });
  server.kill();
  rmSync(cloud + ".dev.vars", { force: true });
}
process.exit(status);
