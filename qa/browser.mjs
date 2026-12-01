import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const directory = new URL("../docs/", import.meta.url);
const types = {
  mjs: "text/javascript",
  js: "text/javascript",
  webp: "image/webp",
  png: "image/png",
  css: "text/css",
  html: "text/html",
};
const site = createServer(async (req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  if (!path.startsWith("/CauldronAI/")) {
    res.writeHead(404).end();
    return;
  }
  const file = path.slice("/CauldronAI/".length) || "index.html";
  try {
    const content = await readFile(fileURLToPath(new URL(file, directory)));
    res
      .writeHead(200, {
        "Content-Type":
          types[file.split(".").at(-1)] || "application/octet-stream",
      })
      .end(content);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + site.address().port + "/CauldronAI/";
const browser = await chromium.launch({
  channel: process.env.QA_BROWSER_CHANNEL || undefined,
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin);
  await page.getByRole("heading", { name: "Starter models" }).waitFor();
  assert.ok(
    await page
      .locator(".hero-art")
      .evaluate((img) => img.complete && img.naturalWidth > 0),
  );
  const dep = await page.evaluate(
    async () => typeof (await import("./vendor/web-llm.js")).CreateMLCEngine,
  );
  assert.equal(dep, "function");
  await page.getByRole("link", { name: "Make a model" }).first().click();
  await page
    .locator(".basecards .card")
    .filter({ hasText: "Qwen3 4B" })
    .getByRole("button", { name: "Use model" })
    .click();
  await page.getByLabel("Build name").fill("QA baseline");
  await page.getByRole("button", { name: "Create baseline" }).click();
  await page.getByRole("heading", { name: "Version tree" }).waitFor();
  await page.locator('[data-act="toggle"][data-id="quant"]').click();
  await page.waitForFunction(
    () => document.querySelectorAll(".node").length === 2,
  );
  await page.getByRole("button", { name: "Fork version" }).click();
  await page.getByLabel("Build name").fill("QA branch");
  await page.getByRole("button", { name: "Create fork" }).click();
  await page.getByRole("heading", { name: "QA branch", exact: true }).waitFor();
  const version = page.url();
  await page.reload();
  await page.getByRole("heading", { name: "QA branch", exact: true }).waitFor();
  assert.equal(await page.locator(".node").count(), 3);
  assert.equal(await page.locator("#compare option").count(), 2);
  const target = "http://127.0.0.1:1234/v1";
  await page.route(target + "/**", async (route) => {
    const req = route.request(),
      headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "authorization,content-type",
      };
    if (req.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (req.method() === "GET") {
      await route.fulfill({
        headers,
        json: { data: [{ id: "fixture-qwen-q4" }] },
      });
      return;
    }
    const body = req.postDataJSON();
    assert.equal(body.model, "fixture-qwen-q4");
    const prompt = body.messages.at(-1).content;
    const ans = prompt.includes("17 plus")
      ? "43"
      : prompt.includes("lowercase")
        ? "violet"
        : prompt.includes("JSON object")
          ? '{"ok":true}'
          : "Browser test response";
    await route.fulfill({
      headers,
      json: { choices: [{ message: { content: ans } }] },
    });
  });
  await page
    .getByRole("button", { name: "Run model tests", exact: true })
    .click();
  await page.getByRole("button", { name: "Find installed models" }).click();
  await page.getByLabel("Installed model").selectOption("0");
  await page.locator("#match").check();
  await page.getByRole("button", { name: "Connect selected model" }).click();
  await page.getByText("3 of 3 prompts passed").waitFor();
  await page
    .locator(".heading")
    .getByRole("link", { name: "Chat", exact: true })
    .click();
  await page.getByLabel("Message", { exact: true }).fill("Hello from QA");
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByText("Browser test response").waitFor();
  await page.getByLabel("Search versions").fill("QA baseline");
  assert.equal(await page.locator(".picker a:visible").count(), 2);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export workspace" }).click();
  const path = await (await download).path();
  const backup = JSON.parse(await readFile(path, "utf8"));
  assert.equal(backup.nodes.length, 3);
  assert.equal(Object.keys(backup.reports).length, 1);
  assert.equal(Object.values(backup.messages)[0].length, 2);
  await page.locator("#importfile").setInputFiles(path);
  await page.getByRole("button", { name: "Restore backup" }).click();
  await page.getByRole("heading", { name: "Starter models" }).waitFor();
  await page.goto(version);
  await page.getByText("3 of 3 prompts passed").waitFor();
  await page.getByRole("button", { name: "Share build" }).click();
  const link = await page.getByLabel("Build link").inputValue();
  const fresh = await browser.newPage();
  await fresh.goto(link);
  await fresh.getByRole("button", { name: "Fork into my workspace" }).click();
  await fresh
    .getByRole("heading", { name: "QA branch fork", exact: true })
    .waitFor();
  await fresh.close();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  for (const hash of [
    "#discover",
    "#base",
    "#recipes",
    new URL(version).hash,
    "#chat",
  ]) {
    await page.goto(origin + hash);
    await page.waitForFunction(
      () =>
        !document
          .querySelector("main")
          .textContent.includes("Opening your model workshop"),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Mobile overflow on " + hash,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed browser release checks for build, lineage, fork, persistence, runtime, evaluations, chat, backups and phone layout.",
  );
} finally {
  await browser.close();
  site.closeAllConnections();
  site.close();
}
