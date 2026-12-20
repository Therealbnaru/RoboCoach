# RoboCoach

**[Open RoboCoach](https://therealbnaru.github.io/RoboCoach/)**

RoboCoach helps VEX V5 teams review match footage, compare teams, scout competitions, and build balanced practice schedules for **Override (2026–27)**. It runs in your browser.

The long-term goal is an AI coach that connects video evidence, score swings, autonomous performance, and scouting information to explain **how a match unfolded, why a team may have lost, and what to practice or change next**.

The app also supports autonomous route planning and manual scoring. Vision-assisted scoring is experimental. Fully automatic scoring and the coaching chatbot are still in development.

## Run a scrimmage

Open **Scrim Maker → Field console** for a quick four-team match, or generate matches and choose **Run schedule**. [Open the console directly](https://therealbnaru.github.io/RoboCoach/field.html).

1. Use Setup to create or reopen a local event. Enter one team per line with an optional comma and team name. Review repeated appearances and simultaneous assignments in Schedule. One operator runs one clock at a time.
2. Download the offline console before leaving Wi-Fi. Open that HTML file and keep using that same copy and browser. It includes a snapshot of all saved field events, scores and private notes. Copies save independently. Export JSON for archival. Schedule CSV import reads the team pairings and regenerates times from Setup.
3. Open Audience window, move it to the projector and double-click for fullscreen. Use Simulate to rehearse. Start autonomous, wait at the scoring break and start driver control separately. Space starts a ready phase and Escape stops the clock.
4. Enter final totals including bonuses or apply the Override calculator. Set AWP and referee decisions separately. Confirm results to update standings. Corrections retain previous confirmations. Reopening always resets the clock.

**Timer only.** Control robots on the Brain. The [VEX loader](https://vrcfieldapp.vex.com/) documents USB program installation. We found no verified third-party command interface for the Match app. Web Serial and a desktop bridge would both require a supported protocol and physical fail-safe testing. No robot control, telemetry or station readiness is inferred. Browser timers can be throttled in background tabs.

For internal practice under [Override v2.2](https://manuals.vex.com/pdf/vex-v5-override-game-manual-v2.2.pdf). Referees determine legal placements and penalties. Local variations include team-number final ranking ties, simple single-match elimination with replayed ties, and Skills ranked by combined best then coding score. No official tournament certification or networked referee synchronization.

## Try it with live competition data

Open the [hosted app](https://therealbnaru.github.io/RoboCoach/) and try one of these workflows. Public statistics load automatically from VEX Events through a Cloudflare cache.

| Tab | Try this | What you'll see |
| --- | --- | --- |
| **Teams** | Enter `11111Y, 13722A` and click **Look up teams**. | Side-by-side records, Skills scores, scoring averages, and recent match charts. Compare up to eight teams. Search by number or name, filter Skills leaders by grade, and star teams to save them on this device. |
| **Scouting** | Choose **Scout team** from a profile or enter a number in Scouting. Choose **Add new event…** to search the season calendar or enter a custom event. | A team profile alongside your own observations and ratings. |
| **Events** | Type `Bangkok` and select the St. Andrews competition, or enter `RE-V5RC-26-4498`. Click **Open event**. Optionally filter by team number. | Division schedules, scores, records before each match, official rankings, and estimated team ratings. |
| **Scrim Maker** | Enter 4–80 distinct team numbers, choose a match count and rating, then click **Generate matches**. | A schedule that aims to balance alliance strength, distribute appearances evenly, and reduce repeated pairings. |

### Browse the season

Open **Events** to browse upcoming or past competitions, or choose **All** to see the full calendar. Use **Save** to keep an event in **Saved** on this device. Open an event to see participation, completed matches, and the highest alliance score. Sort division ratings by rank, CCWM, OPR, DPR, or win points. Click a team number to open its profile, or filter the schedule by match status.

**View team stats** opens the team entered in Scouting or Robot Profile. **Add favorite teams** in Scrim Maker adds saved teams to the current roster without duplicating numbers.

### Find teams and events

- **Autocomplete** searches the Override calendar by event name, city, region, country, or code. Use the arrow keys and Enter to choose a result, or Escape to dismiss the list.
- **Team suggestions** come from World Skills standings. A team without a Skills entry can still be looked up by number. Separate numbers with commas to get suggestions for the next team.
- **Compare** teams by selecting **+ Compare** on the Skills leaderboard and choosing **Look up selected**. Use **Save** to add a favorite or **Remove** to take a team out of the current comparison.
- **Next steps** include opening an event from a profile, scouting a team, or sending a comparison of four or more teams to Scrim Maker.

To practice with a competition roster, open **Events** and choose **Build scrims with these OPRs** in a division with 4–80 rated teams. Scrim Maker also supports World Skills scores, win percentage, average alliance score, average margin, and saved or manual OPR. Missing ratings use the median of available values. With no ratings, the scheduler can still balance appearances.

### Reading the numbers

- **Team profiles** exclude practice matches. Scores and margins describe the team's entire alliance. The recent-match chart shows up to 12 matches, with green for the team's alliance and blue for its opponents.
- **World Skills** shows the team's driving and autonomous scores and its rank within its grade level.
- **Events** shows official win points (WP), autonomous points (AP), and strength of schedule points (SP) when available. The record beside each match includes only earlier completed qualifications in that division.
- **Division estimates** use completed qualification matches with two teams per alliance. Offensive Power Rating (OPR) estimates points contributed to an alliance. Defensive Power Rating (DPR) estimates points allowed. Calculated Contribution to Winning Margin (CCWM) equals OPR minus DPR. Treat early estimates cautiously when teams have played few matches.

## What you can use today

### Video review and annotations

- Import local match videos into an Explorer-style library with folders, renaming, and deletion.
- Play, pause, seek, adjust volume, and enter fullscreen.
- Click **Analyze** on an uploaded video to pause and inspect detections on the current frame.
- Draw on paused frames using a pen, colors, and eraser; undo strokes with Ctrl+Z.
- Add timestamped notes and revisit annotated moments through timeline markers.
- Open YouTube videos or livestreams for embedded playback.
- Share a browser tab to review captured footage, including a playing YouTube source.
- Draw temporary annotations over a playing shared feed, or use **Freeze & Annotate**.
- Name and save a frozen annotation to the Explorer, with an optional source-video link.

Direct YouTube playback and shared-tab capture are different modes. The embedded YouTube player is for viewing; drawing and frame processing use uploaded video or a shared feed. Freezing a captured frame does not pause the original source tab.

### Scouting and autonomous planning

- Record match observations, pit information, robot type, and notes.
- Rate scoring, game sense/driving, autonomous performance, and compatibility.
- Filter scouting results by event, sort teams, and view a team's history across events.
- Load World Skills automatically or use the CSV import as a backup.
- Use a scrollable results panel or expand results to fullscreen.
- Maintain a profile for your own robot and save autonomous routines.
- Draw routes on the Override field, move nodes, undo edits, and add routes through tabs.
- Name routes with an alliance-color prefix, such as **red split auto**.
- Select profile routines to consider running with or against a scouted team.
- Import and export scouting entries.


### Scoring and model previews

The **Live score** panel works alongside uploaded-video playback and shared-tab feeds.

- Color-coded +/− controls enter scoring Pin-half counts.
- Red/Neutral/Blue buttons set Toggle ownership.
- Midfield robot counts and autonomous bonuses contribute to the projected score.
- A trained ONNX model can locate Toggles in the browser.
- **Dev mode** displays rotated detection boxes, confidence values, and detection status.
- **Pick on video** assigns a detected Toggle to Left, Right, Top, or Bottom and calibrates its field-facing color strip.
- A white dot shows the sampled location. Two matching color readings update the ownership buttons and calculated score.

Detection/color checks run about once per second when active; actual speed depends on the device. The interface keeps the previous state when a reading is unclear.

Click **Analyze** in the playback controls and choose a compatible ONNX file when prompted. The **Vision model — one ONNX file** loader supports a four-class raw OBB export with class order **Toggle, PIN, Goals, Matchloader**. Pins appear in blue, goals in green, and matchloaders in purple. The panel reports detection counts and provides a confidence slider (default 0.25). Earlier three-class, Toggle-only, and pins-and-goals exports also work. It works with uploaded videos and shared-tab feeds. Combined-model results feed Toggle tracking and stack scoring from one inference pass. Preview inference runs about once per second when the scoring panel is open, subject to device speed.

**Live scoring modes:** Choose Match play or Skills. Skills uses a single total and explicit field-quadrant colors; Match play supports projected final or autonomous-period evaluation. Assigned goal stacks can replace scoring-area counts once or after two matching live readings, with manual correction and undo. See [live scoring setup and rules](./docs/LIVE_SCORING.md).

**Current limits:** Detection does not establish scoring eligibility. Robot positioning and autonomous bonuses remain manual; missing or uncertain assigned stacks hold previous counts. The Toggle model locates the object; a separate color sampler estimates its state. The sampler follows a calibrated location relative to the detected box, but substantial camera movement, changed perspective, or occlusion may require recalibration. Model predictions are not official referee scores.

## Research artifacts you can inspect

- [Downloadable model checkpoints and ONNX](./models/README.md)
- [Training workflow, experiment results, and limitations](./docs/TRAINING.md)
- [Configurable training notebook](./notebooks/train_obb.ipynb)
- [Original development notebook, cleaned of outputs](./notebooks/YOLO_OVERRIDE_DETECTION.ipynb)
- [Toggle training results](./experiments/toggle/results.csv) and [pins/cups training results](./experiments/pins/results.csv)

![Four-class RoboCoach detections on a Highlander Summit match frame](https://raw.githubusercontent.com/Therealbnaru/RoboCoach/db9c22f95f037112835a106b0fe3454e63f63b32/experiments/master-model-preview.jpg)

Current model predictions on a reviewed Highlander Summit training frame. Toggles are lime, pin halves blue, goals green, and matchloaders purple.

## Computer vision work completed

### Latest four-class model

The latest model continued from the previous RoboCoach checkpoint for **50 additional epochs** at 960 × 960 using **70 reviewed Label Studio frames** and **2,025 boxes** after duplicate removal. It reached **98.9% mAP50 on the training frames**. Evaluation on a separate labeled recording is pending. The training guide records the [ONNX format and training details](./docs/TRAINING.md#four-class-robocoach-master-model).

### Dataset and training workflow

The project has progressed through:

1. Collecting match footage from multiple recordings and camera viewpoints.
2. Labeling rotated bounding boxes in **CVAT**.
3. Exporting images and annotations, including CVAT XML tracks.
4. Converting rotated boxes into normalized **YOLO OBB** labels and validating coordinates.
5. Training and evaluating **YOLO26n-OBB** models in **Google Colab**, including CPU runtimes.
6. Saving datasets, checkpoints, and preview images in Google Drive.
7. Testing on an additional match video (Q6).
8. Exporting a trained Toggle model to **ONNX** and adding browser inference and visual debugging.

A track can contain interpolated boxes. Those boxes need review, especially when the camera moves or objects disappear. Pin labels represent **individual colored halves**, not an entire connected multicolor pin.

### Toggle model

The expanded Toggle dataset used **78 training images** and **36 validation images**. The 50-epoch run's final logged validation results were approximately:

| Metric | Final epoch |
| --- | ---: |
| Precision | 92.9% |
| Recall | 90.9% |
| mAP50 | 91.8% |
| mAP50–95 | 51.7% |

These describe that validation split, not guaranteed performance on every match or automatic scoring accuracy. The exported checkpoint is the run's selected **best.pt**, which may come from a different epoch.

The current app accepts single-class, 640×640 raw ONNX outputs shaped **[1, 5, N]** for detection or **[1, 6, N]** for OBB, with NMS off. The exported Toggle model produced **[1, 6, 8400]**.

### Pins and cups: first five-class experiment

The next dataset introduced:

| Class ID | Label | Meaning |
| --- | --- | --- |
| 0 | Toggle | Toggle object |
| 1 | red_pin | Individual red pin half |
| 2 | blue_pin | Individual blue pin half |
| 3 | yellow_pin | Individual yellow pin half |
| 4 | cup | Cup object |

The first 50 sampled timesteps contained **2,010 boxes** and were split into **40 training images** and **10 validation images**. A 50-epoch run completed with these best-checkpoint validation results:

| Class | Precision | Recall |
| --- | ---: | ---: |
| Toggle | 85.1% | 100% |
| Red pin half | 30.8% | 26.4% |
| Blue pin half | 7.4% | 38.8% |
| Yellow pin half | 13.2% | 84.3% |
| Cup | 22.6% | 45.1% |

This is an early experiment: validation comes from the same video, and pin/cup detection is not yet reliable. Individual previews at lower confidence thresholds show more candidate halves, but lowering the threshold can also increase false detections.

**The five-class model is not integrated into the app yet.** More varied labeling, annotation review, and evaluation are the current priorities. Old Toggle-only frames cannot simply be treated as fully labeled examples for the new classes.

### Current pins-and-goals experiment

The pin workflow moved from separate red/blue/yellow classes to a color-independent **stacked_pin_half** detector. Color estimation was explored separately; low-saturation blue halves and small distant objects remain challenges. Cup detection was removed from this experiment, and a **goal** class was added to support future association of halves with their goal bases.

The latest run, **pins-goals-100**, fine-tuned the preceding pin model for **100 epochs at 960×960**. The new CVAT export used frame step 100. Timesteps 0–43 were selected; six missing exported images left **38 images**, split chronologically into **30 training / 8 validation**. These contained 393 training pin halves and 210 goals, plus 231 validation pin halves and 56 goals.

| Best-checkpoint validation | Precision | Recall | mAP50 | mAP50–95 |
| --- | ---: | ---: | ---: | ---: |
| Stacked pin half | 95.1% | 77.5% | 91.5% | 75.3% |
| Goal | 85.1% | 89.3% | 87.5% | 78.3% |
| Overall | 90.1% | 83.4% | 89.5% | 76.8% |

These are results reported by the Colab run on neighboring frames from the **same video**, not independent-video or scoring accuracy. They are not directly comparable with the older five-class experiment because the labels and evaluation data changed. The latest weights and validation artifacts remain in Drive; the bundled `models/pins/best.pt` is still the historical five-class checkpoint.

To try the new model, export it using the [pins-and-goals export instructions](./docs/TRAINING.md#pins-and-goals-browser-preview), download the ONNX, open a video in RoboCoach, select **Live score**, and load it under **Vision model — one ONNX file**. The browser integration passed synthetic checks for loading, decoding, class-aware duplicate filtering, colors, unloading, and unsupported-output rejection. Real inference with the user's latest exported ONNX still needs verification in the app.

## Roadmap toward an AI coach

### 1. Reliable object detection

- Expand labels across venues, lighting, camera angles, stacks, piles, and partial obstructions.
- Improve recall for distant and occluded stacked pin halves, especially blue halves under weak lighting.
- Evaluate resolution and augmentation settings for small, color-specific objects.
- Test on held-out match videos and report per-class results.
- Verify the new two-class browser preview on real exported weights and independent footage.

### 2. Understand field state and estimate score

Object detection alone cannot determine the score. RoboCoach needs to establish scoring areas and relationships: which halves belong to which goal-supported stacks, what is settled versus moving, and which alliance owns each relevant area.

Planned work includes camera/field calibration, handling moving cameras, temporal consistency, duplicate prevention, uncertainty indicators, and manual corrections. Score rules should be calculated explicitly from structured field state.

### 3. Build a match timeline

Record timestamped observations and score estimates, including:

- Alliance score changes and lead changes.
- Toggle ownership changes.
- Autonomous outcomes and missed opportunities.
- Scoring cycles, interruptions, and other observable events.
- Human notes, corrections, and confidence in the underlying evidence.

Connecting events to timestamps will let teams return to the footage behind an explanation.

### 4. Add an LLM coaching assistant

The end-goal chatbot will reason from the match timeline, score breakdown, video-linked observations, team profile, and scouting history.

Example questions:

> Where did we lose our lead?

> How much did Toggle control affect this match?

> Was autonomous the deciding factor, or did our scoring slow down later?

> What should we practice before the next event?

The intended output is a useful coaching explanation: identify decisive moments, explain their likely impact, and suggest concrete changes to autonomous selection, coordination, priorities, or practice.

The assistant should distinguish observations from hypotheses, reference supporting timestamps, and acknowledge missing or uncertain evidence. A score swing can identify a turning point; explaining its cause requires match context. Scenario comparisons would be estimates, not proof of what would have happened.

**No LLM/chatbot or automatic loss explanation is implemented yet.**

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
