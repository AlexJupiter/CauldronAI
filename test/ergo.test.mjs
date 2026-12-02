import test from "node:test";
import assert from "node:assert/strict";
import { createBridge } from "../docs/ergo-bridge.mjs";
import {
  emptyState,
  revision,
  restore,
  fingerprint,
  availableRecipes,
} from "../docs/core.mjs";
import { encodeBuild, decodeBuild } from "../docs/share.mjs";
import { connectView, lineage } from "../docs/views.mjs";

test("Ergo forks, shares and restores without mixing cloud and self-hosted runtimes", () => {
  const state = emptyState();
  const add = (change, parent) => {
    const n = revision(state.nodes, {
      base: "ergo",
      change,
      parent: parent?.id,
    });
    state.nodes.push(n);
    return n;
  };
  const root = add("base");
  const cloud = add("bedrock", root);
  const fork = add("fork", cloud);
  const released = add("bedrock", fork);
  const quant = add("quant", released);
  assert.notEqual(fingerprint(cloud), fingerprint(quant));
  assert.deepEqual(availableRecipes(cloud), ["bedrock"]);
  assert.throws(() => add("mac", root));
  assert.throws(() => add("quant", cloud));
  assert.throws(() => add("bedrock", quant));
  assert.deepEqual(restore(state), state);
  assert.equal(
    decodeBuild(encodeBuild(state.nodes, fork)).at(-1).bedrock,
    true,
  );
  assert.match(lineage(state, quant), /Amazon-FMR\/Ergo"/);
  assert.match(connectView(cloud), /Bridge pairing code/);
  assert.doesNotMatch(
    connectView(quant),
    /Load browser model|Bridge pairing code/,
  );
});

test("Ergo bridge authenticates locally, restricts origin and only forwards the selected model", async () => {
  const profile = "global.amazon.ergo-1.0",
    code = "test-pairing-code";
  const calls = [];
  const server = createBridge({
    apiKey: "test-aws-key",
    pairingCode: code,
    profile,
    send: async (url, opts) => {
      calls.push({ url, opts });
      return Response.json({ choices: [{ message: { content: "43" } }] });
    },
  });
  try {
    await new Promise((ok, fail) =>
      server.once("error", fail).listen(0, "127.0.0.1", ok),
    );
    const base = "http://127.0.0.1:" + server.address().port + "/v1";
    const headers = {
      origin: "https://alexjupiter.github.io",
      authorization: "Bearer " + code,
      "content-type": "application/json",
    };
    const get = (extra) =>
      fetch(base + "/models", { headers: { ...headers, ...extra } });
    assert.equal((await get({ origin: "https://other.invalid" })).status, 403);
    assert.equal((await get({ authorization: "Bearer wrong" })).status, 401);
    const preflight = await fetch(base + "/chat/completions", {
      method: "OPTIONS",
      headers,
    });
    assert.equal(preflight.status, 204);
    assert.equal(
      preflight.headers.get("Access-Control-Allow-Origin"),
      headers.origin,
    );
    assert.deepEqual(await (await get({})).json(), { data: [{ id: profile }] });
    const messages = [{ role: "user", content: "17 plus 26?" }];
    const post = (body) =>
      fetch(base + "/chat/completions", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    assert.equal((await post({ model: "different", messages })).status, 400);
    assert.equal(calls.length, 0);
    const answer = await (await post({ model: profile, messages })).json();
    assert.equal(answer.choices[0].message.content, "43");
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0].url,
      "https://bedrock-runtime.us-west-2.amazonaws.com/openai/v1/chat/completions",
    );
    assert.equal(calls[0].opts.headers.Authorization, "Bearer test-aws-key");
    assert.deepEqual(JSON.parse(calls[0].opts.body), {
      model: profile,
      messages,
      reasoning_effort: "low",
      max_completion_tokens: 8192,
      stream: false,
    });
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
