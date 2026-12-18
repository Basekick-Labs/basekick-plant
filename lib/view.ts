import 'server-only'
import { arcQuery, MEASUREMENT } from './arc'
import { FAULTS, ONSET_SAMPLE, SAMPLES, TAG_IDS, TRENDS } from './process'
import { deviation, getRun, sampleTime, type AlarmEvent, type Level } from './runs'

/**
 * The live control room replays the 20 fault runs one after another, one
 * sample (3 simulated minutes) per second: 16 minutes a run, 5 h 20 min a lap.
 * Where it is comes from the clock alone, so it survives redeploys and every
 * visitor sees the same plant.
 */
export const SECONDS_PER_SAMPLE = 1
const EPOCH = Date.UTC(2026, 0, 1)
const PLAYLIST = FAULTS.map((f) => f.id)

export function liveCursor(now = Date.now()): { fault: number; sample: number; nextRunInS: number } {
  const lap = PLAYLIST.length * SAMPLES
  const k = Math.floor((now - EPOCH) / (SECONDS_PER_SAMPLE * 1000)) % lap
  const fault = PLAYLIST[Math.floor(k / SAMPLES)]
  const sample = (k % SAMPLES) + 1
  return { fault, sample, nextRunInS: (SAMPLES - sample + 1) * SECONDS_PER_SAMPLE }
}

/** How many samples the trends show: 8 simulated hours. */
export const WINDOW = 160

export type View = {
  fault: number
  sample: number
  onset: number
  trends: { tag: string; samples: number[]; values: number[] }[]
  /** Every tag now: value, z-score and level. */
  tags: { tag: string; value: number; z: number; level: Level }[]
  /** Tags at warning or worse over the window. */
  count: { sample: number; n: number; off: boolean }[]
  events: AlarmEvent[]
  offNormalNow: boolean
  firstOffNormal: number | null
  query: { sql: string; ms: number; rows: number }
}

const live = new Map<string, Promise<{ sql: string; ms: number; rows: number }>>()

/**
 * The query the page shows: the trend tags over the window, answered by Arc.
 * Cached per fault and sample, so it runs at most once a second however many
 * people are watching.
 */
function windowQuery(fault: number, from: number, to: number) {
  const key = `${fault}:${from}:${to}`
  let p = live.get(key)
  if (!p) {
    const sql = `SELECT time, sample, ${TRENDS.join(', ')}
  FROM ${MEASUREMENT}
 WHERE fault = '${fault}'
   AND time BETWEEN '${new Date(sampleTime(fault, from)).toISOString()}'
                AND '${new Date(sampleTime(fault, to)).toISOString()}'
 ORDER BY time`
    p = arcQuery(sql).then(({ rows, ms }) => ({ sql, ms, rows: rows.length }))
    live.set(key, p)
    if (live.size > 64) live.delete(live.keys().next().value as string)
    p.catch(() => live.delete(key))
  }
  return p
}

export async function buildView(fault: number, sample: number): Promise<View> {
  const run = await getRun(fault)
  const dev = deviation(run)
  const to = sample - 1
  const from = Math.max(0, to - WINDOW + 1)
  const q = await windowQuery(fault, from + 1, sample)
  return {
    fault,
    sample,
    onset: ONSET_SAMPLE,
    trends: TRENDS.map((t) => ({ tag: t, samples: run.samples.slice(from, to + 1), values: run.values[t].slice(from, to + 1) })),
    tags: TAG_IDS.map((t) => ({ tag: t, value: run.values[t][to], z: dev.z[t][to], level: dev.level[t][to] })),
    count: run.samples.slice(from, to + 1).map((s, i) => ({ sample: s, n: dev.count[from + i], off: dev.offNormal[from + i] })),
    events: dev.events.filter((e) => e.sample <= sample).slice(-12).reverse(),
    offNormalNow: dev.offNormal[to],
    firstOffNormal: dev.firstOffNormal !== null && dev.firstOffNormal <= sample ? dev.firstOffNormal : null,
    query: q,
  }
}

export { SAMPLES }
