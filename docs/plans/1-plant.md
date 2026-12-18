# Plant control room (Tennessee Eastman)

The owner asked for a manufacturing-monitoring demo (2026-12-17). Of the datasets reviewed, Tennessee Eastman (public domain) came first, and a steel plant energy demo (UCI, CC BY 4.0) is next.

## Facts read off the data

- **Rieth et al.'s testing set:** fault 0 plus faults 1–20, 500 runs each, 960 samples a run at 3 minutes (48 h), columns `xmeas_1–41` and `xmv_1–11`.
- **Onset:** the first differing sample against the fault-free run with the same seed is 161 for the step faults (08:00); random and drift faults show later, up to sample 220.
- **Kept here:** run 1 of each, 20,160 rows. The normal bands are the means and spreads over all 500 fault-free runs (`lib/tep-normal.json`).
- **Deviation rule:** a tag past 3σ (warning) or 4σ (alarm) for 3 samples in a row. The plant is off-normal when one tag is past 4σ or two are past 3σ.
  - On the fault-free run: 0% off-normal samples.
  - First deviation after onset: 17 of 20 faults seen; 3, 9 and 15 are nearly invisible, as the literature reports.

## Shape

- **Project:** `industrial` (`prj_01ma393qbenvbt3k5amk6vny78`).
- **Arc:** `industrial-arc` (`db_01ma393xphqnhe30j4xj749dz1`), medium, shared with the steel demo (another database name, saving $10 a month).
- **Data in Arc:** database `tep`, measurement `process`, tag `fault`, fields `sample` and the 52 tags. Run *f* is anchored at 2020-01-06 plus *f* weeks.
- **App `plant`** (small):
  - `/`: the live room, replaying the 20 runs at a sample a second from the clock (16 min a run, 5 h 20 min a lap).
  - `/runs`, `/runs/<f>`: every fault's first deviation, and a replay with a scrubber.
- **Task `load`:** daily `0 3 * * *`; `task run` does the first load.
  - It writes only the runs with no points.
  - A partial run is reported, not rewritten (Arc doesn't upsert). If that ever happens, use a new database name rather than patching.

## Rules

- **Inputs:** fault and sample are parsed into integers in range before any query, and tag ids come from the fixed list.
- **Caching:** runs are read once per process (immutable). The live window query is cached per fault and sample, so it runs at most once a second.
- **Labels:** "simulated benchmark plant" and "deviation from the fault-free run", never "detection".

## Cost

App $5 plus Arc medium $10. The task costs $1 a month, so $16 in all. The steel demo adds an app ($5) and its own task ($1), and shares the Arc.
