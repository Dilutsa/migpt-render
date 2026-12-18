import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.PORT) || 10000;
const APP_DIR = "/app";

// 若配置了 MI_PASS_TOKEN，自动生成 .mi.json，避免 Render 重启后触发异地登录风控
const passToken = (process.env.MI_PASS_TOKEN || "").trim();
if (passToken) {
  const miJsonPath = path.join(APP_DIR, ".mi.json");
  const miJson = {
    mina: { pass: { passToken } },
    miiot: { pass: { passToken } },
  };
  fs.writeFileSync(miJsonPath, JSON.stringify(miJson, null, 2), "utf8");
  console.log("[render-start] 已通过 MI_PASS_TOKEN 生成 /app/.mi.json");
}

let workerStatus = "starting";

// 启动最小 HTTP 服务，满足 Render Web Service 健康检查及外部定时保活
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(`MiGPT is ${workerStatus}\n`);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[render-start] Keepalive HTTP 服务已监听 0.0.0.0:${PORT}`);
});

function startMiGPT() {
  workerStatus = "running";
  console.log("[render-start] 正在启动 MiGPT...");
  const child = spawn("node", ["./app.js"], {
    cwd: APP_DIR,
    stdio: "inherit",
    env: process.env,
  });

  child.on("exit", (code, signal) => {
    workerStatus = `restarting (code=${code}, signal=${signal})`;
    console.error(`[render-start] MiGPT 退出 (${workerStatus})，15 秒后自动重启...`);
    setTimeout(startMiGPT, 15000);
  });
}

startMiGPT();
