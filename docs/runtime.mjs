import { models, fingerprint } from "./core.mjs";

export function parseLocalEndpoint(value) {
  const u = new URL(value);
  if (
    u.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !["/", "/v1", "/v1/"].includes(u.pathname)
  )
    throw Error(
      "Use a loopback address, for example http://127.0.0.1:1234/v1.",
    );
  return u.origin + "/v1";
}
export async function serverRequest(url, token, body, signal) {
  const opts = {
    mode: "cors",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal: signal || AbortSignal.timeout(body ? 180000 : 10000),
    headers: {},
  };
  if (token) opts.headers.Authorization = "Bearer " + token;
  if (body) {
    opts.method = "POST";
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(url, opts);
  } catch (e) {
    if (e.name === "AbortError" || e.name === "TimeoutError")
      throw Error("The runtime request stopped or timed out.");
    throw Error(
      "Couldn’t reach the local server. Check its address, browser local-network permission and CORS settings.",
    );
  }
  if (!response.ok)
    throw Error(
      "The model server returned HTTP " +
        response.status +
        ". Check the token, model and server logs.",
    );
  return response.json();
}
export async function listLocal(url, token) {
  const result = await serverRequest(
    parseLocalEndpoint(url) + "/models",
    token,
  );
  const items = (result.data || [])
    .map((x) => x.id)
    .filter((x) => typeof x === "string" && x.length && x.length < 300);
  if (!items.length)
    throw Error(
      "The server lists no models. Load the selected model and try again.",
    );
  return items;
}
export function localRuntime(node, url, token, model) {
  const endpoint = parseLocalEndpoint(url);
  return {
    key: fingerprint(node),
    label: (node.bedrock ? "Amazon Bedrock · " : "Local server · ") + model,
    async complete(messages, max_tokens, temperature, signal) {
      const result = await serverRequest(
        endpoint + "/chat/completions",
        token,
        node.base === "ergo"
          ? {
              model,
              messages,
              max_completion_tokens: 8192,
              reasoning_effort: "low",
              stream: false,
            }
          : { model, messages, max_tokens, temperature, stream: false },
        signal,
      );
      const output = result.choices?.[0]?.message?.content;
      if (typeof output !== "string" || !output.trim())
        throw Error(
          "The server returned no answer. Check the context or output limit.",
        );
      return output;
    },
    async close() {},
  };
}
export async function pairBedrock(node, code) {
  const url = "http://127.0.0.1:4317/v1";
  const models = await listLocal(url, code);
  const profile = models.find((id) =>
    ["global.amazon.ergo-1.0", "us.amazon.ergo-1.0"].includes(id),
  );
  if (!node.bedrock || !profile)
    throw Error("The bridge must serve an Amazon Ergo 1.0 Bedrock profile.");
  return localRuntime(node, url, code, profile);
}
export function canUseWeb(node) {
  return Boolean(node.quant && !node.mac && models[node.base]?.web);
}
export async function loadWeb(node, onProgress) {
  if (!canUseWeb(node))
    throw Error(
      "Choose a portable 4-bit Mistral or Qwen version to use browser inference.",
    );
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter)
    throw Error(
      "WebGPU is unavailable on this device. Use a local model server instead.",
    );
  onProgress("Preparing WebLLM…");
  const { CreateMLCEngine } = await import("./vendor/web-llm.js");
  const model =
    models[node.base].web +
    (adapter.features.has("shader-f16") ? "-q4f16_1-MLC" : "-q4f32_1-MLC");
  const engine = await CreateMLCEngine(model, {
    initProgressCallback: (r) => onProgress(r.text),
    logLevel: "WARN",
  });
  return {
    key: fingerprint(node),
    label: "WebLLM 0.2.85 · " + model,
    async complete(messages, max_tokens, temperature, signal) {
      const stop = () => engine.interruptGenerate();
      signal?.throwIfAborted();
      signal?.addEventListener("abort", stop, { once: true });
      try {
        const result = await engine.chat.completions.create({
          messages,
          max_tokens,
          temperature,
          stream: false,
        });
        signal?.throwIfAborted();
        const output = result.choices?.[0]?.message?.content;
        if (!output?.trim()) throw Error("The model returned no answer.");
        return output;
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    },
    async close() {
      await engine.unload();
    },
  };
}
