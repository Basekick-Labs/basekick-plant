'use client'

import { TAG_BY_ID } from '@/lib/process'

type T = { tag: string; value: number; z: number; level: 0 | 1 | 2 }

/** Where each tag sits on the drawing, and its short label. */
const CHIPS: { tag: string; x: number; y: number; label: string }[] = [
  { tag: 'xmeas_1', x: 18, y: 92, label: 'A feed' },
  { tag: 'xmeas_2', x: 18, y: 152, label: 'D feed' },
  { tag: 'xmeas_3', x: 18, y: 212, label: 'E feed' },
  { tag: 'xmeas_4', x: 18, y: 272, label: 'A+C feed' },
  { tag: 'xmeas_7', x: 248, y: 168, label: 'Pressure' },
  { tag: 'xmeas_8', x: 248, y: 218, label: 'Level' },
  { tag: 'xmeas_9', x: 248, y: 268, label: 'Temperature' },
  { tag: 'xmeas_21', x: 232, y: 352, label: 'Cooling water out' },
  { tag: 'xmv_10', x: 232, y: 402, label: 'Cooling water valve' },
  { tag: 'xmeas_20', x: 470, y: 16, label: 'Compressor work' },
  { tag: 'xmeas_5', x: 300, y: 16, label: 'Recycle flow' },
  { tag: 'xmeas_10', x: 640, y: 16, label: 'Purge' },
  { tag: 'xmeas_22', x: 430, y: 118, label: 'Condenser CW out' },
  { tag: 'xmeas_11', x: 560, y: 190, label: 'Temperature' },
  { tag: 'xmeas_12', x: 560, y: 240, label: 'Level' },
  { tag: 'xmeas_13', x: 560, y: 290, label: 'Pressure' },
  { tag: 'xmeas_14', x: 600, y: 362, label: 'Underflow' },
  { tag: 'xmeas_15', x: 822, y: 168, label: 'Level' },
  { tag: 'xmeas_16', x: 822, y: 218, label: 'Pressure' },
  { tag: 'xmeas_18', x: 822, y: 268, label: 'Temperature' },
  { tag: 'xmeas_19', x: 822, y: 318, label: 'Steam' },
  { tag: 'xmeas_17', x: 822, y: 402, label: 'Product' },
]

const STYLE = {
  0: { fill: '#FFFFFF', stroke: '#C9D6C6', text: '#0F271A' },
  1: { fill: '#F4E6C8', stroke: '#B7801B', text: '#6b4a0d' },
  2: { fill: '#F6DCD5', stroke: '#B4442F', text: '#7a2a1c' },
} as const

function fmt(v: number): string {
  const a = Math.abs(v)
  return a >= 1000 ? v.toFixed(0) : a >= 100 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3)
}

function Chip({ c, t }: { c: (typeof CHIPS)[number]; t: T | undefined }) {
  const lv = t?.level ?? 0
  const s = STYLE[lv]
  const meta = TAG_BY_ID[c.tag]
  return (
    <g transform={`translate(${c.x} ${c.y})`}>
      <title>{`${meta?.name}: ${t ? fmt(t.value) : '—'} ${meta?.unit} (${t ? (t.z >= 0 ? '+' : '') + t.z.toFixed(1) : '—'}σ from normal)`}</title>
      <rect width="150" height="42" rx="8" fill={s.fill} stroke={s.stroke} strokeWidth={lv ? 1.8 : 1}>
        {lv === 2 && <animate attributeName="stroke-opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite" />}
      </rect>
      <text x="10" y="16" className="font-mono" fontSize="10" fill="#5b6e62">
        {c.label}
      </text>
      <text x="10" y="33" className="font-mono" fontSize="14" fontWeight="600" fill={s.text}>
        {t ? fmt(t.value) : '—'}
        <tspan fontSize="10" fontWeight="400" fill="#5b6e62">
          {' '}
          {meta?.unit}
        </tspan>
      </text>
    </g>
  )
}

/**
 * A schematic of the Tennessee Eastman plant: four feeds into the reactor,
 * the condenser and separator, the recycle compressor and purge, and the
 * stripper that makes the product. Every chip is a live tag.
 */
export function Flowsheet({ tags }: { tags: T[] }) {
  const by = new Map(tags.map((t) => [t.tag, t]))
  const pipe = { fill: 'none', stroke: '#8AAEDB', strokeWidth: 3, strokeLinecap: 'round' as const }
  return (
    <svg viewBox="0 0 990 460" className="w-full" role="img" aria-label="Plant flowsheet with live tag values">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#8AAEDB" />
        </marker>
      </defs>
      {/* feeds → reactor */}
      {[113, 173, 233, 293].map((y) => (
        <path key={y} d={`M168 ${y} H200 V${Math.min(Math.max(y, 190), 300)} H226`} {...pipe} markerEnd="url(#arr)" />
      ))}
      {/* reactor */}
      <rect x="228" y="140" width="190" height="190" rx="40" fill="#EFF4ED" stroke="#487F48" strokeWidth="2" />
      <text x="323" y="155" textAnchor="middle" fontSize="11" className="font-mono" fill="#487F48">
        REACTOR
      </text>
      {/* reactor → condenser → separator */}
      <path d="M418 180 H450 V160" {...pipe} markerEnd="url(#arr)" />
      <rect x="430" y="104" width="190" height="10" rx="5" fill="#8AAEDB" opacity="0.5" />
      <path d="M520 160 V180 H546" {...pipe} markerEnd="url(#arr)" />
      {/* separator */}
      <rect x="548" y="172" width="174" height="170" rx="34" fill="#EFF4ED" stroke="#487F48" strokeWidth="2" />
      <text x="635" y="187" textAnchor="middle" fontSize="11" className="font-mono" fill="#487F48">
        SEPARATOR
      </text>
      {/* recycle: separator → compressor → reactor; purge */}
      <path d="M635 172 V80 H545" {...pipe} />
      <circle cx="520" cy="80" r="24" fill="#FFFFFF" stroke="#487F48" strokeWidth="2" />
      <text x="520" y="84" textAnchor="middle" fontSize="10" className="font-mono" fill="#487F48">
        COMP
      </text>
      <path d="M496 80 H323 V136" {...pipe} markerEnd="url(#arr)" />
      <path d="M635 80 H700 V62" {...pipe} markerEnd="url(#arr)" />
      {/* separator → stripper */}
      <path d="M635 342 V352 H760 V300 H806" {...pipe} markerEnd="url(#arr)" />
      {/* stripper */}
      <rect x="808" y="150" width="174" height="240" rx="30" fill="#EFF4ED" stroke="#487F48" strokeWidth="2" />
      <text x="895" y="165" textAnchor="middle" fontSize="11" className="font-mono" fill="#487F48">
        STRIPPER
      </text>
      {/* product */}
      <path d="M895 390 V398" {...pipe} markerEnd="url(#arr)" />
      {/* reactor cooling */}
      <path d="M323 330 V346" stroke="#8AAEDB" strokeWidth="3" strokeDasharray="3 4" />
      {CHIPS.map((c) => (
        <Chip key={c.tag} c={c} t={by.get(c.tag)} />
      ))}
    </svg>
  )
}
