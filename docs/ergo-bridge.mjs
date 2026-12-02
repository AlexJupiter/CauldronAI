// Run with Node.js 22+ on the computer that opens CauldronAI.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

const site = "https://alexjupiter.github.io";
const port = 4317;
const upstream =
  "https://bedrock-runtime.us-west-2.amazonaws.com/openai/v1/chat/completions";

export function createBridge({ apiKey, pairingCode, profile, send = fetch }) {
  let active = false;
  return createServer(async (req, res) => {
    const reply = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    if (
      req.headers.host !== "127.0.0.1:" + res.socket.localPort ||
      req.headers.origin !== site
    )
      return reply(403, { error: "Open the published CauldronAI workshop." });
    res.setHeader("Access-Control-Allow-Origin", site);
    res.setHeader("Vary", "Origin");
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type",
      );
      res.setHeader("Access-Control-Allow-Private-Network", "true");
      res.writeHead(204).end();
      return;
    }
    if (req.headers.authorization !== "Bearer " + pairingCode)
      return reply(401, {
        error: "Use the pairing code from the running bridge.",
      });
    if (req.method === "GET" && req.url === "/v1/models")
      return reply(200, { data: [{ id: profile }] });
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return reply(404, { error: "Unknown operation." });
    if (active) return reply(429, { error: "A request is in progress." });
    active = true;
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2000000)
          return reply(413, { error: "Conversation too large." });
        chunks.push(chunk);
      }
      const { model, messages } = JSON.parse(
        Buffer.concat(chunks).toString("utf8"),
      );
      if (
        model !== profile ||
        !Array.isArray(messages) ||
        !messages.length ||
        messages.length > 25 ||
        !messages.every(
          (m) =>
            m &&
            ["user", "assistant"].includes(m.role) &&
            typeof m.content === "string" &&
            m.content.length <= 64000,
        )
      )
        return reply(400, { error: "Invalid Ergo text conversation." });
      const response = await send(upstream, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
        },
        redirect: "error",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(175000),
        ]),
        body: JSON.stringify({
          model: profile,
          messages: messages.map(({ role, content }) => ({ role, content })),
          reasoning_effort: "low",
          max_completion_tokens: 8192,
          stream: false,
        }),
      });
      if (!response.ok) {
        console.error(
          "Bedrock returned HTTP " +
            response.status +
            ". Check the credential, available quota and inference profile.",
        );
        return reply(response.status, { error: "Bedrock request failed." });
      }
      const result = await response.json();
      const content = result.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim())
        return reply(502, { error: "Bedrock returned no final answer." });
      reply(200, { choices: [{ message: { role: "assistant", content } }] });
    } catch (error) {
      if (!res.destroyed)
        reply(error instanceof SyntaxError ? 400 : 502, {
          error: "Could not complete the Ergo request.",
        });
    } finally {
      active = false;
    }
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const apiKey = process.env.AWS_BEARER_TOKEN_BEDROCK;
  const profile = process.env.ERGO_PROFILE || "global.amazon.ergo-1.0";
  if (
    !apiKey ||
    !["global.amazon.ergo-1.0", "us.amazon.ergo-1.0"].includes(profile)
  ) {
    console.error(
      "Set AWS_BEARER_TOKEN_BEDROCK and choose a global or US Ergo 1.0 profile.",
    );
    process.exitCode = 1;
  } else {
    const pairingCode = randomBytes(24).toString("base64url");
    const server = createBridge({ apiKey, pairingCode, profile });
    server.on("error", (e) => {
      console.error("Could not start the bridge: " + e.code);
      process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () => {
      console.log(
        "CauldronAI bridge for " +
          profile +
          "\nPairing code: " +
          pairingCode +
          "\nLeave this terminal open. Press Ctrl-C to disconnect.",
      );
    });
  }
}
