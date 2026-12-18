import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const PORT = Number(process.env.PORT) || 10000;
const APP_DIR = "/app";

process.chdir(APP_DIR);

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

async function resolveMiDid() {
  const configuredDid = (process.env.MI_DID || "").trim();
  const userId = (process.env.MI_USER_ID || "").trim();
  const password = (process.env.MI_PASSWORD || (passToken ? "unused_when_passtoken_set" : "")).trim();
  if (!userId) return configuredDid;

  let miService = null;
  try {
    const req = createRequire(path.join(APP_DIR, "package.json"));
    miService = req("mi-service-lite");
  } catch (e1) {
    try {
      miService = await import("mi-service-lite");
    } catch (e2) {
      console.log("[render-start] 无法直接加载 mi-service-lite，跳过自动探测:", e2?.message || e1?.message);
      return configuredDid;
    }
  }

  const getMiNA = miService?.getMiNA;
  const getMiIOT = miService?.getMiIOT;
  if (typeof getMiNA !== "function" || typeof getMiIOT !== "function") {
    console.log("[render-start] mi-service-lite 导出异常:", Object.keys(miService || {}));
    return configuredDid;
  }

  try {
    const config = { userId, password };
    const MiNA = await getMiNA(config);
    const MiIOT = await getMiIOT(config);

    const minaDevices = (await MiNA?.getDevices()) || [];
    const miotDevices = (await MiIOT?.getDevices()) || [];

    console.log(
      "[render-start] MiNA 设备列表:",
      JSON.stringify(
        minaDevices.map((d) => ({
          name: d.name,
          alias: d.alias,
          hardware: d.hardware,
          miotDID: d.miotDID,
          presence: d.presence,
        }))
      )
    );
    console.log(
      "[render-start] MiIOT 设备列表:",
      JSON.stringify(
        miotDevices.map((d) => ({
          name: d.name,
          did: d.did,
          model: d.model,
          isOnline: d.isOnline,
        }))
      )
    );

    const exactMina = minaDevices.find(
      (d) => d.name === configuredDid || d.miotDID === configuredDid || d.deviceID === configuredDid
    );
    const exactMiot = miotDevices.find(
      (d) => d.name === configuredDid || d.did === configuredDid
    );
    if (exactMina && exactMiot) {
      console.log(`[render-start] MI_DID 精确匹配成功: ${configuredDid}`);
      return configuredDid;
    }

    // 自动匹配 L05C / Play 增强版或唯一小爱音箱
    const chosen =
      minaDevices.find((d) => String(d.hardware || "").toUpperCase() === "L05C") ||
      minaDevices.find((d) => /play|增强|音箱|音响/i.test(`${d.name || ""} ${d.alias || ""}`)) ||
      (minaDevices.length === 1 ? minaDevices[0] : minaDevices.find((d) => d.presence === "online") || minaDevices[0]);

    if (chosen) {
      const pairedMiot = miotDevices.find(
        (m) => m.did === chosen.miotDID || m.name === chosen.name
      );
      let resolved = chosen.name;
      if (pairedMiot && pairedMiot.name === chosen.name) {
        resolved = chosen.name;
      } else if (chosen.miotDID && miotDevices.some((m) => m.did === chosen.miotDID)) {
        resolved = chosen.miotDID;
      }
      console.log(
        `[render-start] 自动匹配小爱音箱成功: hardware=${chosen.hardware}, name=${chosen.name}, miotDID=${chosen.miotDID}, 使用 MI_DID=${resolved}`
      );
      return resolved;
    }

    console.log("[render-start] 未在 MiNA 列表中发现音箱设备，沿用原 MI_DID:", configuredDid);
    return configuredDid;
  } catch (err) {
    console.error("[render-start] 自动探测设备失败:", err?.message || err);
    return configuredDid;
  }
}

let resolvedDidCache = null;

async function startMiGPT() {
  if (!resolvedDidCache) {
    resolvedDidCache = await resolveMiDid();
  }
  const childEnv = { ...process.env };
  if (resolvedDidCache) {
    childEnv.MI_DID = resolvedDidCache;
  }

  workerStatus = "running";
  console.log("[render-start] 正在启动 MiGPT...");
  const child = spawn("node", ["./app.js"], {
    cwd: APP_DIR,
    stdio: "inherit",
    env: childEnv,
  });

  child.on("exit", (code, signal) => {
    workerStatus = `restarting (code=${code}, signal=${signal})`;
    console.error(`[render-start] MiGPT 退出 (${workerStatus})，15 秒后自动重启...`);
    setTimeout(startMiGPT, 15000);
  });
}

startMiGPT();
