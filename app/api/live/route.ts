import { connection } from 'next/server'
import { buildView, liveCursor } from '@/lib/view'

// The shared live plant: where the replay is comes from the clock.
export async function GET() {
  await connection()
  const c = liveCursor()
  try {
    const view = await buildView(c.fault, c.sample)
    return Response.json({ ...view, nextRunInS: c.nextRunInS }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('live:', (err as Error).message)
    return Response.json({ error: 'The plant data can’t be read right now.' }, { status: 503 })
  }
}
