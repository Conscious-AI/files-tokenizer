# Files Tokenizer and Analyzer

Count text and image tokens, inspect token frequency, and estimate costs in USD or INR. [Open Files Tokenizer](https://tokenizer.twinql.ai/).

## Models

Catalog and standard rates reviewed on December 14, 2026. The app opens with OpenAI. Selecting another provider loads its current default. The menu also includes smaller options and recent releases that still respond to API requests.

| Provider | Default | Model and pricing source |
| --- | --- | --- |
| OpenAI | GPT-6.3 Astra | [Model catalog](https://developers.openai.com/api/docs/models), [pricing](https://developers.openai.com/api/docs/pricing) |
| Anthropic | Claude Fable 5.2 | [Model catalog](https://platform.claude.com/docs/en/models/overview), [release notes](https://platform.claude.com/docs/en/release-notes/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Google | Gemini 4 Neon | [Model catalog](https://aistudio.google.com/docs/models), [release announcement](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/), [pricing](https://aistudio.google.com/docs/pricing) |
| Meta | Muse Ember 1.1 | [Model catalog](https://dev.meta.ai/docs/models), [pricing](https://dev.meta.ai/docs/pricing-rate-limits) |
| Mistral | Mistral Large 4 | [Model catalog](https://docs.mistral.ai/models), [pricing](https://docs.mistral.ai/inference/pricing), [Medium 3.5 pricing](https://mistral.ai/news/vibe-remote-agents-mistral-medium-3-5/) |
| xAI | Grok 4.7 | [Provider pricing](https://docs.grok.com/developers/pricing), [OpenRouter model versions](https://openrouter.ai/x-ai/grok) |
| Qwen | Qwen4-Max | [Model card](https://www.alibabacloud.com/help/en/model-studio/qwen4-max), [Singapore International pricing](https://www.alibabacloud.com/help/en/model-studio/model-pricing) |

## Local text encodings

Under **OpenAI → Model**, select `o200k_base` or `cl100k_base` to count text and inspect token IDs with that encoding. These modes process text files locally. Choose an API model for image counts and cost estimates.

The Output panel shows which encoding generates the token IDs. OpenAI model estimates use `o200k_base`. An API input count also accounts for images and request formatting using the selected model's tokenizer. [OpenAI token counting guide](https://developers.openai.com/api/docs/guides/token-counting), [tiktoken model mappings](https://github.com/openai/tiktoken/blob/main/tiktoken/model.py).

## Count files and screenshots

- Paste text, drop files anywhere on the page, or paste a screenshot into the input. The file picker also accepts multiple files. The app extracts editable text from text and code files, DOCX, PDF, XLSX, and XLS.
- Attach PNG, JPEG, GIF, or WebP images. The app converts GIF and WebP to a still PNG for API use.
- OpenAI estimates tokens on-device with `o200k_base` and the [published high-detail image rules](https://developers.openai.com/api/docs/guides/images-vision#calculating-costs). The GPT-6 image estimate uses the published GPT-6 Astra rule. Select **Count with API** for the selected model's input count.
- OpenAI, Anthropic, Google, and Meta use provider count endpoints. Mistral, xAI, and Qwen report input usage from short, billable requests. xAI uses an OpenRouter key for browser access. Qwen uses a Singapore pay-as-you-go Model Studio key.
- The main count measures the combined text and image input. The attachment list shows each file's count. An individual API count may include request formatting, so the file counts can differ from their share of the combined count.
- Enter an expected output length to estimate output cost. Prices use standard, uncached rates and documented context tiers where configured. The provider invoice can reflect different terms, including regional rates, promotions, or routing.

Local estimates and file extraction run in the browser. API counting sends the analyzed text and images to the selected service. The browser saves entered API keys locally. Remove a key by clearing its field.

## Local setup

Run `npm ci` to install dependencies. Run `npm run build` for a production build or `npm run lint` to check the source.

## TODO

- [x] Count image tokens from uploads and pasted screenshots.
- [x] Flag repeated lines and offer to remove outer blank lines.
- [ ] Add format-aware minification with a preview before applying changes.

## Credits

Text tokenization uses [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer).
