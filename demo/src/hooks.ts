import { useEffect, useState } from 'react'
import { arrowFor, type ArrowKey, type Flash } from './arrows'
import type { LogEvent, MerchantConfig, Order, WatcherInfo } from './types'

export function useMerchantStream() {
  const [events, setEvents] = useState<LogEvent[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [config, setConfig] = useState<MerchantConfig | null>(null)
  const [connected, setConnected] = useState(false)
  // Latest event per arrow, set only when an event arrives live (not when history is loaded).
  const [flashes, setFlashes] = useState<Partial<Record<ArrowKey, Flash>>>({})

  useEffect(() => {
    const es = new EventSource('/merchant/api/events')
    es.onopen = () => setConnected(true)
    es.onerror = () => setConnected(false)
    es.onmessage = (m) => {
      const msg = JSON.parse(m.data)
      if (msg.type === 'init') { setEvents(msg.events); setFlashes({}) }
      if (msg.type === 'event') {
        setEvents((prev) => [...prev, msg.event])
        const a = arrowFor(msg.event)
        if (a) setFlashes((prev) => ({ ...prev, [a.key]: { id: msg.event.id, tone: a.tone } }))
      }
      if (msg.type === 'init' || msg.type === 'state') {
        setOrders(msg.orders)
        setConfig(msg.config)
      }
    }
    return () => es.close()
  }, [])

  return { events, orders, config, connected, flashes }
}

export function useWatcher(intervalMs = 5000) {
  const [info, setInfo] = useState<WatcherInfo>({ state: 'unknown', detail: 'checking…' })
  useEffect(() => {
    let live = true
    const tick = async () => {
      try {
        const r = await fetch('/merchant/api/watcher')
        const j: WatcherInfo = await r.json()
        if (live) setInfo(j)
      } catch {
        if (live) setInfo({ state: 'offline', detail: 'merchant server unreachable' })
      }
    }
    tick()
    const t = setInterval(tick, intervalMs)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [intervalMs])
  return info
}
