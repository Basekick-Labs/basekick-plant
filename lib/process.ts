/**
 * The Tennessee Eastman process: the benchmark plant of Downs and Vogel,
 * "A plant-wide industrial process control problem", Computers & Chemical
 * Engineering 17(3), 1993. Names and units follow the paper's tables; the
 * data are Rieth et al.'s simulations (Harvard Dataverse, doi:10.7910/DVN/6C3JR1,
 * public domain): 3-minute samples, 960 a run (48 hours), faults switched on
 * after sample 160 (8 hours).
 */

export const SAMPLES = 960
export const SAMPLE_MINUTES = 3
export const ONSET_SAMPLE = 161

export type Unit = string
export type Tag = { id: string; name: string; unit: Unit; area: Area }
export type Area = 'feeds' | 'reactor' | 'separator' | 'compressor' | 'stripper' | 'analyzers' | 'valves'

const m = (n: number, name: string, unit: Unit, area: Area): Tag => ({ id: `xmeas_${n}`, name, unit, area })
const v = (n: number, name: string, area: Area): Tag => ({ id: `xmv_${n}`, name, unit: '%', area })

export const TAGS: Tag[] = [
  m(1, 'A feed', 'kscmh', 'feeds'),
  m(2, 'D feed', 'kg/h', 'feeds'),
  m(3, 'E feed', 'kg/h', 'feeds'),
  m(4, 'A and C feed', 'kscmh', 'feeds'),
  m(5, 'Recycle flow', 'kscmh', 'compressor'),
  m(6, 'Reactor feed rate', 'kscmh', 'reactor'),
  m(7, 'Reactor pressure', 'kPa', 'reactor'),
  m(8, 'Reactor level', '%', 'reactor'),
  m(9, 'Reactor temperature', '°C', 'reactor'),
  m(10, 'Purge rate', 'kscmh', 'compressor'),
  m(11, 'Separator temperature', '°C', 'separator'),
  m(12, 'Separator level', '%', 'separator'),
  m(13, 'Separator pressure', 'kPa', 'separator'),
  m(14, 'Separator underflow', 'm³/h', 'separator'),
  m(15, 'Stripper level', '%', 'stripper'),
  m(16, 'Stripper pressure', 'kPa', 'stripper'),
  m(17, 'Product flow', 'm³/h', 'stripper'),
  m(18, 'Stripper temperature', '°C', 'stripper'),
  m(19, 'Stripper steam flow', 'kg/h', 'stripper'),
  m(20, 'Compressor work', 'kW', 'compressor'),
  m(21, 'Reactor cooling water outlet', '°C', 'reactor'),
  m(22, 'Condenser cooling water outlet', '°C', 'separator'),
  ...['A', 'B', 'C', 'D', 'E', 'F'].map((c, i) => m(23 + i, `Reactor feed, ${c}`, 'mol%', 'analyzers')),
  ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((c, i) => m(29 + i, `Purge gas, ${c}`, 'mol%', 'analyzers')),
  ...['D', 'E', 'F', 'G', 'H'].map((c, i) => m(37 + i, `Product, ${c}`, 'mol%', 'analyzers')),
  v(1, 'D feed valve', 'valves'),
  v(2, 'E feed valve', 'valves'),
  v(3, 'A feed valve', 'valves'),
  v(4, 'A and C feed valve', 'valves'),
  v(5, 'Compressor recycle valve', 'valves'),
  v(6, 'Purge valve', 'valves'),
  v(7, 'Separator liquid valve', 'valves'),
  v(8, 'Stripper product valve', 'valves'),
  v(9, 'Stripper steam valve', 'valves'),
  v(10, 'Reactor cooling water valve', 'valves'),
  v(11, 'Condenser cooling water valve', 'valves'),
]

export const TAG_IDS = TAGS.map((t) => t.id)
export const TAG_BY_ID = Object.fromEntries(TAGS.map((t) => [t.id, t]))

/** The tags the control room shows on its flowsheet and trends. */
export const TRENDS = ['xmeas_7', 'xmeas_9', 'xmeas_21', 'xmeas_12', 'xmeas_15', 'xmeas_17'] as const

export type Fault = { id: number; name: string; kind: 'Step' | 'Random variation' | 'Slow drift' | 'Sticking' | 'Unknown' }

/** IDV(1)–IDV(20), Downs and Vogel (1993), table 8. Faults 16–20 were never described. */
export const FAULTS: Fault[] = [
  { id: 1, name: 'A/C feed ratio, B composition constant', kind: 'Step' },
  { id: 2, name: 'B composition, A/C ratio constant', kind: 'Step' },
  { id: 3, name: 'D feed temperature', kind: 'Step' },
  { id: 4, name: 'Reactor cooling water inlet temperature', kind: 'Step' },
  { id: 5, name: 'Condenser cooling water inlet temperature', kind: 'Step' },
  { id: 6, name: 'A feed loss', kind: 'Step' },
  { id: 7, name: 'C header pressure loss', kind: 'Step' },
  { id: 8, name: 'A, B, C feed composition', kind: 'Random variation' },
  { id: 9, name: 'D feed temperature', kind: 'Random variation' },
  { id: 10, name: 'C feed temperature', kind: 'Random variation' },
  { id: 11, name: 'Reactor cooling water inlet temperature', kind: 'Random variation' },
  { id: 12, name: 'Condenser cooling water inlet temperature', kind: 'Random variation' },
  { id: 13, name: 'Reaction kinetics', kind: 'Slow drift' },
  { id: 14, name: 'Reactor cooling water valve', kind: 'Sticking' },
  { id: 15, name: 'Condenser cooling water valve', kind: 'Sticking' },
  { id: 16, name: 'Not described', kind: 'Unknown' },
  { id: 17, name: 'Not described', kind: 'Unknown' },
  { id: 18, name: 'Not described', kind: 'Unknown' },
  { id: 19, name: 'Not described', kind: 'Unknown' },
  { id: 20, name: 'Not described', kind: 'Unknown' },
]

export function faultName(id: number): string {
  if (id === 0) return 'Normal operation'
  const f = FAULTS.find((x) => x.id === id)
  return f ? `IDV(${id}) ${f.name}${f.kind === 'Unknown' ? '' : `, ${f.kind.toLowerCase()}`}` : `IDV(${id})`
}

/** Sim time of a sample, as hh:mm from the run's start. */
export function simClock(sample: number): string {
  const min = (sample - 1) * SAMPLE_MINUTES
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}
