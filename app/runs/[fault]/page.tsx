import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ControlRoom } from '@/components/control-room'
import { faultName } from '@/lib/process'
import { parseFault } from '@/lib/runs'

type Props = { params: Promise<{ fault: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = parseFault((await params).fault)
  return f === null ? {} : { title: faultName(f) }
}

export default async function RunPage({ params }: Props) {
  const fault = parseFault((await params).fault)
  if (fault === null) notFound()
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6">
      <Link href="/runs" className="text-sm text-accent hover:text-accent-strong">
        ← All runs
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink">Replay: {faultName(fault)}</h1>
      <ControlRoom mode="replay" fault={fault} />
    </div>
  )
}
