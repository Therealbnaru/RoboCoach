# RoboCoach user guide

## Run a scrimmage

**Field scoring** · Select Match play or Skills above the field. For Skills, enter a team, choose Driving or Autonomous coding, and tap the zone labels to match the field. Use the toggle buttons separately. Save attempt updates the Skills leaderboard.

**Connected formats** · Field Control keeps all three formats visible. Read-only selections preview the layout. Hold the board mode button for about a second while stopped to switch between Skills and Match play. In empty-port bench mode, the two Skills buttons send mode requests.

**ESP32 Driver test** · On the tested 1.3.7 unit, choose Driver Skills while stopped. Connect in Field Control and select **Test Driver controls**. Use one bare Brain with the read-only monitor, no motors or actuators and three empty ports. Start Driver runs a three-second countdown. Stop Driver requests a timer stop. Verify the Brain shows disabled before a restart. Each new start requests a fresh 60-second run. Bluetooth cannot confirm robot state. Both Auto modes produced Driver in bench tests. Match timers are view-only.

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

