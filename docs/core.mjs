export const models = {
  ergo: {
    name: "Amazon Ergo",
    maker: "Amazon Frontier Model Research",
    region: "United States",
    flag: "🇺🇸",
    repo: "Amazon-FMR/Ergo-bf16",
    quant: "Amazon-FMR/Ergo",
    params: "1.1T · 55B active",
    inputs: "Text",
    baseGB: "2,220",
    quantGB: "626",
    format: "MXFP4",
    licence: "Amazon Ergo Open-Weights License",
    image: "workshop",
    hint: "Use Amazon Bedrock from your laptop or serve the weights on a multi-GPU system.",
  },
  inkling: {
    name: "Inkling Small",
    maker: "Thinking Machines Lab",
    region: "United States",
    flag: "🇺🇸",
    repo: "thinkingmachines/Inkling-Small",
    quant: "mlx-community/Inkling-Small-mlx-4bit",
    params: "276B · 12B active",
    inputs: "Text, image, audio",
    baseGB: "532",
    quantGB: "153",
    format: "MLX 4-bit",
    hint: "The 4-bit model needs a high-memory workstation.",
  },
  mistral: {
    name: "Mistral 7B Instruct",
    maker: "Mistral AI",
    region: "France",
    flag: "🇫🇷",
    repo: "mistralai/Mistral-7B-Instruct-v0.3",
    quant: "mlx-community/Mistral-7B-Instruct-v0.3-4bit",
    web: "Mistral-7B-Instruct-v0.3",
    params: "7B · dense",
    inputs: "Text",
    baseGB: "14.5",
    quantGB: "4.08",
    gpuGB: "4.57–5.62",
    hint: "An instruction-tuned model for longer answers and writing tasks.",
  },
  smol: {
    name: "SmolLM2 360M Instruct",
    maker: "Hugging Face",
    repo: "HuggingFaceTB/SmolLM2-360M-Instruct",
    quant: "Irfanuruchi/SmolLM2-360M-Instruct-MLX-4bit",
    web: "SmolLM2-360M-Instruct",
    params: "360M · dense",
    inputs: "Text",
    baseGB: "0.72",
    quantGB: "0.21",
    gpuGB: "0.38–0.58",
    image: "inkling",
    hint: "A small instruction model for quick first runs and simple prompts.",
  },
  qwen: {
    name: "Qwen3 4B",
    maker: "Qwen",
    region: "China",
    flag: "🇨🇳",
    repo: "Qwen/Qwen3-4B",
    quant: "mlx-community/Qwen3-4B-4bit",
    web: "Qwen3-4B",
    params: "4B · dense",
    inputs: "Text",
    baseGB: "8.04",
    quantGB: "2.28",
    gpuGB: "3.43–4.33",
    hint: "A reasoning model for multi-step questions and code.",
  },
};
export const recipes = {
  bedrock: {
    name: "Run Ergo on Amazon Bedrock",
    type: "Runtime",
    icon: "cpu",
    description:
      "Use your AWS account to chat with Ergo and evaluate responses.",
    tradeoff:
      "AWS runs inference and bills your account for each request. The Mac runs a local connection to Bedrock.",
  },
  quant: {
    name: "4-bit quantisation",
    type: "Optimisation",
    icon: "layers",
    description: "Use fewer bits per weight so the model takes up less space.",
    tradeoff:
      "Smaller downloads and lower memory use. Some answers may change, so compare the results with your baseline.",
  },
  mac: {
    name: "Run locally on Mac",
    type: "Runtime",
    icon: "laptop",
    description: "Run inference on your own Apple silicon using MLX.",
    tradeoff:
      "Prompts stay on your machine. Speed and maximum context depend on your available unified memory.",
  },
};
export const STARTERS = [
  { base: "smol", name: "SmolLM2 360M · 4-bit", steps: ["quant"] },
  { base: "qwen", name: "Qwen3 4B · 4-bit", steps: ["quant"] },
  { base: "mistral", name: "Mistral 7B · 4-bit", steps: ["quant"] },
  { base: "inkling", name: "Inkling Small · 4-bit", steps: ["quant"] },
  { base: "ergo", name: "Amazon Ergo · Bedrock", steps: ["bedrock"] },
];
export function availableRecipes(n) {
  if (n.base !== "ergo") return ["quant", "mac"];
  if (n.bedrock) return ["bedrock"];
  return n.quant ? ["quant"] : ["quant", "bedrock"];
}
export function weightLabel(n) {
  if (n.bedrock) return "AWS-managed";
  if (n.base === "ergo") return n.quant ? "MXFP4" : "BF16";
  return n.quant ? "4-bit" : "Original precision";
}
export function browserWeights(base) {
  return "mlc-ai/" + models[base].web + "-q4f16_1-MLC";
}
export function weightSource(n) {
  if (!n.quant) return models[n.base].repo;
  return models[n.base].web && !n.mac
    ? browserWeights(n.base)
    : models[n.base].quant;
}
export function targetLabel(n) {
  if (n.bedrock) return "Amazon Bedrock";
  if (n.base === "ergo") return "Self-hosted GPU server";
  if (n.quant && !n.mac && models[n.base].web)
    return "WebGPU or compatible server";
  return n.mac ? "Apple silicon · MLX" : "Portable";
}
export const emptyState = () => ({
  schema: 1,
  nodes: [],
  messages: {},
  reports: {},
});
export function fingerprint(n) {
  if (n.bedrock) return "ergo/bedrock";
  return [n.base, n.quant ? "4bit" : "native", n.mac ? "mlx" : "portable"].join(
    "/",
  );
}
export function revision(
  nodes,
  {
    base,
    parent = null,
    change = "base",
    name,
    id = crypto.randomUUID(),
    time = new Date().toISOString(),
  },
) {
  if (
    !Object.hasOwn(models, base) ||
    !["base", "quant", "mac", "bedrock", "fork"].includes(change)
  )
    throw Error("Unknown model or recipe.");
  const source = parent && nodes.find((n) => n.id === parent);
  if (
    (parent && (!source || source.base !== base || change === "base")) ||
    (!parent && change !== "base")
  )
    throw Error("Select a valid parent version.");
  if (source && change !== "fork" && !availableRecipes(source).includes(change))
    throw Error("This recipe is unavailable for the selected build.");
  const title = String(name ?? models[base].name).trim();
  if (!title || title.length > 80)
    throw Error("Use a build name between 1 and 80 characters.");
  return {
    id,
    parent,
    base,
    change,
    name: title,
    quant: change === "quant" ? !source.quant : Boolean(source?.quant),
    mac: change === "mac" ? !source.mac : Boolean(source?.mac),
    ...(base === "ergo" && {
      bedrock:
        change === "bedrock" ? !source.bedrock : Boolean(source?.bedrock),
    }),
    time,
  };
}
export function eventLabel(n) {
  if (n.change === "base") return "Base model";
  if (n.change === "fork") return "Fork";
  return (n[n.change] ? "Added " : "Removed ") + recipes[n.change].name;
}
export function family(nodes, node) {
  const roots = new Map();
  for (const n of nodes) roots.set(n.id, n.parent ? roots.get(n.parent) : n.id);
  return nodes.filter((n) => roots.get(n.id) === roots.get(node.id));
}
export function checkConfig(n, nodes) {
  return [
    { label: "Base model in catalogue", pass: Object.hasOwn(models, n.base) },
    {
      label: "Parent and recipe history consistent",
      pass: (() => {
        try {
          const expected = revision(nodes, n);
          return expected.quant === n.quant && expected.mac === n.mac;
        } catch {
          return false;
        }
      })(),
    },
    {
      label: "Weight source specified",
      pass: Boolean(n.quant ? models[n.base]?.quant : models[n.base]?.repo),
    },
  ];
}
export const cases = [
  {
    label: "Arithmetic",
    prompt: "What is 17 plus 26? Respond with only the integer.",
    expected: "43",
  },
  {
    label: "Instruction following",
    prompt: "Return only the word violet in lowercase.",
    expected: "violet",
  },
  {
    label: "Structured output",
    prompt:
      "Return a JSON object with exactly one key named ok and the boolean value true. No other text.",
    expected: '{"ok":true}',
  },
];
export function grade(i, output) {
  const answer = output.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (i !== 2) return answer === cases[i].expected;
  try {
    const parsed = JSON.parse(answer);
    return parsed?.ok === true && Object.keys(parsed).length === 1;
  } catch {
    return false;
  }
}
export function restore(raw) {
  if (
    !raw ||
    raw.schema !== 1 ||
    !Array.isArray(raw.nodes) ||
    raw.nodes.length > 3000
  )
    throw Error("Unsupported or damaged workspace.");
  const state = emptyState(),
    seen = new Set();
  for (const item of raw.nodes) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(item.id) ||
      Object.hasOwn(Object.prototype, item.id) ||
      seen.has(item.id) ||
      typeof item.name !== "string" ||
      typeof item.time !== "string" ||
      Number.isNaN(Date.parse(item.time))
    )
      throw Error("Invalid version record.");
    const node = revision(state.nodes, item);
    if (
      node.quant !== item.quant ||
      node.mac !== item.mac ||
      node.bedrock !== item.bedrock
    )
      throw Error("Invalid recipe history.");
    seen.add(node.id);
    state.nodes.push(node);
  }
  for (const n of state.nodes) {
    const thread = raw.messages?.[n.id],
      report = raw.reports?.[n.id];
    if (thread !== undefined) {
      if (
        !Array.isArray(thread) ||
        thread.length > 500 ||
        !thread.every(
          (m) =>
            m &&
            ["user", "assistant"].includes(m.role) &&
            typeof m.content === "string" &&
            m.content.length <= 64000,
        )
      )
        throw Error("Invalid chat history.");
      state.messages[n.id] = thread.map(({ role, content }) => ({
        role,
        content,
      }));
    }
    if (report !== undefined) {
      if (
        !report ||
        report.suite !== 1 ||
        typeof report.runtime !== "string" ||
        report.runtime.length > 450 ||
        typeof report.time !== "string" ||
        Number.isNaN(Date.parse(report.time)) ||
        !Array.isArray(report.results) ||
        report.results.length !== cases.length ||
        !report.results.every(
          (r) =>
            r &&
            typeof r.output === "string" &&
            r.output.length <= 64000 &&
            Number.isFinite(r.ms) &&
            r.ms >= 0,
        )
      )
        throw Error("Invalid evaluation report.");
      state.reports[n.id] = {
        suite: 1,
        time: report.time,
        runtime: report.runtime,
        results: report.results.map(({ output, ms }, i) => ({
          output,
          ms,
          pass: grade(i, output),
        })),
      };
    }
  }
  return state;
}
export function macCommands(n) {
  const m = models[n.base],
    tool = n.base === "inkling" ? "mlx_vlm" : "mlx_lm";
  const pkg = n.base === "inkling" ? "mlx-vlm" : "mlx-lm";
  const id = n.quant ? m.quant : m.repo;
  return [
    "python3 -m venv .cauldron-env",
    "source .cauldron-env/bin/activate",
    "python -m pip install " + pkg,
    tool + ".server --model " + id + " --host 127.0.0.1 --port 8080",
  ].join("\n");
}
