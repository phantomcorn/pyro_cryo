import './LiveFlow.css'
import { ENDS, type ArrowKey, type Flash, type NodeKey, type Trace } from './arrows'

interface ArrowDef { key: ArrowKey; x1: number; x2: number; y: number; label: string }

const ARROWS: ArrowDef[] = [
  { key: 'u2m', x1: 150, x2: 285, y: 92, label: 'request' },
  { key: 'm2u', x1: 285, x2: 150, y: 128, label: 'response' },
  { key: 'm2p', x1: 435, x2: 565, y: 78, label: 'request' },
  { key: 'p2m', x1: 565, x2: 435, y: 110, label: 'response' },
  { key: 'hook', x1: 565, x2: 435, y: 142, label: 'webhook' },
]

function Arrow({ a }: { a: ArrowDef }) {
  const d = Math.sign(a.x2 - a.x1)
  const head = `${a.x2},${a.y} ${a.x2 - d * 11},${a.y - 6} ${a.x2 - d * 11},${a.y + 6}`
  return (
    <>
      <line x1={a.x1} y1={a.y} x2={a.x2 - d * 8} y2={a.y} />
      <polygon points={head} />
    </>
  )
}

export function LiveFlow({ flashes, trace }: { flashes: Partial<Record<ArrowKey, Flash>>; trace: Trace[] }) {
  const tracing = trace.length > 0
  const onArrows = new Set(trace.map((t) => t.key))
  const onNodes = new Set<NodeKey>(trace.flatMap((t) => ENDS[t.key]))
  const node = (n: NodeKey) => `node${onNodes.has(n) ? ' on' : ''}`
  return (
    <svg className={`live${tracing ? ' tracing' : ''}`} viewBox="0 0 720 240" role="img" aria-label="User, Merchant and PyroCryo, with arrows that light up when requests are sent or received">
      {/* idle arrows */}
      <g className="arrows idle">
        {ARROWS.map((a) => <g key={a.key} className={`wire${onArrows.has(a.key) ? ' on' : ''}`}><Arrow a={a} /></g>)}
      </g>
      {/* lit arrows: remounted (new key) on every event so the fade-out animation restarts */}
      <g className="arrows">
        {ARROWS.map((a) => {
          const f = flashes[a.key]
          return f ? <g key={`${a.key}-${f.id}`} className={`lit tone-${f.tone}`}><Arrow a={a} /></g> : null
        })}
      </g>
      {/* traced arrows: dashed and animated for as long as a log is hovered or pinned */}
      {trace.map((t) => (
        <g key={`trace-${t.key}`} className={`lit held tone-${t.tone}`}>
          <Arrow a={ARROWS.find((a) => a.key === t.key)!} />
        </g>
      ))}
      {ARROWS.map((a) => (
        <text key={a.key} className={`alabel${onArrows.has(a.key) ? ' on' : ''}`} x={(a.x1 + a.x2) / 2} y={a.y - 9} textAnchor="middle">{a.label}</text>
      ))}

      {/* Icons are drawn on a 400x400 canvas, scaled to ~128px, in the theme palette. */}
      <g transform="translate(90 110) scale(.32) translate(-200 -200)"><g className={`icon ${node('user')}`}>
        <path className="ic-ink" d="M80 345 C80 255 140 242 200 242 C260 242 322 255 322 345 Z" transform="translate(10 8)" />
        <path className="ic-accent" d="M80 340 C80 255 140 242 200 242 C260 242 322 255 322 340 Z" />
        <path className="ic-paper" d="M164 238 L200 292 L236 238 Z" />
        <circle className="ic-ink" cx="208" cy="143" r="64" />
        <circle className="ic-paper" cx="200" cy="135" r="62" />
        <path className="ic-hair" d="M140 118 A62 62 0 0 1 260 118 C232 100 168 100 140 118 Z" />
        <rect className="ic-fill-ink" x="176" y="134" width="10" height="10" /><rect className="ic-fill-ink" x="214" y="134" width="10" height="10" /><rect className="ic-fill-ink" x="184" y="160" width="32" height="8" />
      </g></g>
      <g transform="translate(360 110) scale(.32) translate(-200 -200)"><g className={`icon ${node('merchant')}`}>
        <rect className="ic-ink" x="92" y="176" width="244" height="164" rx="8" />
        <polygon className="ic-ink" points="72,106 354,106 336,176 92,176" />
        <rect className="ic-paper" x="78" y="164" width="244" height="164" rx="8" />
        <polygon className="ic-accent" points="58,98 340,98 322,164 78,164" />
        <path className="ic-line" d="M164 98 L160 164 M246 98 L244 164" />
        <rect className="ic-paper" x="110" y="196" width="100" height="84" rx="8" fill="#fff" />
        <rect className="ic-door" x="232" y="198" width="60" height="130" />
        <circle className="ic-fill-paper" cx="248" cy="264" r="6" />
      </g></g>
      <g transform="translate(630 110) scale(.32) translate(-200 -200)"><g className={`icon ${node('pyro')}`}>
        <rect className="ic-ink" x="94" y="94" width="232" height="244" rx="20" />
        <rect className="ic-paper" x="80" y="80" width="230" height="240" rx="20" />
        <path className="ic-accent" d="M137 318 V192 A63 63 0 0 1 263 192 V318 Z" />
        <circle className="ic-paper" cx="200" cy="232" r="30" />
        <text className="ic-dollar" x="200" y="244" textAnchor="middle">$</text>
      </g></g>

      <text className={`name ${node('user')}`} x="90" y="214" textAnchor="middle">User</text>
      <text className={`name ${node('merchant')}`} x="360" y="214" textAnchor="middle">Merchant</text>
      <text className={`name ${node('pyro')}`} x="630" y="214" textAnchor="middle">PyroCryo</text>
    </svg>
  )
}
