import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  emptyState,
  revision,
  restore,
  checkConfig,
  family,
  grade,
  macCommands,
} from "../docs/core.mjs";
import {
  parseLocalEndpoint,
  listLocal,
  localRuntime,
  canUseWeb,
} from "../docs/runtime.mjs";
import { home, basePage, lineage, chatPage } from "../docs/views.mjs";
const state = emptyState();
function add(args) {
  const n = revision(state.nodes, { base: "qwen", ...args });
  state.nodes.push(n);
  return n;
}
const root = add({ name: "My <model>" }),
  quant = add({ parent: root.id, change: "quant" }),
  mac = add({ parent: quant.id, change: "mac" }),
  fork = add({ parent: root.id, change: "fork" }),
  remove = add({ parent: quant.id, change: "quant" });
test("immutable branches and recipe removal", () => {
  assert.equal(root.quant, false);
  assert.equal(quant.quant, true);
  assert.equal(mac.mac, true);
  assert.equal(remove.quant, false);
  assert.equal(fork.quant, false);
  assert.equal(family(state.nodes, fork).length, 5);
  assert.ok(checkConfig(mac, state.nodes).every((c) => c.pass));
});
test("backup round trip validates ancestry, configuration and reports", () => {
  assert.deepEqual(restore(JSON.parse(JSON.stringify(state))), state);
  const bad = structuredClone(state);
  bad.nodes[1].parent = bad.nodes[1].id;
  assert.throws(() => restore(bad));
  const changed = structuredClone(state);
  changed.nodes[1].quant = false;
  assert.throws(() => restore(changed));
  assert.throws(() => restore({ ...state, reports: { [root.id]: {} } }));
});
test("smoke tests grade actual content", () => {
  assert.equal(grade(0, "<think>working</think>43"), true);
  assert.equal(grade(0, "43 or 42"), false);
  assert.equal(grade(1, "Violet"), false);
  assert.equal(grade(2, '{ "ok" : true }'), true);
  assert.equal(grade(2, '{"ok":1}'), false);
});
test("runtime choices follow the checkpoint and target", () => {
  assert.ok(canUseWeb(quant));
  assert.equal(canUseWeb(root), false);
  assert.equal(canUseWeb(mac), false);
  assert.match(macCommands(mac), /mlx-community\/Qwen3-4B-4bit/);
  assert.match(macCommands(root), /Qwen\/Qwen3-4B/);
});
test("views distinguish pending reports and escape user names", () => {
  assert.match(home(emptyState()), /Starter models/);
  assert.match(basePage(), /Thinking Machines Lab/);
  assert.match(lineage(state, root), /Model tests are pending/);
  assert.ok(!lineage(state, root).includes("My <model>"));
  assert.match(chatPage(state, root, null, false), /Connect runtime/);
});
test("local connections reject remote hosts and embedded credentials", () => {
  assert.equal(
    parseLocalEndpoint("http://localhost:1234"),
    "http://localhost:1234/v1",
  );
  for (const v of [
    "https://example.com/v1",
    "http://localhost.example.com/v1",
    "http://user:pw@127.0.0.1:8080",
    "http://localhost:1234/other",
  ])
    assert.throws(() => parseLocalEndpoint(v));
});
test("local runtime discovers a model and sends a real HTTP completion request", async () => {
  let posted;
  const server = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, "Bearer test-only");
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/v1/models") {
      res.end(JSON.stringify({ data: [{ id: "fixture-q4" }] }));
      return;
    }
    assert.equal(req.url, "/v1/chat/completions");
    let data = "";
    for await (const chunk of req) data += chunk;
    posted = JSON.parse(data);
    res.end(
      JSON.stringify({
        choices: [{ message: { content: "fixture response" } }],
      }),
    );
  });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const url = "http://127.0.0.1:" + server.address().port + "/v1";
    assert.deepEqual(await listLocal(url, "test-only"), ["fixture-q4"]);
    const runtime = localRuntime(quant, url, "test-only", "fixture-q4");
    assert.equal(
      await runtime.complete([{ role: "user", content: "test" }], 32, 0),
      "fixture response",
    );
    assert.equal(posted.model, "fixture-q4");
    assert.equal(posted.max_tokens, 32);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

import { encodeBuild, decodeBuild, importChain } from "../docs/share.mjs";
test("shareable lineage round-trips unicode names and omits private conversations", () => {
  const st = emptyState();
  const root = revision([], { base: "mistral", name: "Café 🧪" });
  st.nodes.push(root);
  const child = revision(st.nodes, {
    base: "mistral",
    change: "quant",
    name: "4-bit Δ",
    parent: root.id,
  });
  st.nodes.push(child);
  st.messages[child.id] = [{ role: "user", content: "private prompt" }];
  const token = encodeBuild(st.nodes, child),
    chain = decodeBuild(token);
  assert.equal(chain.at(-1).name, "4-bit Δ");
  assert.equal(chain.at(-1).quant, true);
  assert.ok(!JSON.stringify(chain).includes("private prompt"));
  const other = emptyState(),
    fork = importChain(other, chain);
  assert.equal(other.nodes.length, 3);
  assert.equal(fork.change, "fork");
  assert.equal(fork.quant, true);
  assert.throws(() => decodeBuild("broken%"));
});
