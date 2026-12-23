# Plant control room

A control room for a simulated chemical plant, running on [Basekick](https://basekick.ai) with an [Arc](https://basekick.ai/docs/databases#arc) time-series database.

- **The plant:** the **Tennessee Eastman process** (Downs & Vogel, 1993), the standard benchmark for plant monitoring. It has a reactor, condenser, separator, recycle compressor and stripper, with 41 measured variables and 11 valves.
- **The data:** Rieth et al.'s simulations ([Harvard Dataverse, doi:10.7910/DVN/6C3JR1](https://doi.org/10.7910/DVN/6C3JR1), public domain). Each run is 48 hours at one sample every 3 minutes, with the fault switched on at 08:00. This repo keeps run 1 of the fault-free set and of each of the 20 faults: 20,160 rows (`data/tep-runs.csv.gz`).
- **Live control room:** replays the 20 fault runs one after another, one simulated sample a second. Where it is comes from the clock alone, so every visitor sees the same plant.
- **Flowsheet:** every tag's value, colored by its distance from normal operation: more than 3σ or 4σ from the 500 fault-free runs, held for 3 samples. The plant counts as off-normal when one tag is past 4σ or two are past 3σ. On the fault-free run that rule never fires. It catches 17 of the 20 faults; faults 3, 9 and 15 are known to be nearly invisible in these variables.
- **Runs:** every fault's first deviation, and a replay of each run with a scrubber.

It's a simulated benchmark plant, and the alarms are deviations from the fault-free run, not a fault-detection product.

## How it uses Arc

- **Write once:** a signed task (`POST /_basekick/load`) writes each run as line protocol, one request per run. Each run sits at a fixed anchor time and is skipped when it's already complete, so a reload never duplicates points.
- **Read:** each run is read from Arc once (`SELECT sample, xmeas_1 … FROM process WHERE fault = '6' AND time …`) and kept in memory. The trends' window query runs live, at most once a second, and the page shows Arc's time for it.

## Build yours on Basekick

This control room is one app and one Arc database. Your coding agent can ship the same on Basekick: apps, Postgres, Redis, Arc and scheduled tasks, from the CLI or its MCP server.

**[Get early access at basekick.ai](https://basekick.ai/#early-access)**, then read [the docs](https://basekick.ai/docs) to deploy your first app.

## Environment

| Variable | Set by |
|---|---|
| `ARC_URL`, `ARC_TOKEN` | the Arc database's internal URL and token, printed once by `basekick db create --engine arc`: `basekick app env set <app> --var ARC_URL=env:ARC_URL --var ARC_TOKEN=env:ARC_TOKEN` |
| `BASEKICK_DB_CA_FILE` | Basekick: the region's CA, which the Arc client verifies TLS against |
| `BASEKICK_TASK_SECRET`, `BASEKICK_APP_ID` | Basekick: they verify the load task's calls |

The task: `task create --app <app> --name load --schedule "0 3 * * *" --path /_basekick/load`. It runs daily as a check, and `task run` triggers the first load.

## Run locally

```sh
docker run -d --rm --name tep-arc -p 58001:8000 -e ARC_AUTH_ENABLED=false ghcr.io/basekick-labs/arc:nightly-20261217
ARC_URL=http://localhost:58001 ARC_TOKEN=dev BASEKICK_TASK_SECRET=dev BASEKICK_APP_ID=app_local npm run dev
```

Then sign a `POST /_basekick/load` with that secret (as `lib/task-auth.ts` checks) to load the runs.

## Credits

- **Process:** J. J. Downs and E. F. Vogel, "A plant-wide industrial process control problem", *Computers & Chemical Engineering* 17(3), 1993.
- **Data:** C. A. Rieth, B. D. Amsel, R. Tran, M. B. Cook, "Additional Tennessee Eastman Process Simulation Data for Anomaly Detection Evaluation", Harvard Dataverse, 2017, public domain.

## License

The code is MIT-licensed: see [LICENSE](LICENSE). Bundled data, fonts and models keep their own licences, which ship next to them.
