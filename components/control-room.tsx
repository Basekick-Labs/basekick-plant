'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { faultName, FAULTS, ONSET_SAMPLE, SAMPLE_MINUTES, SAMPLES, simClock, TAG_BY_ID } from '@/lib/process'
import NORMAL from '@/lib/tep-normal.json'
import { LineChart } from './charts'
import { Flowsheet } from './flowsheet'

type View = {
  fault: number
  sample: number
  onset: number
  trends: { tag: string; samples: number[]; values: number[] }[]
  tags: { tag: string; value: number; z: number; level: 0 | 1 | 2 }[]
  count: { sample: number; n: number; off: boolean }[]
  events: { sample: number; tag: string; level: 1 | 2; z: number }[]
  offNormalNow: boolean
  firstOffNormal: number | null
  query: { sql: string; ms: number; rows: number }
  nextRunInS?: number
}

const STATS = NORMAL as Record<string, { mean: number; std: number }>
/** Sim time as a chart timestamp: minutes from the run's start, on a fixed day. */
const tOf = (sample: number) => Date.UTC(2000, 0, 1) + (sample - 1) * SAMPLE_MINUTES * 60_000
const clock = (d: Date) => `${String(d.getUTCHours() + (d.getUTCDate() - 1) * 24).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
const QUIET = new Set([3, 9, 15])

export function ControlRoom({ mode, fault: fixedFault }: { mode: 'live' | 'replay'; fault?: number }) {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sample, setSample] = useState(ONSET_SAMPLE + 40)
  const [playing, setPlaying] = useState(false)
  const busy = useRef(false)

  const load = useCallback(
    async (s?: number) => {
      if (busy.current) return
      busy.current = true
      try {
        const url = mode === 'live' ? '/api/live' : `/api/run/${fixedFault}?sample=${s}`
        const res = await fetch(url, { cache: 'no-store' })
        const body = await res.json()
        if (!res.ok) throw new Error(body.error ?? 'Unavailable')
        setView(body)
        setError(null)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        busy.current = false
      }
    },
    [mode, fixedFault],
  )

  // Live: follow the plant every second. Replay: load the chosen sample.
  useEffect(() => {
    if (mode !== 'live') return
    load()
    const t = setInterval(() => load(), 1000)
    return () => clearInterval(t)
  }, [mode, load])
  useEffect(() => {
    if (mode === 'replay') load(sample)
  }, [mode, sample, load])
  useEffect(() => {
    if (mode !== 'replay' || !playing) return
    const t = setInterval(() => setSample((s) => (s >= SAMPLES ? (setPlaying(false), s) : s + 1)), 250)
    return () => clearInterval(t)
  }, [mode, playing])

  if (!view) {
    return <div className="card p-8 text-center text-sm text-muted">{error ?? 'Connecting to the plant…'}</div>
  }

  const f = FAULTS.find((x) => x.id === view.fault)
  const afterOnset = view.sample >= view.onset
  const minsSince = (s: number) => (view.sample - s) * SAMPLE_MINUTES
  const status = !afterOnset
    ? { tone: 'ok', title: 'Normal operation', body: `A fault switches on at ${simClock(view.onset)}.` }
    : view.firstOffNormal !== null
      ? {
          tone: view.offNormalNow ? 'bad' : 'warn',
          title: view.offNormalNow ? 'Off-normal' : 'Off-normal earlier in this run',
          body: `First deviation from the fault-free run at ${simClock(view.firstOffNormal)}, ${(view.firstOffNormal - view.onset) * SAMPLE_MINUTES} minutes after the fault switched on.`,
        }
      : {
          tone: 'warn',
          title: 'Fault active, no deviation seen yet',
          body: QUIET.has(view.fault)
            ? `This fault is known to be nearly invisible in the measured variables: it may never show.`
            : `Switched on ${minsSince(view.onset)} minutes ago (simulated). Watching ${view.tags.length} tags.`,
        }
  const tone = { ok: 'border-accent/30 bg-accent-soft/50', warn: 'border-warn/40 bg-warn-soft/60', bad: 'border-down/40 bg-down-soft/60' }[status.tone]
  const dot = { ok: 'bg-accent animate-pulse-dot', warn: 'bg-warn', bad: 'bg-down animate-pulse' }[status.tone]
  const onsetMark = view.trends[0]?.samples.includes(view.onset) ? [{ t: tOf(view.onset), label: 'fault on' }] : []
  const end = tOf(view.sample)
  const domain: [number, number] = [end - 160 * SAMPLE_MINUTES * 60_000, end]

  return (
    <div className="space-y-5">
      {/* Status */}
      <div className={`card flex flex-wrap items-center justify-between gap-4 border p-5 ${tone}`} role="status">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${dot}`} />
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-muted">
              {view.fault === 0 ? 'Fault-free run' : `Scenario ${view.fault} of 20 · ${f?.kind}`}
            </p>
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">{faultName(view.fault)}</h2>
            <p className="mt-1 text-sm text-body">
              <strong className="text-ink">{status.title}.</strong> {status.body}
            </p>
          </div>
        </div>
        <div className="text-right font-mono">
          <p className="text-3xl font-semibold tabular-nums text-ink">{simClock(view.sample)}</p>
          <p className="text-xs text-muted">simulated run time, of 48:00</p>
          {mode === 'live' && view.nextRunInS !== undefined && (
            <p className="mt-1 text-xs text-muted">next scenario in {Math.ceil(view.nextRunInS / 60)} min</p>
          )}
        </div>
      </div>

      {mode === 'replay' && (
        <div className="card flex flex-wrap items-center gap-4 p-4">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong"
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <input
            type="range"
            min={1}
            max={SAMPLES}
            value={sample}
            onChange={(e) => setSample(Number(e.target.value))}
            className="min-w-48 flex-1 accent-[#487F48]"
            aria-label="Run time"
          />
          <span className="font-mono text-xs text-muted">
            sample {sample} of {SAMPLES} · fault on at {simClock(ONSET_SAMPLE)}
          </span>
        </div>
      )}

      {/* Flowsheet */}
      <section className="card overflow-x-auto p-4" aria-labelledby="fs">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="fs" className="font-semibold text-ink">
            Plant
          </h3>
          <p className="flex items-center gap-4 font-mono text-[11px] text-muted">
            <Legend c="bg-white border border-line-strong" l="normal" />
            <Legend c="bg-warn-soft border border-warn" l="> 3σ" />
            <Legend c="bg-down-soft border border-down" l="> 4σ" />
            <span>from the fault-free run, held 3 samples</span>
          </p>
        </div>
        <div className="min-w-[760px]">
          <Flowsheet tags={view.tags} />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        {/* Trends */}
        <section className="grid gap-4 sm:grid-cols-2" aria-label="Trends">
          {view.trends.map((tr) => {
            const meta = TAG_BY_ID[tr.tag]
            const s = STATS[tr.tag]
            const lv = view.tags.find((t) => t.tag === tr.tag)?.level ?? 0
            return (
              <div key={tr.tag} className={`card p-3 ${lv === 2 ? 'border-down/50' : lv === 1 ? 'border-warn/50' : ''}`}>
                <p className="mb-1 flex items-baseline justify-between text-sm font-medium text-ink">
                  {meta.name}
                  <span className="font-mono text-[11px] font-normal text-muted">{meta.unit}</span>
                </p>
                <LineChart
                  label={`${meta.name}, last 8 simulated hours`}
                  series={tr.samples.map((x, i) => ({ t: new Date(tOf(x)).toISOString(), v: tr.values[i] }))}
                  unit={meta.unit}
                  format={(v) => v.toFixed(s.std < 0.05 ? 2 : s.std < 0.5 ? 1 : 0)}
                  timeFormat={clock}
                  normal={[s.mean - 3 * s.std, s.mean + 3 * s.std]}
                  markers={onsetMark}
                  domain={domain}
                  minSpan={s.std * 8}
                  height={170}
                  width={420}
                  color={lv === 2 ? '#B4442F' : lv === 1 ? '#B7801B' : '#487F48'}
                />
              </div>
            )
          })}
        </section>

        <aside className="space-y-4">
          <section className="card p-4" aria-labelledby="dev">
            <h3 id="dev" className="mb-1 font-semibold text-ink">
              Tags off normal
            </h3>
            <p className="mb-3 text-xs text-muted">How many of the 52 tags are past 3σ, last 8 simulated hours.</p>
            <div className="flex h-16 items-end gap-px" aria-hidden="true">
              {view.count.map((c) => (
                <div
                  key={c.sample}
                  className={`flex-1 rounded-t-[1px] ${c.off ? 'bg-down' : c.n ? 'bg-warn' : 'bg-line'}`}
                  style={{ height: `${Math.min(100, 6 + c.n * 8)}%` }}
                />
              ))}
            </div>
            <p className="mt-2 font-mono text-xs text-body">
              now: {view.count.at(-1)?.n ?? 0} tag{view.count.at(-1)?.n === 1 ? '' : 's'}
            </p>
          </section>

          <section className="card p-4" aria-labelledby="al">
            <h3 id="al" className="mb-2 font-semibold text-ink">
              Alarm log
            </h3>
            {view.events.length === 0 ? (
              <p className="text-xs text-muted">No alarms in this run yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {view.events.map((e) => (
                  <li key={`${e.sample}-${e.tag}-${e.level}`} className="flex items-baseline gap-2 text-xs">
                    <span className="font-mono text-muted">{simClock(e.sample)}</span>
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${e.level === 2 ? 'bg-down-soft text-down' : 'bg-warn-soft text-warn'}`}>
                      {e.level === 2 ? 'ALARM' : 'WARN'}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ink">{TAG_BY_ID[e.tag]?.name}</span>
                    <span className="font-mono text-muted">
                      {e.z >= 0 ? '+' : ''}
                      {e.z.toFixed(1)}σ
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <details className="card p-5">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-medium text-ink">
          The query behind the trends
          <span className="font-mono text-xs font-normal text-muted">
            Arc ran it in {view.query.ms} ms · {view.query.rows} rows
          </span>
        </summary>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-[#0c1f15] p-4 font-mono text-xs leading-relaxed text-[#d7e6d8]">{view.query.sql}</pre>
      </details>

      {mode === 'live' && (
        <p className="text-center text-sm text-muted">
          Want a particular fault? <Link href="/runs" className="text-accent hover:text-accent-strong">Replay any of the 20 runs</Link>. Which
          fault is this one?{' '}
          <a href="https://faults-l6in.stl.basekick.dev" className="text-accent hover:text-accent-strong">
            Ask pgvector
          </a>
          , on the same plant at the same moment.
        </p>
      )}
    </div>
  )
}

function Legend({ c, l }: { c: string; l: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-[3px] ${c}`} />
      {l}
    </span>
  )
}
