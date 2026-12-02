import { buildChain, encodeBuild, decodeBuild, importChain } from "./share.mjs";
import {
  models,
  recipes,
  STARTERS,
  emptyState,
  revision,
  family,
  fingerprint,
  restore,
  cases,
  grade,
  eventLabel,
  checkConfig,
  weightLabel,
  targetLabel,
} from "./core.mjs";
import {
  listLocal,
  localRuntime,
  pairBedrock,
  loadWeb,
  parseLocalEndpoint,
} from "./runtime.mjs";
import {
  esc,
  btn,
  home,
  basePage,
  recipesPage,
  recipeDetail,
  lineage,
  chatPage,
  connectView,
} from "./views.mjs";
const $ = (s) => document.querySelector(s),
  KEY = "cauldronai.workspace.v1",
  storeLock = KEY + ".write";
const dialog = $("#dialog"),
  main = $("#main"),
  modal = $("#modal");
let state,
  corrupt = false;
let route = "",
  current = null,
  target = null,
  busy = null,
  workingOn = null,
  runtime = null,
  localList = null,
  toastTimer,
  connectFor = null;
function read() {
  const data = localStorage.getItem(KEY);
  return data ? restore(JSON.parse(data)) : emptyState();
}
try {
  state = read();
} catch {
  state = emptyState();
  corrupt = true;
}
function tell(s) {
  $("#toast").textContent = s;
  $("#toast").classList.add("shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("shown"), 6500);
}
async function mutate(fn) {
  if (corrupt)
    throw Error(
      "Workspace storage is unavailable or damaged. Export it before restoring a backup.",
    );
  const write = () => {
    const fresh = read();
    const value = fn(fresh);
    try {
      localStorage.setItem(KEY, JSON.stringify(fresh));
    } catch {
      throw Error(
        "Couldn’t save on this device. Check browser storage or export a backup.",
      );
    }
    state = fresh;
    return value;
  };
  return navigator.locks ? navigator.locks.request(storeLock, write) : write();
}
function saveFile(filename, data, type = "application/json") {
  const blob = new Blob(
      [typeof data === "string" ? data : JSON.stringify(data, null, 2)],
      { type },
    ),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function go(hash) {
  if (location.hash === "#" + hash) render();
  else location.hash = hash;
}
function ready(n) {
  return n && runtime?.key === fingerprint(n) ? runtime : null;
}
function render() {
  const raw = location.hash.slice(1).split("/");
  route = raw[0] || "discover";
  if (route === "main") route = "discover";
  current =
    state.nodes.find((v) => v.id === raw[1]) ||
    (route === "chat" && !raw[1] ? state.nodes.at(-1) : null);
  if (route === "ergo") {
    const starterIndex = STARTERS.findIndex((s) => s.base === "ergo");
    main.innerHTML = `<section class="panel"><div class="kicker">Amazon Frontier Model Research</div><h1>Amazon Ergo</h1><p>Fork the 1.1T-parameter model, chat through your Amazon Bedrock account, or select a self-hosted checkpoint.</p>${btn("Open Bedrock starter", "starter", starterIndex, "btn primary")} <a href="#base">All base models</a></section>`;
  } else if (route === "build") {
    try {
      const chain = decodeBuild(raw[1]);
      main.innerHTML = sharedView(chain);
    } catch {
      main.innerHTML =
        '<section class="panel"><h1>Invalid build link</h1><p>Ask the sender for a fresh link or an exported build.</p><a href="#discover">Discover models</a></section>';
    }
  } else if (route === "base") main.innerHTML = basePage();
  else if (route === "recipes") main.innerHTML = recipesPage();
  else if (route === "lineage" && current)
    main.innerHTML = lineage(state, current, target);
  else if (route === "chat" && (current || !raw[1]))
    main.innerHTML = chatPage(state, current, ready(current), Boolean(busy));
  else if (route === "discover") main.innerHTML = home(state);
  else
    main.innerHTML =
      '<section class="panel"><h1>Version unavailable</h1><p>This link refers to a version outside this browser workspace. Import its workspace backup or choose a starter.</p><a class="btn primary" href="#discover">Discover models</a></section>';
  document.title =
    ({
      base: "Make a model",
      recipes: "Recipes",
      lineage: current?.name,
      chat: "Chat",
      discover: "Discover",
      ergo: "Amazon Ergo",
    }[route] || "Workshop") + " · CauldronAI";
  for (const a of document.querySelectorAll("nav a,.topmake")) {
    if (a.hash === "#" + route || (route === "lineage" && a.hash === "#base"))
      a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  if (corrupt)
    main.insertAdjacentHTML(
      "afterbegin",
      '<p class="notice">This browser could not open your saved workspace. Export the existing data before importing a backup.</p>',
    );
  if (workingOn && workingOn === current?.id)
    main.insertAdjacentHTML(
      "afterbegin",
      '<p class="notice" role="status">Running model tests… <button class="link" data-act="stop">Stop</button></p>',
    );
}
function sharedView(chain) {
  const leaf = chain.at(-1),
    model = models[leaf.base];
  return `<div class="heading"><span class="kicker">Shared model lineage</span><h1>${esc(leaf.name)}</h1><p>${esc(model.name)} · ${weightLabel(leaf)} · ${targetLabel(leaf)}</p></div><section class="panel"><h2>Recipe history</h2><ol>${chain.map((v) => `<li><strong>${esc(v.name)}</strong> · ${esc(eventLabel(v))}</li>`).join("")}</ol>${btn("Fork into my workspace", "sharedfork", "", "btn primary", "fork")}</section>`;
}
function show(html) {
  modal.innerHTML = html;
  dialog.setAttribute("aria-labelledby", "modal-title");
  if (!dialog.open) dialog.showModal();
}
function close() {
  if (dialog.open) dialog.close();
  localList = null;
  connectFor = null;
}
function connect(n) {
  if (busy) throw Error("Finish the active runtime operation first.");
  connectFor = n.id;
  localList = null;
  show(connectView(n, ready(n)));
}
function status(s) {
  const p = $("#progress");
  if (p) p.textContent = s;
  else tell(s);
}
function failure(e) {
  const msg = e?.message || "The operation could not finish.";
  if (dialog.open && $("#progress")) status(msg);
  else tell(msg);
}
function newDialog(base, parent = null) {
  const m = models[base];
  show(
    `<h2 id="modal-title">${parent ? "Fork this version" : "Start a model lineage"}</h2><p>${esc(m.name)} · ${parent ? "The new branch will keep this version’s recipes." : "Your baseline uses the publisher’s original weights."}</p><form id="name-form" data-base="${base}" data-parent="${parent?.id || ""}"><label>Build name<input id="buildname" required maxlength="80" value="${esc(parent ? parent.name.slice(0, 75) + " fork" : m.name)}" autofocus></label><button class="btn primary" type="submit">${parent ? "Create fork" : "Create baseline"}</button></form>`,
  );
}
async function starter(i, chat) {
  const s = STARTERS[i];
  if (!s) return;
  const id = await mutate((st) => {
    const seq = [
      { change: "base", name: models[s.base].name },
      ...s.steps.map((change, j) => ({
        change,
        name:
          j === s.steps.length - 1 ? s.name : models[s.base].name + " · 4-bit",
      })),
    ];
    let parent = null;
    for (const step of seq) {
      const same = st.nodes.find(
        (n) =>
          n.base === s.base &&
          n.parent === parent &&
          n.change === step.change &&
          n.name === step.name,
      );
      const n = same || revision(st.nodes, { base: s.base, parent, ...step });
      if (!same) st.nodes.push(n);
      parent = n.id;
    }
    return parent;
  });
  go((chat ? "chat/" : "lineage/") + id);
}
function getNode(id) {
  const n = state.nodes.find((v) => v.id === id);
  if (!n) throw Error("This version is unavailable.");
  return n;
}
async function newVersion(fields) {
  const n = await mutate((st) => {
    if (st.nodes.length >= 3000)
      throw Error("Workspace version limit reached. Export a backup.");
    const v = revision(st.nodes, fields);
    st.nodes.push(v);
    return v;
  });
  close();
  go("lineage/" + n.id);
  if (ready(n) && !n.bedrock && !busy) await evaluate(n);
  else tell("Version saved. Configuration checked.");
  return n;
}
async function evaluate(n) {
  const engine = ready(n);
  if (!engine) {
    connect(n);
    return;
  }
  if (busy) throw Error("A runtime request is already in progress.");
  const ctrl = new AbortController();
  busy = ctrl;
  workingOn = n.id;
  render();
  const results = [];
  try {
    for (const [i, c] of cases.entries()) {
      const start = performance.now();
      const output = await engine.complete(
        [{ role: "user", content: c.prompt }],
        512,
        0,
        AbortSignal.any([ctrl.signal, AbortSignal.timeout(180000)]),
      );
      ctrl.signal.throwIfAborted();
      results.push({
        output,
        ms: Math.round(performance.now() - start),
        pass: grade(i, output),
      });
    }
    await mutate((st) => {
      if (!st.nodes.some((v) => v.id === n.id))
        throw Error("This version changed while the tests ran.");
      st.reports[n.id] = {
        suite: 1,
        runtime: engine.label,
        time: new Date().toISOString(),
        results,
      };
    });
    tell(
      "Model tests finished. " +
        results.filter((r) => r.pass).length +
        " of " +
        cases.length +
        " passed.",
    );
  } finally {
    busy = null;
    workingOn = null;
    render();
  }
}
async function connected(engine, n) {
  if (runtime && runtime !== engine) await runtime.close();
  runtime = engine;
  close();
  render();
  if (!state.reports[n.id] && !n.bedrock) await evaluate(n);
  else tell("Runtime connected.");
}
let draftByVersion = new Map();
async function sendChat(n, text) {
  const engine = ready(n);
  if (!engine) {
    connect(n);
    return;
  }
  if (busy) throw Error("A runtime request is already in progress.");
  const history = state.messages[n.id] || [];
  if (history.length > 497)
    throw Error(
      "This conversation is full. Fork the version to start another.",
    );
  const user = { role: "user", content: text };
  const ctrl = new AbortController();
  busy = ctrl;
  render();
  try {
    const reply = await engine.complete(
      [...history.slice(-24), user],
      768,
      0.6,
      AbortSignal.any([ctrl.signal, AbortSignal.timeout(180000)]),
    );
    ctrl.signal.throwIfAborted();
    await mutate((st) => {
      const h = st.messages[n.id] || [];
      if (!st.nodes.some((v) => v.id === n.id) || h.length !== history.length)
        throw Error("The conversation changed in another tab. Please retry.");
      st.messages[n.id] = [...h, user, { role: "assistant", content: reply }];
    });
    draftByVersion.delete(n.id);
  } finally {
    busy = null;
    render();
    if ($("#prompt") && current?.id === n.id)
      $("#prompt").value = draftByVersion.get(n.id) || "";
    const area = $(".messages");
    if (area) area.scrollTop = area.scrollHeight;
  }
}
let pendingBackup = null,
  pendingBuild = null;
async function handle(act, id) {
  const n = state.nodes.find((v) => v.id === id);
  if (act === "close") {
    close();
    return;
  }
  if (act === "stop") {
    busy?.abort();
    return;
  }
  if (act === "backup") {
    saveFile(
      "cauldronai-workspace.json",
      corrupt ? localStorage.getItem(KEY) || "{}" : state,
    );
    return;
  }
  if (act === "import") {
    $("#importfile").click();
    return;
  }
  if (act === "confirmimport") {
    if (!pendingBackup || busy)
      throw Error("Finish the current operation before restoring.");
    const replace = () => {
      localStorage.setItem(KEY, JSON.stringify(pendingBackup));
      state = pendingBackup;
      corrupt = false;
    };
    if (navigator.locks) await navigator.locks.request(storeLock, replace);
    else replace();
    pendingBackup = null;
    draftByVersion.clear();
    if (runtime) await runtime.close();
    runtime = null;
    close();
    go("discover");
    tell("Workspace restored.");
    return;
  }
  if (act === "recipe") {
    if (Object.hasOwn(recipes, id)) show(recipeDetail(id));
    return;
  }
  if (act === "new") {
    if (Object.hasOwn(models, id)) newDialog(id);
    return;
  }
  if (act === "starter" || act === "startchat") {
    await starter(Number(id), act === "startchat");
    return;
  }
  if (act === "open") {
    go("lineage/" + getNode(id).id);
    return;
  }
  if (act === "fork" && n) {
    newDialog(n.base, n);
    return;
  }
  if (act === "toggle" && current && Object.hasOwn(recipes, id)) {
    await newVersion({
      base: current.base,
      parent: current.id,
      change: id,
      name: current.name,
    });
    return;
  }
  if (act === "share" && n) {
    const link =
      location.origin +
      location.pathname +
      "#build/" +
      encodeBuild(state.nodes, n);
    show(
      `<h2 id="modal-title">Share this build</h2><p>Anyone with this link can inspect the base model and recipe history, then fork their own copy. Conversations and evaluations stay on this device.</p><label>Build link<input id="shareurl" readonly value="${esc(link)}"></label>${btn("Copy link", "copylink", "", "btn primary")}<p id="progress" role="status"></p>`,
    );
    return;
  }
  if (act === "copylink") {
    const input = $("#shareurl");
    input.select();
    try {
      await navigator.clipboard.writeText(input.value);
      status("Link copied.");
    } catch {
      status("The link is selected. Use your browser’s copy command.");
    }
    return;
  }
  if (act === "sharedfork") {
    const chain = pendingBuild || decodeBuild(location.hash.split("/")[1]);
    const fork = await mutate((st) => importChain(st, chain));
    close();
    go("lineage/" + fork.id);
    tell("Shared lineage added to your workspace.");
    return;
  }
  if (act === "exportexample" && n?.base === "ergo") {
    const messages = state.messages[n.id];
    if (!messages?.length || messages.at(-1).role !== "assistant")
      throw Error("Finish an Ergo exchange before exporting.");
    saveFile(
      "ergo-example-" + n.id.slice(0, 8) + ".jsonl",
      JSON.stringify({ messages }) + "\n",
      "application/x-ndjson",
    );
    return;
  }
  if (act === "manifest" && n) {
    const ancestry = buildChain(state.nodes, n);
    saveFile("cauldronai-build-" + n.id.slice(0, 8) + ".json", {
      format: "cauldronai.build.v1",
      name: n.name,
      base: models[n.base].repo,
      weights: n.bedrock
        ? "AWS-managed"
        : n.quant
          ? models[n.base].quant
          : models[n.base].repo,
      target:
        n.base === "ergo"
          ? targetLabel(n)
          : n.mac
            ? "Apple silicon / MLX"
            : "Portable",
      ancestry,
      checks: checkConfig(n, state.nodes),
      evaluation: state.reports[n.id] || null,
    });
    return;
  }
  if (act === "connect" && n) {
    connect(n);
    return;
  }
  if (act === "evaluate" && n) {
    await evaluate(n);
    return;
  }
  if (act === "disconnect") {
    if (runtime) await runtime.close();
    runtime = null;
    close();
    render();
    tell("Runtime disconnected.");
    return;
  }
  if (act === "pairbedrock" && n?.bedrock) {
    const button = modal.querySelector('[data-act="pairbedrock"]');
    const code = $("#paircode").value.trim();
    if (!code) throw Error("Enter the pairing code printed by your bridge.");
    button.disabled = true;
    try {
      status("Checking the local bridge…");
      const engine = await pairBedrock(n, code);
      if (dialog.open && connectFor === id) await connected(engine, n);
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (act === "loadweb" && n) {
    if (busy) return;
    busy = new AbortController();
    const button = modal.querySelector('[data-act="loadweb"]');
    button.disabled = true;
    let engine;
    try {
      if (runtime) {
        await runtime.close();
        runtime = null;
      }
      engine = await loadWeb(n, status);
    } finally {
      busy = null;
      button.disabled = false;
    }
    await connected(engine, n);
    return;
  }
  if (act === "findmodels" && n) {
    if (busy) return;
    const url = parseLocalEndpoint($("#endpoint").value),
      token = $("#token").value;
    localList = null;
    $("#bindmodels").replaceChildren();
    status("Checking the server…");
    const items = await listLocal(url, token);
    if (!dialog.open || connectFor !== id) return;
    localList = { url, token, items, id };
    $("#bindmodels").innerHTML =
      `<label>Installed model<select id="installed"><option value="">Choose matching weights…</option>${items.map((s, i) => `<option value="${i}">${esc(s)}</option>`).join("")}</select></label><label class="check"><input type="checkbox" id="match">I confirm this server uses ${esc(models[n.base].name)}, ${weightLabel(n)}${n.mac ? " and MLX on Apple silicon" : ""}.</label>${btn("Connect selected model", "bind", n.id, "btn primary")}`;
    status("");
    return;
  }
  if (act === "bind" && n) {
    const val = $("#installed")?.value;
    if (
      !localList ||
      localList.id !== id ||
      localList.url !== parseLocalEndpoint($("#endpoint").value) ||
      localList.token !== $("#token").value
    )
      throw Error("Check the updated connection details again.");
    if (!val || !$("#match").checked)
      throw Error("Select the matching model and confirm its configuration.");
    const selected = localList.items[Number(val)];
    if (!selected) throw Error("Select an installed model.");
    await connected(
      localRuntime(n, localList.url, localList.token, selected),
      n,
    );
  }
}
document.addEventListener("click", (e) => {
  const trigger = e.target.closest("[data-act]");
  if (trigger) {
    e.preventDefault();
    handle(trigger.dataset.act, trigger.dataset.id).catch(failure);
  } else if (e.target.closest("dialog a[href^='#']")) close();
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "name-form") {
    const parent = f.dataset.parent || null;
    newVersion({
      base: f.dataset.base,
      parent,
      change: parent ? "fork" : "base",
      name: $("#buildname").value,
    }).catch(failure);
  }
  if (f.id === "chat-form" && current) {
    const t = $("#prompt").value.trim();
    if (t) {
      draftByVersion.set(current.id, t);
      sendChat(current, t).catch(failure);
    }
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "modelsearch") {
    const q = e.target.value.trim().toLowerCase();
    document
      .querySelectorAll("[data-search]")
      .forEach((el) => (el.hidden = !el.dataset.search.includes(q)));
  }
  if (e.target.id === "prompt" && current)
    draftByVersion.set(current.id, e.target.value);
  if (["endpoint", "token"].includes(e.target.id) && localList) {
    localList = null;
    $("#bindmodels").replaceChildren();
  }
});
document.addEventListener("change", async (e) => {
  try {
    if (e.target.id === "compare") {
      target = e.target.value;
      render();
    }
    if (e.target.id === "importfile") {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      if (file.size > 5_000_000)
        throw Error("Choose a workspace smaller than 5 MB.");
      const data = JSON.parse(await file.text());
      if (data.format === "cauldronai.build.v1") {
        const verified = restore({ schema: 1, nodes: data.ancestry });
        if (
          !verified.nodes.length ||
          !verified.nodes.every(
            (v, i) => v.parent === (i ? verified.nodes[i - 1].id : null),
          )
        )
          throw Error("Invalid build ancestry.");
        pendingBuild = verified.nodes;
        show(
          `<h2 id="modal-title">Import this build?</h2><p>Add a fork of ${esc(pendingBuild.at(-1).name)} and its ${pendingBuild.length} versions to your workspace.</p>${btn("Fork into my workspace", "sharedfork", "", "btn primary")}`,
        );
        return;
      }
      pendingBackup = restore(data);
      show(
        `<h2 id="modal-title">Restore this workspace?</h2><p>This backup contains ${pendingBackup.nodes.length} versions. Restoring replaces the versions, reports and conversations currently saved in this browser.</p><div class="actions">${btn("Export current workspace", "backup")}${btn("Restore backup", "confirmimport", "", "btn primary")}</div>`,
      );
    }
  } catch (e) {
    failure(e);
  }
});
dialog.addEventListener("close", () => {
  localList = null;
  connectFor = null;
  pendingBackup = null;
  pendingBuild = null;
  modal.replaceChildren();
  if ($("#prompt") && current)
    $("#prompt").value = draftByVersion.get(current.id) || "";
});
dialog.addEventListener("cancel", (e) => {
  if (busy && $("#progress")) e.preventDefault();
});
window.addEventListener("hashchange", () => {
  close();
  target = null;
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});
window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    try {
      state = read();
      render();
    } catch {
      tell("Could not read the changed workspace.");
    }
  }
});
render();
