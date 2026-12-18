import 'server-only'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { arcQuery, arcWrite, line, MEASUREMENT } from './arc'
import { ONSET_SAMPLE, SAMPLE_MINUTES, SAMPLES, TAG_IDS } from './process'
import NORMAL from './tep-normal.json'

/**
 * The runs: the fault-free run and one run of each of the 20 faults (run 1 of
 * Rieth et al.'s testing set), stored in Arc once and replayed from there.
 * Each run sits at a fixed anchor time, a week apart, so its points never
 * move and a reload can't duplicate them.
 */

export const FAULT_IDS = Array.from({ length: 21 }, (_, i) => i)
const ANCHOR = Date.UTC(2020, 0, 6) // a Monday

export function runStart(fault: number): number {
  return ANCHOR + fault * 7 * 86_400_000
}
export function sampleTime(fault: number, sample: number): number {
  return runStart(fault) + (sample - 1) * SAMPLE_MINUTES * 60_000
}

/** Fault id from untrusted input: an integer 0–20, else null. */
export function parseFault(v: unknown): number | null {
  const n = typeof v === 'string' && /^\d{1,2}$/.test(v) ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isInteger(n) && n >= 0 && n <= 20 ? n : null
}
/** Sample from untrusted input: an integer 1–960, else null. */
export function parseSample(v: unknown): number | null {
  const n = typeof v === 'string' && /^\d{1,3}$/.test(v) ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isInteger(n) && n >= 1 && n <= SAMPLES ? n : null
}

// ---------- loading ----------

type Row = { fault: number; sample: number; values: number[] }

function readSlice(): Row[] {
  const csv = gunzipSync(readFileSync(path.join(process.cwd(), 'data/tep-runs.csv.gz'))).toString('utf8')
  const [head, ...lines] = csv.trim().split('\n')
  const cols = head.split(',')
  const idx = TAG_IDS.map((t) => cols.indexOf(t))
  if (idx.some((i) => i < 0)) throw new Error('tep-runs.csv: missing columns')
  return lines.map((l) => {
    const c = l.split(',')
    return { fault: Number(c[0]), sample: Number(c[1]), values: idx.map((i) => Number(c[i])) }
  })
}

/**
 * Points per run. Arc answers a measurement that doesn't exist yet with no
 * rows, so an error here (a timeout, a busy Arc) is never "empty": it fails the
 * load, which would otherwise write every run again (Arc doesn't upsert).
 */
async function countByFault(): Promise<Map<number, number>> {
  const { rows } = await arcQuery(`SELECT fault, count(*) AS n FROM ${MEASUREMENT} GROUP BY fault`, 40_000)
  return new Map(rows.map((r) => [Number(r.fault), Number(r.n)]))
}

/**
 * Writes each run that isn't fully in Arc yet, one request per run (~700 KB,
 * under Arc's ~7 MB limit). A run with some points but not all is reported,
 * not patched: Arc doesn't upsert, so rewriting it would duplicate points.
 */
export async function loadRuns(): Promise<string[]> {
  let have = await countByFault()
  // Arc buffers writes for a few seconds: a count soon after a load runs low.
  const partial = () => [...have.values()].some((n) => n > 0 && n < SAMPLES)
  for (let i = 0; partial() && i < 6; i++) {
    await new Promise((ok) => setTimeout(ok, 5000))
    have = await countByFault()
  }
  const report: string[] = []
  const rows = readSlice()
  for (const f of FAULT_IDS) {
    const n = have.get(f) ?? 0
    if (n === SAMPLES) {
      report.push(`run ${f}: present`)
      continue
    }
    if (n > SAMPLES) {
      report.push(`run ${f}: DUPLICATED (${n} of ${SAMPLES}); not rewritten`)
      continue
    }
    if (n > 0) {
      report.push(`run ${f}: PARTIAL (${n} of ${SAMPLES}); not rewritten`)
      continue
    }
    const lines = rows
      .filter((r) => r.fault === f)
      .map((r) =>
        line(
          { fault: String(f) },
          { sample: { int: r.sample }, ...Object.fromEntries(TAG_IDS.map((t, i) => [t, r.values[i]])) },
          sampleTime(f, r.sample),
        ),
      )
    await arcWrite(lines)
    report.push(`run ${f}: wrote ${lines.length}`)
  }
  return report
}

// ---------- reading ----------

export type Run = { fault: number; samples: number[]; values: Record<string, number[]>; ms: number; sql: string }

const runs = new Map<number, Promise<Run>>()

/** A whole run, read from Arc once per process: the data never change. */
export function getRun(fault: number): Promise<Run> {
  let p = runs.get(fault)
  if (!p) {
    const sql = `SELECT sample, ${TAG_IDS.join(', ')}
  FROM ${MEASUREMENT}
 WHERE fault = '${fault}'
   AND time >= '${new Date(runStart(fault)).toISOString()}'
   AND time < '${new Date(sampleTime(fault, SAMPLES + 1)).toISOString()}'
 ORDER BY time`
    p = arcQuery(sql).then(({ rows, ms }) => {
      if (rows.length !== SAMPLES) throw new Error(`run ${fault}: ${rows.length} of ${SAMPLES} samples in Arc`)
      return {
        fault,
        samples: rows.map((r) => Number(r.sample)),
        values: Object.fromEntries(TAG_IDS.map((t) => [t, rows.map((r) => Number(r[t]))])),
        ms,
        sql,
      }
    })
    p.catch(() => runs.delete(fault))
    runs.set(fault, p)
  }
  return p
}

// ---------- deviation from the fault-free run ----------

const STATS = NORMAL as Record<string, { mean: number; std: number }>

export type Level = 0 | 1 | 2 // normal, warning (>3σ), alarm (>4σ), each held 3 samples
export type AlarmEvent = { sample: number; tag: string; level: 1 | 2; z: number }

export type Deviation = {
  /** z-score of every tag at every sample. */
  z: Record<string, number[]>
  /** Each tag's level at every sample. */
  level: Record<string, Level[]>
  /** Tags at warning or worse, per sample. */
  count: number[]
  /** The plant is off-normal: a tag in alarm, or two or more in warning. */
  offNormal: boolean[]
  /** Each time a tag rises to warning or alarm. */
  events: AlarmEvent[]
  /** The first off-normal sample at or after the fault's onset, if any. */
  firstOffNormal: number | null
}

const deviations = new Map<number, Deviation>()

export function deviation(run: Run): Deviation {
  const cached = deviations.get(run.fault)
  if (cached) return cached
  const n = run.samples.length
  const z: Record<string, number[]> = {}
  const level: Record<string, Level[]> = {}
  const events: AlarmEvent[] = []
  const count = new Array(n).fill(0)
  const alarms = new Array(n).fill(0)
  for (const t of TAG_IDS) {
    const s = STATS[t]
    z[t] = run.values[t].map((x) => (s.std > 0 ? (x - s.mean) / s.std : 0))
    level[t] = new Array(n).fill(0)
    let prev: Level = 0
    for (let i = 0; i < n; i++) {
      const held = (k: number) => i >= 2 && [0, 1, 2].every((d) => Math.abs(z[t][i - d]) > k)
      const l: Level = held(4) ? 2 : held(3) ? 1 : 0
      level[t][i] = l
      if (l > 0) count[i]++
      if (l === 2) alarms[i]++
      if (l > prev) events.push({ sample: run.samples[i], tag: t, level: l as 1 | 2, z: z[t][i] })
      prev = l
    }
  }
  events.sort((a, b) => a.sample - b.sample)
  const offNormal = count.map((c, i) => alarms[i] >= 1 || c >= 2)
  const i0 = run.samples.findIndex((s, i) => s >= ONSET_SAMPLE && offNormal[i])
  const d: Deviation = { z, level, count, offNormal, events, firstOffNormal: run.fault === 0 || i0 < 0 ? null : run.samples[i0] }
  deviations.set(run.fault, d)
  return d
}
