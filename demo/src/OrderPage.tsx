import { useEffect, useState } from 'react'
import './OrderPage.css'

interface OrderView {
  invoiceId: string
  product: string
  amount: string
  status: string
  updatedAt: number
}

type Load = { kind: 'loading' } | { kind: 'missing' } | { kind: 'unreachable' } | { kind: 'ok'; order: OrderView }

const FINAL = new Set(['PAID', 'EXPIRED'])

function describe(status: string) {
  if (status === 'PAID') return { tone: 'paid', label: 'Paid', text: 'Your payment has been received. Thank you for your order.' }
  if (status === 'EXPIRED') return { tone: 'failed', label: 'Expired', text: 'This invoice expired before a payment was received.' }
  if (status === 'PENDING') return { tone: 'detected', label: 'Payment detected', text: 'We have seen your payment on the blockchain and are waiting for it to be confirmed. This page updates on its own.' }
  if (status === 'REVERTED') return { tone: 'pending', label: 'Payment pending', text: 'The payment was reversed on chain. We are still waiting for it to settle.' }
  return { tone: 'pending', label: 'Payment pending', text: 'We have not seen your payment yet. This page updates on its own.' }
}

export function OrderPage({ invoiceId }: { invoiceId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      let next: Load
      try {
        const r = await fetch(`/merchant/api/orders/${encodeURIComponent(invoiceId)}`)
        next = r.status === 404 ? { kind: 'missing' } : r.ok ? { kind: 'ok', order: await r.json() } : { kind: 'unreachable' }
      } catch {
        next = { kind: 'unreachable' }
      }
      if (!live) return
      setLoad(next)
      if (!(next.kind === 'ok' && FINAL.has(next.order.status))) timer = setTimeout(tick, 2000)
    }
    tick()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [invoiceId])

  const view = load.kind === 'ok' ? describe(load.order.status) : null

  return (
    <main className="order-page">
      <header className="order-brand">Demo Shop</header>
      <section className="order-card" aria-labelledby="order-title">
        <h1 id="order-title">Your order</h1>
        {load.kind === 'loading' && <p role="status">Loading order…</p>}
        {load.kind === 'missing' && <p role="status">We could not find this order. If you just paid, it may take a moment to appear.</p>}
        {load.kind === 'unreachable' && <p role="status">The shop is not reachable right now. Retrying…</p>}
        {load.kind === 'ok' && view && (
          <>
            <p className={`order-status ${view.tone}`} role="status">{view.label}</p>
            <p>{view.text}</p>
            <dl className="order-details">
              <div><dt>Item</dt><dd>{load.order.product}</dd></div>
              <div><dt>Amount</dt><dd>{load.order.amount} USDC</dd></div>
              <div><dt>Invoice</dt><dd className="mono" title={load.order.invoiceId}>{load.order.invoiceId}</dd></div>
            </dl>
          </>
        )}
      </section>
    </main>
  )
}
