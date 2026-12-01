import { models, revision } from "./core.mjs";
function buildChain(nodes, leaf) {
  const index = new Map(nodes.map((n) => [n.id, n])),
    chain = [];
  for (let n = leaf; n; n = index.get(n.parent)) chain.push(n);
  return chain.reverse();
}
function encodeBuild(nodes, n) {
  const steps = buildChain(nodes, n).map((v) => [v.change, v.name]);
  const data = JSON.stringify([1, n.base, steps]);
  const bytes = new TextEncoder().encode(data);
  if (bytes.length > 10000 || steps.length > 180)
    throw Error(
      "This history is too large for a link. Use Export build to share it as a file.",
    );
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
function decodeBuild(value) {
  if (
    typeof value !== "string" ||
    value.length > 14000 ||
    !/^[\w-]+$/.test(value)
  )
    throw Error("Invalid build link.");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(
      atob(value.replaceAll("-", "+").replaceAll("_", "/")),
      (x) => x.charCodeAt(0),
    ),
  );
  const [v, base, steps] = JSON.parse(text);
  if (
    v !== 1 ||
    !Object.hasOwn(models, base) ||
    !Array.isArray(steps) ||
    !steps.length ||
    steps.length > 180
  )
    throw Error("Unsupported build link.");
  const chain = [];
  for (const step of steps) {
    if (
      !Array.isArray(step) ||
      step.length !== 2 ||
      typeof step[1] !== "string"
    )
      throw Error("Invalid recipe history.");
    const [change, name] = step;
    chain.push(
      revision(chain, {
        id: "shared-" + chain.length,
        parent: chain.at(-1)?.id || null,
        base,
        change,
        name,
      }),
    );
  }
  return chain;
}
function importChain(state, chain) {
  if (state.nodes.length + chain.length + 1 > 3000)
    throw Error("Workspace version limit reached.");
  let parent = null;
  for (const item of chain) {
    const same = state.nodes.find(
      (v) =>
        v.parent === parent &&
        v.base === item.base &&
        v.name === item.name &&
        v.change === item.change,
    );
    const n =
      same ||
      revision(state.nodes, {
        parent,
        base: item.base,
        change: item.change,
        name: item.name,
      });
    if (!same) state.nodes.push(n);
    parent = n.id;
  }
  const leaf = chain.at(-1),
    fork = revision(state.nodes, {
      base: leaf.base,
      change: "fork",
      parent,
      name: leaf.name.slice(0, 75) + " fork",
    });
  state.nodes.push(fork);
  return fork;
}
export { buildChain, encodeBuild, decodeBuild, importChain };
