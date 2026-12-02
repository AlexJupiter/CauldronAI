# CauldronAI

[Open the workshop](https://alexjupiter.github.io/CauldronAI/)

Build a lineage of open-weight model configurations. The default 16 GB Apple silicon catalogue offers SmolLM2 360M, Qwen3 4B and Mistral 7B Instruct. Open **Models for larger hardware and cloud** to explore Inkling Small and Amazon Ergo. Each recipe addition, removal or fork creates a new version. Select two versions to compare weights, runtime targets and evaluation results.

## Run a model

Choose **Use 4-bit in browser → Load browser model**. Each default card links the original weights to the smaller WebGPU download. Its GPU memory estimate uses the 4,096-token context and both 16-bit and 32-bit compute entries in the [WebLLM 0.2.85 registry](https://github.com/mlc-ai/web-llm/blob/v0.2.85/src/config.ts). Use a WebGPU-enabled browser with available unified memory. To fork the publisher’s original weights, choose **Start from base**. The Mac recipe switches the runtime to native MLX.

For a local runtime, start an OpenAI-compatible server on loopback with the weights and precision shown in the build. Enable CORS for the workshop and configure authentication if available. Use **Connect runtime → Find installed models** and confirm the matching checkpoint. The app uses `GET /v1/models` and `POST /v1/chat/completions`. The server address and token stay in memory. MLX launch commands and the upstream weight source are available from the selected Mac build.

Quantisation recipes select published 4-bit artifacts. The app does not train models or upload weights. The browser runner uses the corresponding MLC checkpoint, while Mac commands use the MLX checkpoint. Model conversations in this release accept text.

## Amazon Ergo

[Open Amazon Ergo](https://alexjupiter.github.io/CauldronAI/#ergo) and choose **Open Bedrock starter → Chat → Connect runtime**. The starter uses Amazon's managed Ergo 1.0 inference profile. Chats and explicit evaluation runs are sent to AWS and billed to the connected AWS account. Creating a build, forking, and pairing the bridge do not call AWS.

1. Obtain a Bedrock API key for an account allowed to invoke Ergo in **us-west-2**. Follow [AWS's model access instructions](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html). The default is the global cross-Region profile. To use the US profile, set `ERGO_PROFILE=us.amazon.ergo-1.0` in the bridge environment.
2. Download [ergo-bridge.mjs](https://alexjupiter.github.io/CauldronAI/ergo-bridge.mjs). With Node.js 22+ on your Mac, set the AWS key locally and run the bridge. In the default macOS zsh shell:

   ```zsh
   read -rs 'AWS_BEARER_TOKEN_BEDROCK?Bedrock API key: '; echo
   export AWS_BEARER_TOKEN_BEDROCK
   node ~/Downloads/ergo-bridge.mjs
   ```

3. Enter the **bridge pairing code** printed in the terminal into the workshop. If the browser asks for local network access, allow it for the workshop. The bridge listens on `127.0.0.1:4317` and sends chat requests to the Bedrock runtime. The AWS key stays in the terminal process environment. If AWS rejects a request, check the terminal for the HTTP status. Press **Ctrl-C** to stop the bridge.

The self-hosted baseline points to [BF16 weights](https://huggingface.co/Amazon-FMR/Ergo-bf16). Its quantisation recipe selects the official [626 GB MXFP4 checkpoint](https://huggingface.co/Amazon-FMR/Ergo). Choose **Make a model → Amazon Ergo** for that path. Connect a compatible GPU server through a loopback port forward with CORS enabled for the workshop. The Bedrock starter uses AWS-managed precision. The checkpoint is distributed under the [Amazon Ergo Open-Weights License](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0-license.html).

To prepare local fine-tuning data, open a completed Ergo conversation and choose **Use replies for fine-tuning → Export training example**. Each export is one JSONL record containing the user and assistant messages. Review examples before training. Training Ergo itself requires separate multi-accelerator infrastructure. AWS offers [SageMaker AI model customization](https://aws.amazon.com/sagemaker/ai/model-customization/).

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

