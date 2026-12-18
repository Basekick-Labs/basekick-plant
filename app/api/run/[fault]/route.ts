import { connection } from 'next/server'
import { parseFault, parseSample } from '@/lib/runs'
import { buildView } from '@/lib/view'

// One run at a chosen sample, for the replay page. Both inputs are parsed
// into small integers before they reach any query.
export async function GET(req: Request, { params }: { params: Promise<{ fault: string }> }) {
  await connection()
  const fault = parseFault((await params).fault)
  const sample = parseSample(new URL(req.url).searchParams.get('sample') ?? '')
  if (fault === null || sample === null) return Response.json({ error: 'Not found.' }, { status: 404 })
  try {
    return Response.json(await buildView(fault, sample), { headers: { 'Cache-Control': 'public, max-age=3600' } })
  } catch (err) {
    console.error('run:', (err as Error).message)
    return Response.json({ error: 'The run can’t be read right now.' }, { status: 503 })
  }
}
