import { hasArc } from '@/lib/arc'
import { loadRuns } from '@/lib/runs'
import { fromBasekick } from '@/lib/task-auth'

// The load task: POST /_basekick/load, signed by Basekick. It writes each run
// that isn't in Arc yet, and reports the rest; daily, it's also the check.
export async function POST(req: Request) {
  if (!fromBasekick(req, '/_basekick/load')) return new Response('forbidden\n', { status: 403 })
  if (!hasArc()) return new Response('no Arc database configured\n', { status: 503 })
  const report = await loadRuns()
  const partial = report.some((r) => r.includes('PARTIAL'))
  return new Response(report.join('\n') + '\n', { status: partial ? 500 : 200, headers: { 'Content-Type': 'text/plain' } })
}
