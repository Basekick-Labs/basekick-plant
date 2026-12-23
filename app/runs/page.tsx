import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { FAULTS, ONSET_SAMPLE, SAMPLE_MINUTES } from '@/lib/process'
import { deviation, getRun } from '@/lib/runs'

export const metadata: Metadata = { title: 'Runs' }

export default async function RunsPage() {
  await connection()
  const rows = await Promise.all(
    [0, ...FAULTS.map((f) => f.id)].map(async (id) => {
      try {
        const run = await getRun(id)
        const d = deviation(run)
        const peak = Math.max(...d.count)
        // Off-normal share after onset, in 24 buckets for the strip.
        const after = d.offNormal.slice(ONSET_SAMPLE - 1)
        const strip = Array.from({ length: 32 }, (_, i) => {
          const part = after.slice(Math.floor((i * after.length) / 32), Math.floor(((i + 1) * after.length) / 32))
          return part.filter(Boolean).length / Math.max(1, part.length)
        })
        return { id, first: d.firstOffNormal, peak, strip, ms: run.ms }
      } catch {
        return { id, first: null, peak: null, strip: [], ms: null }
      }
    }),
  )
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink">Runs</h1>
      <p className="mb-8 mt-2 max-w-3xl text-body">
        One 48-hour simulation of each fault, plus the fault-free run. The fault switches on at 08:00. “First deviation” is
        when the plant first leaves normal operation by this room’s rule: a tag past 4σ, or two past 3σ, each held for three
        samples. Faults 3, 9 and 15 are known to be nearly invisible in these variables.
      </p>
      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-tint/50 text-xs uppercase tracking-[0.08em] text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Run</th>
              <th className="px-4 py-3 font-medium">Fault</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">Off normal after 08:00</th>
              <th className="px-4 py-3 text-right font-medium">First deviation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const f = FAULTS.find((x) => x.id === r.id)
              return (
                <tr key={r.id} className="hover:bg-tint/40">
                  <td className="px-4 py-3 font-mono text-xs text-muted">{r.id === 0 ? 'normal' : `IDV(${r.id})`}</td>
                  <td className="px-4 py-3">
                    <Link href={`/runs/${r.id}`} className="font-medium text-ink hover:text-accent">
                      {r.id === 0 ? 'Fault-free run' : f?.name}
                    </Link>
                    {f && <span className="ml-2 text-xs text-muted">{f.kind}</span>}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <div className="flex h-4 w-48 items-end gap-px" aria-hidden="true">
                      {r.strip.map((v, i) => (
                        <div key={i} className={`flex-1 rounded-[1px] ${v > 0.5 ? 'bg-down' : v > 0 ? 'bg-warn' : 'bg-line'}`} style={{ height: `${25 + v * 75}%` }} />
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {r.id === 0 ? (
                      <span className="text-muted">none (by design)</span>
                    ) : r.first ? (
                      <span className="text-ink">+{(r.first - ONSET_SAMPLE) * SAMPLE_MINUTES} min</span>
                    ) : (
                      <span className="text-muted">not seen</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-muted">
        Each run is read from Arc once (960 rows × 52 tags) and kept in memory: the data never change.
      </p>
    </div>
  )
}
