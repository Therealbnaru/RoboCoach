# RoboCoach

A browser-based workspace for VEX V5 Robotics Competition teams playing **Override 2026–27**. Review match footage, compare teams, plan autonomous routes and run a practice tournament from the same laptop.

**[Open RoboCoach](https://therealbnaru.github.io/RoboCoach/)** · [Launch the field console](https://therealbnaru.github.io/RoboCoach/field.html?v=19) · [User guide](./GUIDE.md)

## Match videos

[Review unresolved replays](https://therealbnaru.github.io/RoboCoach/replay-daily/review.html) · [Maintainer guide](replay-daily/README.md) · [Daily job](https://github.com/Therealbnaru/RoboCoach/actions/workflows/replay-daily.yml)

The daily index uses the public VEX schedule and actual alliance rosters. The Teams page loads a per-event JSON record from the replay-data branch. Approved broadcast windows produce estimated clips. A verified label requires an explicit decision. Matches without reliable evidence go to review. Private clips and session corrections stay in the browser. A queue export does not change the website until a maintainer applies it.

The first successful [production run](https://github.com/Therealbnaru/RoboCoach/actions/runs/51242190112) recorded 475 matches across six completed events. Two other events were still open. Both sides of Forge Qualifier 1 opened the same Day 1 video at 39:11–41:31. Forge Q120 and Q121 stayed on hold. Supernova Part 2 remains a candidate pending timing checks. Next steps are to connect a restricted YouTube Data API key and confirm organizer channels. Without the key the daily job uses known sources only.

Search **Teams** for `20850D` and open **Match videos**. Direct videos appear first. Full streams open at the beginning until synced. Pause at a match start and select **Sync this match**, or use **Link** to enter a URL and timestamp. Other matches in that event, division and day use actual VEX start times to estimate their playback positions. Stream breaks and edited footage can shift timing. Individual links take priority. Saved corrections stay in this browser. Videos play on YouTube without downloading copies.

The initial index uses [VEX webcasts](https://events.vex.com/webcasts?program=vex-robotics-competition), the [Smoky Mountain Forge listing](https://events.vex.com/robot-competitions/vex-robotics-competition/RE-V5RC-26-4846.html) and [R16 #5-1](https://www.youtube.com/watch?v=0z0q4EcsaJQ). Directory listings may point to a channel or a different day. The older refresh script replaces broadcast arrays. Keep it away from the production index.

## Try it in two minutes

1. Open **Teams**, enter `11111Y, 13722A` and choose **Look up teams**. Compare their records, Skills scores and recent match charts.
2. Click a competition name to open **Events**. Search its roster by team number, name, school or city. You can check registrations even before the match schedule comes out.
3. Once matches are posted, filter the schedule to the teams you care about. Check their records going into each match, then open **Scouting** to record what you saw.

## Match review

Upload a recording or share a browser tab playing match footage. Pause at a turning point, zoom in on the field and draw over the frame. Add a timestamped note and move it out of the way while you review the play.

- **Notes summary** lists your observations and takes you back to the corresponding moments.
- **Download video** saves the footage. **Export match review** bundles it with editable drawings and notes for a teammate to import.
- **Analyze** pauses an uploaded video so you can inspect detected game elements. Use **Live score** to review estimated counts and make manual corrections.

## Scouting and strategy

| View | What you can do |
| --- | --- |
| **Teams** | Compare up to eight teams, browse Skills leaders by grade, save favorites and check upcoming competitions. |
| **Events** | Browse the season calendar, inspect registered teams, filter matches and compare official division standings with estimated ratings. |
| **Scouting** | Record ratings and observations by team and event alongside public performance data. |
| **Robot Profile** | Document your robot’s strengths, sketch autonomous paths and save multiple routes for either alliance. |

Public competition data comes through RoboCoach’s Cloudflare cache. A registration tells you a team is listed for the event. Check the posted results to see which matches it played.

## Run a scrimmage

In **Scrim Maker**, enter 4–80 team numbers or add favorites. You can also open an event division and choose **Build scrims with these OPRs** to bring in its roster and ratings.

Choose a match count and a balancing metric, then select **Generate matches**. The scheduler tries to balance alliance strength, appearances and colors while limiting repeat partners and opponents. Without ratings, it can still distribute playing time.

### From the schedule to the field

1. Choose **Run schedule** to load the pairings, or **Field console** for a quick four-team match.
2. Open **Audience window** on a second display and double-click for fullscreen. Use **Simulate** to rehearse the clock and sound cues.
3. Start the 15-second autonomous clock. The timer waits at the scoring break until you start the 1:45 driver period.
4. Choose **Scoring view** and rotate the map to match your seat. Undo reverses the last score edit. Tap the plus and minus controls in each quadrant, select the toggle colors and enter midfield counts. Totals update automatically. You can also type the scores directly. Record Autonomous Win Points and referee decisions, then confirm the result to update standings. Corrections preserve the earlier confirmed scores.

The console also supports Driving and Autonomous Coding Skills attempts, alliance selection, local elimination brackets and team coaching reports.

**Optional Bluetooth clock** · Open the hosted console in desktop Chrome or Edge. Choose **Connect Field Controller** and select your VEX-Field device. The battery icon displays a percentage only when the controller provides a standard Bluetooth Battery Level. The operator and projector clocks follow the reported AUTO or DRIVER mode and time. If readings stop, reconnect or choose **Use standalone**. Mode changes never update scores or select a Skills category. Connections start read-only.

**Field scoring** · Switch between Match play and Skills. Driving and Autonomous coding have separate drafts. Set quadrant colors, count eligible pins and save attempts to the Skills leaderboard.

**Field Control** · Choose Match play for four simulated stations. Autonomous ends at a scoring break. Start driver manually after scoring, then review the final score. Auto Skills and Driver Skills each use one station and a single timed run. A three-beep countdown appears on both clocks. Bluetooth mirrors all four board timers. Match modes default to read-only. On the verified board, choose Field Control → Match play → Prepare board match → Prepare timer. Keep motors and actuators disconnected. Socket 2 stayed enabled after Stop. Start Auto requests 15 seconds of Alliance Auto. Verify Autonomous on each Brain. Earlier tests sometimes entered Driver. Driver only selects a fresh 105-second period without Auto. All ports share Stop. Check each Brain before scoring. Start Driver separately for 1:45. Request Stop ends a timer early. Bluetooth loss can leave it running. Battery percentage requires an explicit reading from the board. Escape cancels the countdown. Sound plays on the operator device. Individual station disable and Disable all are simulation controls only. The board has no verified robot disable command.

**Driver Skills bench test** · Keep motors and actuators disconnected. The Brain stayed enabled on socket 2 (second from the left with sockets facing you) even after the board reported Stop. Both Auto modes have run Driver. Do not rely on this board to disable robots. On the tested ESP32-S3 running 1.3.7, select Driver Skills and open Field Control → Arm board controls. Use one bare Brain running the read-only monitor and keep the other ports empty. Request Driver sends Start after a countdown. Request Stop sends Stop to the timer. Check each change on the Brain. Keep all four ports empty for Enable bench controls.

**Robot control stays on the V5 Brain.** RoboCoach runs the clock and displays. Stopping the browser timer does not disable robots. The console is designed for internal practice.

## Computer vision

Load a compatible ONNX model through **Analyze**. The four-class model detects Toggles, pin halves, goals and matchloaders in one pass. You can inspect the boxes, adjust confidence and check how detected stacks contribute to the score estimate.

| Latest four-class training run | Result |
| --- | --- |
| Reviewed Label Studio frames | 70 |
| Bounding boxes after deduplication | 2,025 |
| Additional training | 50 epochs at 960 × 960 |
| mAP50 on training frames | 98.9% |

Evaluation on a separate labeled recording is still pending. The training score measures detection on familiar frames. It cannot tell you how accurately RoboCoach will assign stacks or score a new match. Review close calls, especially when robots obscure goals.

[Model experiments and roadmap](./RESEARCH.md) · [Training and ONNX export](./docs/TRAINING.md)

## Offline use and storage

Before leaving Wi-Fi, open **Field console → Setup → Download offline console**. Reopen the same file in the same browser to continue the event. Each downloaded copy saves independently.

Videos, reviews, scouting entries and profiles are stored in your browser. Export important work before switching devices or clearing browser data.

For local development, serve the repository through a local HTTP server. See [Development and source layout](./DEVELOPMENT.md) for setup and hosting details.


### V5 Brain input monitor

Use [V5Monitor.cpp](V5Monitor.cpp) in a new empty VEXcode V5 C++ project with no configured devices. Replace main.cpp and select an unused Brain slot. For a baseline, keep the field cable disconnected and isolate motors and pneumatics before powering up. Connect the Brain directly to the laptop over USB, download and run. Switch and Field should both say NO without a field connection. The enabled and mode flags describe what the Brain reports. They cannot certify wiring or safe shutdown. The monitor sends no motor commands and is independent of the browser. Keep the custom PCB's competition ports empty until electrically verified.
