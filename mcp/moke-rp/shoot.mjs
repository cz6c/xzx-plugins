#!/usr/bin/env node
/**
 * 用带登录态的浏览器打开摹客页面并截图（用于 RP 原型等 MCP 读不到的场景）。
 * 用法：node shoot.mjs "<url>" [输出png] [--full]
 */
import { chromium } from "playwright-core";
import { resolveCookie, loadEnv } from "./login.mjs";

const url = process.argv[2];
const out = process.argv[3] || "shot.png";
const full = process.argv.includes("--full");
if (!url) {
  console.error("用法: node shoot.mjs <url> [out.png] [--full]");
  process.exit(1);
}

for (const [k, v] of Object.entries(loadEnv())) {
  if (process.env[k] === undefined) process.env[k] = v;
}
const cookieStr = await resolveCookie({ verbose: true });

const cookies = cookieStr.split(";").map((kv) => {
  const i = kv.indexOf("=");
  return { name: kv.slice(0, i).trim(), value: kv.slice(i + 1).trim(), domain: ".mockplus.cn", path: "/" };
}).filter((c) => c.name);

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--disable-blink-features=AutomationControlled"],
});
const ctx = await browser.newContext({
  viewport: { width: 1680, height: 1000 },
  deviceScaleFactor: 2,
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
});
await ctx.addCookies(cookies);

const page = await ctx.newPage();
try {
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
} catch {
  await page.waitForTimeout(3000);
}
await page.waitForTimeout(5000); // 等画布渲染
await page.screenshot({ path: out, fullPage: full });
console.log("已保存:", out, "| 标题:", await page.title(), "| 当前URL:", page.url());
await browser.close();
