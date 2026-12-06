import { useState } from 'react'
import './App.css'
import { useMerchantStream } from './hooks'
import { MerchantTab } from './MerchantTab'
import { MonitorSheet } from './MonitorSheet'
import { UserTab } from './UserTab'
import { WatcherEye } from './WatcherEye'

// Old #merchant links still open the monitor.
const startOpen = ['#monitor', '#merchant'].includes(window.location.hash)

export default function App() {
  const stream = useMerchantStream()
  // Checkout clicked on an order in the Monitor: the shop window loads that invoice's PyroCryo hosted page (n makes repeat clicks count).
  const [openOrder, setOpenOrder] = useState<{ url: string; n: number } | null>(null)

  return (
    <>
      <header className="top"><div className="brand">pyrocryo</div></header>
      <WatcherEye />
      <main>
        <UserTab config={stream.config} open={openOrder} />
      </main>
      {/* Always mounted, so arrows keep lighting while the panel is closed. */}
      <MonitorSheet startOpen={startOpen} collapseKey={openOrder?.n ?? 0}>
        <MerchantTab {...stream} onCheckout={(url) => setOpenOrder((o) => ({ url, n: (o?.n ?? 0) + 1 }))} />
      </MonitorSheet>
    </>
  )
}
