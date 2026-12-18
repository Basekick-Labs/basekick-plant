import { ControlRoom } from '@/components/control-room'

export default function Page() {
  return (
    <div className="relative">
      <div aria-hidden="true" className="sky-wash pointer-events-none absolute inset-x-0 top-0 h-80" />
      <div aria-hidden="true" className="dot-field pointer-events-none absolute inset-x-0 top-0 h-80" />
      <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6">
        <p className="mb-3 flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.16em] text-accent">
          <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-accent" />
          Simulated plant · Arc demo
        </p>
        <h1 className="max-w-3xl text-balance text-3xl font-semibold tracking-[-0.03em] text-ink md:text-[2.4rem] md:leading-[1.1]">
          A chemical plant’s control room, live.
        </h1>
        <p className="mb-8 mt-3 max-w-3xl text-pretty text-body">
          The Tennessee Eastman process is the standard benchmark for plant monitoring: a reactor, condenser, separator,
          compressor and stripper, 52 measured tags. This room replays its 20 fault scenarios from Arc, one simulated 3-minute
          sample a second. Each run starts normal; at 08:00 a fault switches on. Tags are compared with the fault-free run, and
          the room flags what drifts.
        </p>
        <ControlRoom mode="live" />
      </div>
    </div>
  )
}
