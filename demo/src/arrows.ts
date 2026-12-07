import type { LogEvent } from './types'

/** The five arrows of the live diagram. */
export type ArrowKey = 'u2m' | 'm2u' | 'm2p' | 'p2m' | 'hook'
export type Tone = 'req' | 'ok' | 'bad' | 'hook'
export interface Flash { id: string; tone: Tone }

/** Which arrow should light up for a given event (null = nothing to show). */
export function arrowFor(ev: LogEvent): { key: ArrowKey; tone: Tone } | null {
  switch (ev.kind) {
    case 'in': return { key: 'u2m', tone: 'req' }
    case 'out-resp': return { key: 'm2u', tone: 'ok' }
    case 'out': return { key: 'm2p', tone: 'req' }
    case 'in-resp': return { key: 'p2m', tone: (ev.status ?? 0) < 400 ? 'ok' : 'bad' }
    case 'webhook': return { key: 'hook', tone: ev.verified === 'invalid' ? 'bad' : 'hook' }
    // The merchant could not get any answer from pyro_cryo: light the reply arrow red.
    case 'error': return ev.title.includes('unreachable') ? { key: 'p2m', tone: 'bad' } : null
    default: return null
  }
}

export type NodeKey = 'user' | 'merchant' | 'pyro'
export const NODE_NAME: Record<NodeKey, string> = { user: 'User', merchant: 'Merchant', pyro: 'PyroCryo' }
/** The two shapes each arrow connects. */
export const ENDS: Record<ArrowKey, [NodeKey, NodeKey]> = {
  u2m: ['user', 'merchant'],
  m2u: ['merchant', 'user'],
  m2p: ['merchant', 'pyro'],
  p2m: ['pyro', 'merchant'],
  hook: ['pyro', 'merchant'],
}

export interface Trace { key: ArrowKey; tone: Tone }

/**
 * Arrows to highlight for a log entry: its own, plus everything it caused.
 * Hovering "customer clicked checkout" therefore traces the whole exchange it started.
 */
export function traceFor(ev: LogEvent, events: LogEvent[]): Trace[] {
  const own = arrowFor(ev)
  const out: Trace[] = own ? [own] : []
  for (const e of events) {
    if (e.parent !== ev.id) continue
    const a = arrowFor(e)
    if (a && !out.some((o) => o.key === a.key)) out.push(a)
  }
  return out
}

/** "User ➔ Merchant ➔ PyroCryo": the shapes a trace touches, left to right. */
export function traceCaption(trace: Trace[]): string {
  const touched = new Set(trace.flatMap((t) => ENDS[t.key]))
  return (['user', 'merchant', 'pyro'] as NodeKey[]).filter((n) => touched.has(n)).map((n) => NODE_NAME[n]).join(' ➔ ')
}
