import {
  models,
  recipes,
  STARTERS,
  eventLabel,
  family,
  checkConfig,
  cases,
  macCommands,
  availableRecipes,
  weightLabel,
  browserWeights,
  weightSource,
  targetLabel,
} from "./core.mjs";
import { canUseWeb } from "./runtime.mjs";
const entities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => entities[c]);
}
const paths = {
  layers: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  laptop:
    '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M2 19h20"/>',
  fork: '<circle cx="7" cy="5" r="2"/><circle cx="17" cy="6" r="2"/><circle cx="7" cy="19" r="2"/><path d="M7 7v10m0-4c7 0 10-1 10-5"/>',
  chat: '<path d="M20 14a3 3 0 0 1-3 3H9l-5 4V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>',
};
function icon(key) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[key] || paths.cpu}</svg>`;
}
function btn(text, act, id = "", kind = "btn", glyph = "") {
  return `<button class="${kind}" data-act="${act}" data-id="${esc(id)}">${glyph ? icon(glyph) : ""}${esc(text)}</button>`;
}
function crumbs(last) {
  return `<div class="crumb"><a href="#discover">Discover</a><span>/</span>${esc(last)}</div>`;
}
function heading(title, desc) {
  return `<div class="heading"><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>`;
}
function recipeCard(key, action = "recipe", applied = false) {
  const r = recipes[key];
  return `<button class="recipe" data-act="${action}" data-id="${key}"><span class="recipe-icon ${key}">${icon(r.icon)}</span><span class="recipe-copy"><small>${r.type}</small><strong>${r.name}</strong><span>${esc(r.description)}</span></span>${action === "toggle" ? `<span class="pill">${applied ? "Remove" : "Add"}</span>` : ""}</button>`;
}
function modelTree(base) {
  const m = models[base];
  const child = m.web ? browserWeights(base) : m.quant;
  const branch = m.web ? "4-bit · WebGPU" : m.format;
  const nodeLink = (repo, label, gb) =>
    `<a href="https://huggingface.co/${repo}/tree/main" target="_blank" rel="noopener"><span>${label}</span><strong>≈${gb} GB</strong></a>`;
  return `<ul class="weight-tree" aria-label="Model weight lineage"><li>
    ${nodeLink(m.repo, "Base model", m.baseGB)}
    <small>Publisher’s original weights</small>
    <ul><li>${nodeLink(child, branch, m.quantGB)}
    <small>${m.web ? "Smaller download for this browser" : "Lower-precision checkpoint"}</small></li></ul></li></ul>`;
}
function modelCard(base, title, action, secondary) {
  const m = models[base];
  return `<article class="card model-card model-${base}"><img alt="" src="./assets/${m.image || base}.webp" width="660" height="257">
    <div class="cardbody"><span class="cardmeta">${m.maker} · ${m.params}</span>
    <h3>${esc(title)}</h3>${modelTree(base)}
    <p class="model-fit">${m.web ? "Estimated GPU memory: " + m.gpuGB + " GB." : m.hint}</p>
    <details class="model-specs"><summary>Model details</summary><dl class="spec">${m.region ? `<dt>Origin</dt><dd>${m.flag} ${m.region}</dd>` : ""}<dt>Inputs</dt><dd>${m.inputs}</dd><dt>Licence</dt><dd>${m.licence || "Apache 2.0"}</dd></dl>${m.web ? `<p>${m.hint}</p>` : ""}</details>
    <div class="actions">${action}${secondary || ""}</div></div></article>`;
}
function catalogue() {
  const cards = STARTERS.map((s, index) => {
    const m = models[s.base];
    const label = m.web
      ? "Use 4-bit in browser"
      : s.base === "ergo"
        ? "Open Bedrock starter"
        : "Open MLX starter";
    return modelCard(
      s.base,
      m.name,
      btn(label, m.web ? "startchat" : "starter", index, "btn primary"),
      btn("Start from base", "new", s.base, "link"),
    );
  });
  const group = (web) =>
    cards
      .filter((_, i) => Boolean(models[STARTERS[i].base].web) === web)
      .join("");
  return `<div class="cards basecards standard-models">${group(true)}</div>
    <details class="larger-models"><summary>Models for larger hardware and cloud</summary><p>Explore Inkling Small and Amazon Ergo with a high-memory server or a supported cloud runtime.</p>
    <div class="cards basecards">${group(false)}</div></details>`;
}
const sizeGuide =
  "Choose a 4-bit branch for a 16 GB Apple silicon Mac. Quantisation uses fewer bits per weight, so your browser only downloads the smaller model. The tree shows download sizes. The GPU memory estimate includes room for a 4,096-token conversation.";
function home(state) {
  const recent = [...state.nodes]
    .reverse()
    .filter((n) => !state.nodes.some((k) => k.parent === n.id))
    .slice(0, 6);
  const recentRecipes = [
    ...new Set(
      [...state.nodes]
        .reverse()
        .filter((n) => Object.hasOwn(recipes, n.change))
        .map((n) => n.change),
    ),
  ];
  return `<section class="hero"><img class="hero-art" src="./assets/workshop.webp" alt="" fetchpriority="high"><div class="hero-copy"><span class="eyebrow"><span class="tiny-line"></span> Open-weight model workshop</span><h1>Make your own<br><em>unique AI.</em></h1><p>Choose a base model, try a recipe, and see what changes with every version.</p><div class="actions"><a href="#base" class="btn lime">${icon("plus")} Make a model</a><a href="#recipes" class="btn darkghost">Explore recipes</a></div></div></section>
  ${recent.length ? `<section class="section"><div class="sectionhead"><h2>Recently made models</h2><span class="muted">On this device</span></div><div class="cards">${recent.map((n) => modelCard(n.base, n.name, btn("Open lineage", "open", n.id, "btn"))).join("")}</div></section>` : ""}
  <section class="section"><div class="sectionhead"><h2>Starter models</h2></div><p class="size-guide">${sizeGuide}</p>${catalogue()}</section>
  <section class="section"><div class="sectionhead"><h2>${recentRecipes.length ? "Recently used recipes" : "Recipes"}</h2><a href="#recipes">View recipes</a></div><div class="recipes">${(recentRecipes.length ? recentRecipes : Object.keys(recipes)).map((k) => recipeCard(k)).join("")}</div></section>`;
}
function basePage() {
  return (
    crumbs("Make a model") +
    heading("Choose a base model", sizeGuide) +
    catalogue()
  );
}
function recipesPage() {
  return (
    crumbs("Recipes") +
    heading("Recipes", "Choose a recipe for a compatible model lineage.") +
    `<div class="recipes">${Object.keys(recipes)
      .map((k) => recipeCard(k))
      .join("")}</div>`
  );
}
function recipeDetail(k) {
  const r = recipes[k];
  return `<span class="recipe-icon ${k}">${icon(r.icon)}</span><h2 id="modal-title">${r.name}</h2><p>${r.description}</p><h3>What changes</h3><p>${r.tradeoff}</p><a class="btn primary" href="${k === "bedrock" ? "#ergo" : "#base"}">${k === "bedrock" ? "Open Amazon Ergo" : "Choose a base model"}</a>`;
}
function tree(state, n) {
  const nodes = family(state.nodes, n),
    children = new Map(),
    nums = new Map(nodes.map((v, i) => [v.id, i + 1]));
  for (const a of nodes) {
    if (!children.has(a.parent)) children.set(a.parent, []);
    children.get(a.parent).push(a);
  }
  const stack = [[nodes[0], 0]],
    rows = [];
  while (stack.length) {
    const [v, depth] = stack.pop();
    rows.push(
      `<a class="node ${v.id === n.id ? "selected" : ""}" style="--level:${Math.min(depth, 6)}" href="#lineage/${v.id}" ${v.id === n.id ? 'aria-current="true"' : ""}><span class="node-dot"></span><span class="vnum">v${nums.get(v.id)}</span><span><b>${esc(v.name)}</b><small>${esc(eventLabel(v))}${v.parent ? " · from v" + nums.get(v.parent) : ""}</small></span></a>`,
    );
    for (const kid of [...(children.get(v.id) || [])].reverse())
      stack.push([kid, depth + 1]);
  }
  return `<div class="tree">${rows.join("")}</div>`;
}
function record(state, n) {
  const config = checkConfig(n, state.nodes),
    report = state.reports[n.id];
  return `<section class="panel"><div class="sectionhead"><h2>Evaluations</h2><span class="pill">${config.filter((x) => x.pass).length}/${config.length} config checks</span></div><details><summary>Configuration checks</summary>${config.map((c) => `<p>${c.pass ? "✓" : "×"} ${c.label}</p>`).join("")}</details>
  ${report ? `<h3>${report.results.filter((r) => r.pass).length} of ${cases.length} prompts passed</h3><p class="muted">${esc(report.runtime)} · ${esc(new Date(report.time).toLocaleString())}</p>${report.results.map((r, i) => `<details><summary>${r.pass ? "Pass" : "Fail"} · ${cases[i].label} <small>${(r.ms / 1000).toFixed(1)} s</small></summary><p>${esc(cases[i].prompt)}</p><p>Expected <code>${esc(cases[i].expected)}</code></p><pre>${esc(r.output)}</pre></details>`).join("")}` : `<p>Model tests are pending. Connect a runtime to measure arithmetic, instruction following and JSON output.</p>`}
  ${btn(report ? "Run model tests again" : "Run model tests", "evaluate", n.id)}</section>`;
}
function comparison(state, n, target) {
  const options = family(state.nodes, n).filter((v) => v.id !== n.id);
  if (!options.length) return "";
  const other =
    options.find((v) => v.id === target) ||
    options.find((v) => v.id === n.parent) ||
    options[0];
  const report = (v) => {
    const r = state.reports[v.id];
    return r
      ? r.results.filter((x) => x.pass).length +
          "/" +
          cases.length +
          " · " +
          r.runtime
      : "Pending";
  };
  const rows = [
    ["Weights", weightLabel(other), weightLabel(n)],
    ["Runtime target", targetLabel(other), targetLabel(n)],
    ["Model tests", report(other), report(n)],
  ];
  return `<section class="panel"><h2>Compare versions</h2><label>Compare this version with<select id="compare">${options.map((v, i) => `<option value="${v.id}" ${v.id === other.id ? "selected" : ""}>${esc(v.name)} · ${esc(eventLabel(v))} · ${v.id.slice(0, 6)}</option>`).join("")}</select></label><div class="table-wrap"><table><thead><tr><th></th><th>${esc(other.name)}</th><th>${esc(n.name)} (selected)</th></tr></thead><tbody>${rows.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>`;
}
function lineage(state, n, target) {
  const m = models[n.base];
  return (
    crumbs("Model lineage") +
    `<div class="heading wide"><div><div class="kicker">${esc(m.name)} / Model lineage</div><h1>${esc(n.name)}</h1></div><div class="actions">${btn("Share build", "share", n.id)}${btn("Fork version", "fork", n.id, "btn", "fork")}<a class="btn primary" href="#chat/${n.id}">${icon("chat")} Chat</a></div></div>
  <section class="panel treemain"><div class="sectionhead"><h2>Version tree</h2><span class="muted">${family(state.nodes, n).length} versions</span></div>${tree(state, n)}</section>
  <div class="split"><div><section class="panel"><h2>Change this version</h2><p>Adding or removing a recipe creates a child of the selected version.</p>${availableRecipes(
    n,
  )
    .map((k) => recipeCard(k, "toggle", n[k]))
    .join("")}</section>${comparison(state, n, target)}</div>
  <div><section class="panel"><h2>Selected build</h2><dl class="spec"><dt>Base</dt><dd>${m.name}</dd><dt>Weights</dt><dd>${weightLabel(n)}</dd><dt>Target</dt><dd>${targetLabel(n)}</dd></dl><div class="actions"><a href="https://huggingface.co/${weightSource(n)}" target="_blank" rel="noopener">${n.bedrock ? "Open-weight release" : "Weight source"}</a>${btn("Export build", "manifest", n.id, "link")}</div>${n.base === "ergo" ? `<details><summary>Fine-tuning Ergo</summary><p>Fine-tune a checkpoint on multi-accelerator infrastructure with <a href="https://aws.amazon.com/sagemaker/ai/model-customization/" target="_blank" rel="noopener">Amazon SageMaker AI</a>. Training jobs and datasets are managed in your AWS account.</p></details>` : ""}${n.mac ? `<details><summary>Run this build on Mac</summary><p>${m.hint} Run in a terminal on an Apple silicon Mac. The first launch downloads weights.</p><pre>${esc(macCommands(n))}</pre></details>` : ""}</section>${record(state, n)}</div></div>`
  );
}
function chatPage(state, n, ready, busy) {
  if (!n)
    return (
      crumbs("Chat") +
      heading(
        "Chat with a model",
        "Choose a starter to open its own conversation, or make a model from scratch.",
      ) +
      `<p class="size-guide">${sizeGuide}</p>` +
      catalogue()
    );
  const messages = state.messages[n.id] || [];
  return (
    crumbs("Chat") +
    heading("Chat", "A separate conversation for each model version.") +
    `<div class="chatlayout"><aside class="panel"><h2>Models</h2><label>Search versions<input id="modelsearch" type="search" placeholder="Search by model or build"></label><div class="picker">${[
      ...state.nodes,
    ]
      .reverse()
      .map(
        (v) =>
          `<a href="#chat/${v.id}" data-search="${esc((v.name + " " + models[v.base].name + " " + eventLabel(v)).toLowerCase())}" class="${v.id === n.id ? "active" : ""}"><b>${esc(v.name)}</b><small>${esc(eventLabel(v))} · ${v.id.slice(0, 6)}</small></a>`,
      )
      .join("")}</div></aside>
  <section class="panel chatbox"><div class="sectionhead"><div><h2>${esc(n.name)}</h2><a href="#lineage/${n.id}">View lineage</a></div>${btn(ready ? "Runtime connected" : "Connect runtime", "connect", n.id)}</div>${n.bedrock ? `<p class="muted">Messages go to Amazon Bedrock and use your AWS account.</p>` : ""}${canUseWeb(n) && !ready ? `<div class="browser-load"><p>Download ≈${models[n.base].quantGB} GB once. The model runs on this device with WebGPU.</p>${btn("Load browser model", "webdialog", n.id, "btn primary")}</div>` : ""}<div class="messages">${messages.length ? messages.map((m) => `<div class="bubble ${m.role}"><b>${m.role === "user" ? "You" : esc(n.name)}</b><p>${esc(m.content)}</p></div>`).join("") : `<p class="emptychat">${ready ? "Send your first message." : "Connect a runtime to send your first message."}</p>`}</div><form id="chat-form"><label>Message<textarea id="prompt" rows="2" maxlength="16000" required placeholder="Ask your model a question…"></textarea></label><div class="sendrow">${busy ? btn("Stop", "stop") : ""}<button type="submit" class="btn primary" ${busy ? "disabled" : ""}>${busy ? "Working…" : "Send message"}</button></div></form>${n.base === "ergo" && messages.length ? `<details><summary>Use replies for fine-tuning</summary><p>Export this conversation as one chat-format JSONL example. Review it before adding it to a training dataset.</p>${btn("Export training example", "exportexample", n.id)}</details>` : ""}</section></div>`
  );
}
function connectView(n, ready) {
  const m = models[n.base];
  return `<h2 id="modal-title">Connect a runtime</h2><p>${esc(n.name)} · ${weightLabel(n)} · ${targetLabel(n)}</p>${ready ? `<p class="notice">Connected to ${esc(ready.label)}</p>${btn("Disconnect", "disconnect")}` : ""}
  ${canUseWeb(n) ? `<div class="connection"><h3>Run in this browser</h3><p>Download approximately ${m.quantGB} GB of weights the first time. WebGPU runs the model on this device.</p>${btn("Load browser model", "loadweb", n.id, "btn primary")}</div>` : ""}
  ${n.bedrock ? `<div class="connection"><h3>Connect to Amazon Bedrock</h3><p>Chat history and evaluation prompts go to AWS using your account. Connecting only pairs the bridge. Sending a message or running the three evaluation prompts incurs AWS usage.</p><details><summary>Set up the local bridge</summary><p>Download the <a href="./ergo-bridge.mjs" download>CauldronAI bridge</a>. Set <code>AWS_BEARER_TOKEN_BEDROCK</code> in your terminal, then run the downloaded file with Node.js 22 or later.</p><pre>node ~/Downloads/ergo-bridge.mjs</pre><p>The bridge prints a pairing code. <a href="https://github.com/AlexJupiter/CauldronAI#amazon-ergo" target="_blank" rel="noopener">Setup and AWS permissions</a></p></details><label>Bridge pairing code<input id="paircode" type="password" autocomplete="off"></label>${btn("Pair with Bedrock bridge", "pairbedrock", n.id, "btn primary")}</div>` : `<div class="connection"><h3>Use a local model server</h3><p>${n.base === "ergo" ? "Connect to an OpenAI-compatible GPU server through a local port forward. Select the Ergo checkpoint shown for this build." : 'Start an OpenAI-compatible server on this computer with the matching weights. Enable CORS for this site and use authentication where supported. <a href="https://lmstudio.ai/docs/developer/core/server/settings" target="_blank" rel="noopener">LM Studio setup</a>'}</p><label>Server address<input id="endpoint" value="http://127.0.0.1:1234/v1" type="url"></label><label>Server token (if required)<input id="token" type="password" autocomplete="off"></label>${btn("Find installed models", "findmodels", n.id)}<div id="bindmodels"></div></div>`}<div id="progress" role="status"></div>`;
}
export {
  esc,
  btn,
  home,
  basePage,
  recipesPage,
  recipeDetail,
  lineage,
  chatPage,
  connectView,
  crumbs,
};
