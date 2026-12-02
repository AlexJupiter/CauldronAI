import assert from "node:assert/strict";
import { chromium } from "playwright";
import { listLocal, localRuntime } from "../docs/runtime.mjs";

const origin = "https://alexjupiter.github.io/CauldronAI/";
const endpoint = "http://127.0.0.1:1234/v1";
const model = "qwen3-4b-q4_k_m";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const response = await page.goto(origin);
  assert.equal(response.status(), 200);
  await page.getByRole("heading", { name: "Starter models" }).waitFor();
  await page.locator(".hero-art").evaluate(async image => {
    await image.decode();
    if (!image.naturalWidth) throw Error("The published hero image is missing.");
  });
  const engineType = await page.evaluate(async () =>
    typeof (await import("./vendor/web-llm.js")).CreateMLCEngine
  );
  assert.equal(engineType, "function");
  await page.getByRole("link", { name: "Make a model" }).first().click();
  await page.locator(".basecards .card").filter({hasText:"Qwen3 4B"}).getByRole("button", {name:/^(Use model|Start from base)$/}).click();
  await page.getByRole("button", {name:"Create baseline"}).click();
  await page.getByRole("heading", {name:"Version tree"}).waitFor();
  await page.locator('[data-act="toggle"][data-id="quant"]').click();
  await page.waitForFunction(() => document.querySelectorAll(".node").length === 2);
  console.log("Published Pages site served its home, assets and WebLLM bundle, then created a Qwen baseline and 4-bit child.");

  assert.ok((await listLocal(endpoint, "")).includes(model));
  const runtime = localRuntime({base:"qwen",quant:true,mac:false},endpoint,"",model);
  const output = await runtime.complete([{role:"user",content:"/no_think\nWhat is 17 plus 26? Respond with only the integer."}],192,0);
  assert.match(output, /\b43\b/);
  console.log("Actual Qwen response:", output.slice(-200));
} finally {
  await browser.close();
}
