# RoboCoach research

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

