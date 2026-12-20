# RoboCoach development

## Running and storing data

Use the **[hosted app](https://therealbnaru.github.io/RoboCoach/)**, or serve the repository through a local HTTP server. Desktop browsers are needed for shared-tab capture.

App videos, reviews, profiles, and scouting data are stored locally in the browser. Browser storage does not automatically synchronize between devices. Scouting exports can be used to transfer entries.

Training currently happens separately in Colab, with datasets and model artifacts saved in Drive. Loading an ONNX file runs inference; it does not retrain the model. User corrections do not automatically teach the model until they are incorporated into a reviewed dataset and a later training run.

### Data and hosting

The hosted app sends team numbers and event codes to the [Cloudflare Worker](./cloudflare/worker.mjs), which queries [VEX Events](https://events.vex.com/api/v2). The cache holds division results for one minute, team matches for five minutes, Skills standings for 15 minutes, event details for 30 minutes, team lookups for one hour, and the event calendar for six hours. Newly posted results may take time to appear.

For a separate deployment, set `VEX_API_TOKEN` as a Cloudflare Worker secret, update the allowed origin in `cloudflare/worker.mjs`, and point `insights.js` at your Worker. The production Worker allows the GitHub Pages origin, so a local web server needs a matching Worker configuration for live lookups. Keep credentials out of browser code and Git.

## Source layout

| File | Purpose |
| --- | --- |
| [index.html](./index.html) | App structure and controls |
| [styles.css](./styles.css) | Layout and styling |
| [app.js](./app.js) | Video review, local storage, scouting, planners, scoring, and Toggle inference |
| [insights.js](./insights.js) | Team and event autocomplete, favorites, charts, and qualification ratings |
| [insights.css](./insights.css) | Team cards, charts, and results tables |
| [field.html](./field.html) | Offline-capable operator console and audience display |
| [scrim.js](./scrim.js) | Rating selection and scrim scheduling |
| [cloudflare/worker.mjs](./cloudflare/worker.mjs) | VEX Events API access and caching |
| [tests/insights.cjs](./tests/insights.cjs) | Sample-data tests for lookups, charts, and scrim ratings |
| [vision-model.js](./vision-model.js) | One ONNX session for combined detection, stack matching and scoring adjustments |

The app is hosted on GitHub Pages. Cleaned notebooks, selected model weights, and evaluation artifacts are now included in this repository. Full training videos and datasets remain separately managed in Drive. See the research links above.

### Single-model interface

Load one ONNX through Live score → Vision model — one ONNX file. A combined model must use class order **0 Toggle, 1 PIN, 2 Goals** and raw OBB output **[1,8,N]**; input size 960 or 640 is detected at load time. Export with end2end=False, nms=False, batch=1, dynamic=False. A single frame inference routes Toggle boxes to ownership tracking and pin/goal boxes to stack matching and optional scoring updates.

The new combined weights are still to be trained. Loading an older model does not combine capabilities: raw [1,6,N] is treated as Toggle-only and [1,7,N] as pin-half/goal. Only one model is active at a time. Synthetic checks covered routing, size detection, shared unload and inference count; real combined-weight verification remains pending.
