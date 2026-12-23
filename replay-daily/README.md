# RoboCoach daily replay index

[Open the queue](https://therealbnaru.github.io/RoboCoach/replay-daily/review.html) · [Workflow](https://github.com/Therealbnaru/RoboCoach/actions/workflows/replay-daily.yml) · [Database](https://github.com/Therealbnaru/RoboCoach/tree/replay-data)

## Start

The public repository runs at 10:23 UTC daily on a standard Ubuntu runner. A main-branch change to config.json, core.mjs or run.mjs triggers a run. From Actions choose Daily replay index → Run workflow → main. Enter a single event SKU to force its refresh. Blank runs skip a completed same-day batch. Browser and GitHub caches may delay visibility. Refresh Teams after a successful run.

The Worker calendar is limited to V5RC season 204. The pipeline checks event details and waits a full day from the recorded end date. It processes up to eight events per run, prioritizing changed configuration, priority events, recent events and rotating older entries. It paginates each division, drops practice rounds and sitting teams, and associates both alliances with one record. The database is JSON on the replay-data branch. Successful runs push one non-forced commit only when files change. Other events remain untouched. No D1, video downloads, paid AI or always-on server.

## Optional YouTube discovery

1. Use a Google Cloud project with YouTube Data API v3 enabled. Check [project quotas](https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas) and restrict a server key to that API. No billing upgrade is required by this code.
2. In [Actions secrets](https://github.com/Therealbnaru/RoboCoach/settings/secrets/actions), create YOUTUBE_API_KEY. Never put the key in this repository, an issue, browser or chat. No VEX key is needed here. The existing Worker holds its own credentials.
3. Add verified organizer channel IDs under channels in config.json keyed by SKU, for example `{"RE-V5RC-26-4846":["UC..."]}`. Use the real channel ID from the organizer, never a guessed handle. Run that SKU manually. Inspect the run summary and queue. Search checks the event code first and uses remaining calls for event names. Only completed public embeddable streams overlapping a match qualify. Exact SKU plus a configured organizer channel gives stronger evidence. Search alone never approves a recording.
4. For a new feed, compare the match number, field and autonomous kickoff early, midway and late. If delay is stable, add an entry under sources using the existing Forge records as examples. Use ISO timestamps with zone, numeric division, exact field names as an array or "all" for a confirmed switched feed. Offset in seconds equals observed kickoff minus (actual match start minus broadcast start). Split recordings have separate IDs. Leave changing delays or overlapping feeds in review. Recheck sources after edits and review [YouTube API policies](https://developers.google.com/youtube/terms/developer-policies) before expanding storage.

Without a key, the job still updates VEX results and checks previously approved windows. It cannot discover new YouTube broadcasts or recheck live embeddability. Limits are per execution including retries, 80 Worker requests, 12 search calls and 12 video-list calls. Multiple manual runs share account quotas. No artifacts or paid runners are configured. A private repository is excluded by the workflow condition.

## Review and correct

- Open the queue, select the event, and filter by team, match or field. Candidates are preview links. Absolute start and end values are seconds into the recording. Include linked matches to correct an existing estimate. Missing starts require an upstream correction. Direct mappings stay in replay-index.js.
- Confirm a clip with a short public evidence note or mark it Hold. Export decisions before closing the tab. Exports have no authority to change the website. Avoid personal data or secrets in notes.
- In a current checkout of the main branch, use Node 24 or newer. From the root, run `node replay-daily/apply.mjs /path/to/replay-decisions.json`. Existing corrections are protected. Use --replace only after checking each replacement. The previous decision is archived. Review the diff, run tests, and commit only the reviewed configuration to main. A mismatched actual start sends the correction back to review. In the local Robotics folder without a remote, use the GitHub editor for [config.json](https://github.com/Therealbnaru/RoboCoach/edit/main/replay-daily/config.json) after comparing with current main.
- Manual browser clips, direct videos and local session sync have priority. Saved notes remain keyed by video, match and start. Changing published bounds can open a separate review. Preserve earlier entries and migrate notes only deliberately. The daily feed does not modify private storage.
- Confidence values are direct, verified, estimated and review. Only verified clips and estimates on approved feeds enter the daily player. Unresolved records suppress automatic playback for the matching event when daily data is loaded. If the feed cannot load, the player can use the existing bundled index. A recorded team roster or start mismatch blocks the daily clip.

## Test and recover

Run `node --test replay-daily/test.mjs` offline. For a live local rehearsal run `node replay-daily/run.mjs RE-V5RC-26-4846 RE-V5RC-26-4961` twice. Inspect replay-daily/local, which is separate from production. The public review page always reads the published branch. Never run refresh-replays.mjs against the production index without a backup.

A partial schedule, request failure or exceeded budget fails the job before publication. Check Actions logs, fix the source or secret and rerun. If a bad correction was published, revert that config change and run the affected SKU. For emergency rollback disable the workflow first, revert the affected data commit on replay-data without rewriting history, then fix configuration before re-enabling it. Never publish local logs, credentials or private review exports.
