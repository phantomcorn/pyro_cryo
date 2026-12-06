import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import './MonitorSheet.css'
import './MonitorTheme.css'

const CLOSED = 14 // px: closed, only a sliver of folder plus its tab shows
const TAB = 38 // px: the tab rises above the folder's top edge
const STEP = 40
const maxHeight = () => Math.round(window.innerHeight * 0.92)
const clamp = (n: number) => Math.min(Math.max(n, CLOSED), maxHeight())

/**
 * Bottom sheet. Closed, only the handle shows and the shop fills the page.
 * Drag the handle up to expand it over the shop; click it (or press Enter) to toggle.
 */
export function MonitorSheet({ children, startOpen, collapseKey = 0 }: { children: ReactNode; startOpen: boolean; collapseKey?: number }) {
  const [height, setHeight] = useState(() => (startOpen ? clamp(window.innerHeight * 0.6) : CLOSED))
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null)
  const [seenKey, setSeenKey] = useState(collapseKey)

  // A new collapseKey closes the sheet so the shop window underneath is visible (state adjusted during render).
  if (collapseKey !== seenKey) {
    setSeenKey(collapseKey)
    setHeight(CLOSED)
  }

  const toggle = () => setHeight((h) => (h > CLOSED ? CLOSED : clamp(window.innerHeight * 0.6)))

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault() // no text selection / native drag while resizing
    e.currentTarget.focus({ focusVisible: false } as FocusOptions) // preventDefault suppresses click-to-focus; keep the ring for keyboard use only
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, h: height, moved: false }
    setDragging(true)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    if (Math.abs(e.clientY - d.y) > 4) d.moved = true
    if (d.moved) setHeight(clamp(d.h + (d.y - e.clientY)))
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (!d) return
    if (!d.moved) toggle()
    else if (height < CLOSED + 60) setHeight(CLOSED) // dragged almost shut: snap closed
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') setHeight((h) => clamp(h + STEP))
    else if (e.key === 'ArrowDown') setHeight((h) => clamp(h - STEP))
    else if (e.key === 'Home') setHeight(CLOSED)
    else if (e.key === 'End') setHeight(maxHeight())
    else if (e.key === 'Enter' || e.key === ' ') toggle()
    else return
    e.preventDefault()
  }

  const pct = Math.round(((height - CLOSED) / Math.max(maxHeight() - CLOSED, 1)) * 100)
  return (
    <>
      <div aria-hidden="true" style={{ height: height + TAB }} /> {/* keeps the shop scrollable above the sheet and its tab */}
      <section className={`sheet${dragging ? ' dragging' : ''}`} style={{ height }} aria-label="Monitor">
        <div
          className="sheet-handle"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Monitor panel. Drag up to expand, or use the arrow keys."
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-controls="monitor-body"
          tabIndex={0}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
        >
          <span className="sheet-grip" aria-hidden="true"><i /><i /><i /></span>
          <span className="sheet-title">Monitor</span>
        </div>
        <div className="sheet-body" id="monitor-body" inert={height <= CLOSED}>{children}</div>
      </section>
    </>
  )
}
