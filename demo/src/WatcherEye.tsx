import { useState } from 'react'
import { useWatcher } from './hooks'

const LABEL = { online: 'Watcher online', offline: 'Watcher offline', unknown: 'Watcher status unknown' } as const
const EYE = 'M 60 230 C 110 148, 290 148, 340 230 C 290 312, 110 312, 60 230 Z'
const BLOCKS = [0, 1, 2, 3]
// Five rectangular lashes: [x, y, rotation, fill], each drawn with a hard shadow like the Monitor.
const LASHES: [number, number, number, string][] = [[112, 142, -38, '#4F3F7A'], [156, 114, -18, '#6A5A99'], [200, 102, 0, '#7C6BAE'], [244, 114, 18, '#6A5A99'], [288, 142, 38, '#4F3F7A']]

/** Self-contained: polls the watcher status itself and pins to the top-right of the viewport. */
export function WatcherEye() {
  const info = useWatcher()
  const { state } = info
  const [dismissed, setDismissed] = useState(false) // Escape hides the tooltip without moving focus or pointer (WCAG 1.4.13)

  return (
    <div
      className={`eye eye-${state}${dismissed ? ' dismissed' : ''}`}
      role="status"
      aria-label={info.detail ? `${LABEL[state]}. ${info.detail}` : LABEL[state]}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Escape') setDismissed(true) }}
      onPointerEnter={() => setDismissed(false)}
      onFocus={() => setDismissed(false)}
    >
      <svg width="110" height="96" viewBox="40 40 320 280" fill="none" aria-hidden="true">
        <defs>
          <clipPath id="eye-clip"><path d={EYE} /></clipPath>
        </defs>
        {state === 'offline' ? (
          // Closed eye: a single sagging lid line.
          <path d="M 60 215 C 112 288, 288 288, 340 215" stroke="#26352E" strokeWidth="11" strokeLinecap="round" />
        ) : (
          <>
            {LASHES.map(([x, y, r, fill]) => (
              <g key={x} transform={`translate(${x}, ${y}) rotate(${r})`}>
                <rect x="-8" y="-48" width="18" height="52" fill="#26352E" />
                <rect x="-12" y="-52" width="18" height="52" fill={fill} stroke="#26352E" strokeWidth="5" />
              </g>
            ))}
            <path d={EYE} fill="#fff" />
            <g clipPath="url(#eye-clip)">
              <circle cx="200" cy="230" r="62" className="iris-outer" stroke="#26352E" strokeWidth="4" />
              <circle cx="200" cy="230" r="44" className="iris-inner" stroke="#26352E" strokeWidth="3" />
              <circle cx="200" cy="230" r="26" fill="#26352E" />
              {/* Invisible horizontal rail through the pupil; processing blocks slide along it. */}
              {BLOCKS.map((i) => (
                <rect key={i} className="block" x="0" y="217" width="26" height="26" fill="#fff" stroke="#26352E" strokeWidth="4" style={{ animationDelay: `${-i * 0.85}s` }} />
              ))}
            </g>
            <path d={EYE} stroke="#26352E" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
      <span className="eye-tip">
        <strong>{LABEL[state]}</strong>
        <span>{info.detail}</span>
        {info.lastBlock ? <span>last block {info.lastBlock}</span> : null}
      </span>
    </div>
  )
}
