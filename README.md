# CauldronAI

[Open the workshop](https://alexjupiter.github.io/CauldronAI/)

Build a lineage of open-weight model configurations. Start with Inkling Small, Mistral 7B Instruct or Qwen3 4B. Each recipe addition, removal or fork creates a new version. Select two versions to compare weights, runtime targets and evaluation results.

## Run a model

Open **Discover → Mistral 7B · 4-bit → Chat → Connect runtime → Load browser model**. The first run downloads several gigabytes and needs a WebGPU-capable browser with enough GPU memory. Portable 4-bit Qwen3 and Mistral builds use WebLLM 0.2.85. The Mac recipe targets MLX on Apple silicon. Inkling Small requires a substantially larger machine.

For a local runtime, start an OpenAI-compatible server on loopback with the weights and precision shown in the build. Enable CORS for the workshop and configure authentication if available. Use **Connect runtime → Find installed models** and confirm the matching checkpoint. The app uses `GET /v1/models` and `POST /v1/chat/completions`. The server address and token stay in memory. MLX launch commands and the upstream weight source are available from the selected Mac build.

Quantisation recipes select published 4-bit artifacts. The app does not train models or upload weights. The browser runner uses the corresponding MLC checkpoint, while Mac commands use the MLX checkpoint. Model conversations in this release accept text.

## Evaluations and storage

Configuration checks run for every version. A compatible connected runtime runs three exact-answer smoke tests for new versions. Otherwise model tests stay pending until a runtime is connected. Reports include prompts, expected answers, full outputs, elapsed time and the runtime identifier. These small checks are intended for inspecting changes between versions.

Versions, reports and conversations are stored in the browser on this device. **Export workspace** saves a restorable backup including chat history. **Share build** creates a link that another browser can inspect and fork, containing only the build names, base and recipe history. **Export build** saves the selected configuration and its ancestry to a file that other users can import. The site has no shared account or public activity feed.

## Develop and publish

Run `npm install`, `npm run build` and `npm test` from the repository root. Serve the static app with `python3 -m http.server 3000 --directory docs`, then open `http://localhost:3000`. Core workflows have no build step or external JavaScript dependency. Browser inference loads the pinned WebLLM package on demand.

A push to `main` runs unit and browser tests and bundles WebLLM before deploying the `docs/` artifact to GitHub Pages. All internal routes use hashes so deep links work under the project path.

## Model sources

- [Inkling Small](https://huggingface.co/thinkingmachines/Inkling-Small) · [4-bit MLX](https://huggingface.co/mlx-community/Inkling-Small-mlx-4bit)
- [Mistral 7B Instruct v0.3](https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.3) · [4-bit MLX](https://huggingface.co/mlx-community/Mistral-7B-Instruct-v0.3-4bit)
- [Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B) · [4-bit MLX](https://huggingface.co/mlx-community/Qwen3-4B-4bit)
- [WebLLM](https://github.com/mlc-ai/web-llm/tree/v0.2.85) · [LM Studio server settings](https://lmstudio.ai/docs/developer/core/server/settings)

