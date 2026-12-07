import { useEffect, useRef, useState } from 'react'
import './UserTab.css'
import { shopOrderUrl } from './orderRoute'
import { readPaymentSubmitted } from './pyroClient'
import type { MerchantConfig } from './types'

type Phase = 'idle' | 'merchant' | 'redirect' | 'page' | 'order' | 'error'

const ORIGIN = window.location.origin
const HOST = window.location.host
const PRODUCT = { name: 'Pyro Hoodie', blurb: 'Heat-resistant, cryo-soft.', price: '1.00' }

const originOf = (url: string) => {
  try { return new URL(url).origin } catch { return '' }
}

export function UserTab({ config, open }: { config: MerchantConfig | null; open: { url: string; n: number } | null }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [redirectTo, setRedirectTo] = useState('')
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const [seenOpen, setSeenOpen] = useState(0)

  if (open && open.n !== seenOpen) {
    setSeenOpen(open.n)
    setRedirectTo(open.url)
    setError('')
    setPhase('page')
  }

  const checkoutOrigin = phase === 'page' ? originOf(redirectTo) : ''

  useEffect(() => {
    if (!checkoutOrigin) return
    const onMessage = (event: MessageEvent) => {
      const msg = readPaymentSubmitted(event, checkoutOrigin)
      if (!msg) return
      const target = shopOrderUrl(msg.returnUrl, msg.invoiceId)
      if (!target) return
      setRedirectTo(target)
      setPhase('order')
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [checkoutOrigin])

  const busy = phase === 'merchant' || phase === 'redirect'

  const reset = () => { abort.current?.abort(); setPhase('idle'); setError('') }
  const stop = () => { abort.current?.abort(); setPhase('idle') }

  const checkout = async () => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setPhase('merchant')
    setError('')
    try {
      const r = await fetch('/merchant/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: PRODUCT.name, price: PRODUCT.price }),
        signal: ctl.signal,
      })
      const j = await r.json()
      if (!r.ok) {
        if (j.error === 'merchant_not_configured') throw new Error('The merchant server is not configured yet (Monitor tab → Setup).')
        if (j.status === 0) throw new Error('The merchant server could not reach pyro_cryo. Is the Spring server running on port 8080?')
        if (j.status === 401) throw new Error('pyro_cryo rejected the merchant’s API key (401). It may have been reset: Monitor tab → Setup → Register & configure.')
        throw new Error(`${j.error ?? 'Request failed'}${j.status ? ` (pyro_cryo said ${j.status})` : ''}`)
      }
      setPhase('redirect')
      setRedirectTo(j.redirectUrl)
      setTimeout(() => { if (!ctl.signal.aborted) setPhase('page') }, 700)
    } catch (e) {
      if (ctl.signal.aborted) return
      setPhase('error')
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const framed = phase === 'page' || phase === 'order'
  const address = phase === 'redirect' || framed ? redirectTo : `${ORIGIN}/`
  const status: Record<Phase, string> = {
    idle: 'Done',
    merchant: `Waiting for ${HOST}…`,
    redirect: `Opening page ${redirectTo}…`,
    page: 'Done',
    order: 'Done',
    error: 'Done',
  }
  const title = phase === 'error' ? 'The page cannot be displayed' : phase === 'page' ? 'PyroCryo' : phase === 'order' ? 'Demo Shop · Your order' : 'Demo Shop'
  const step = phase === 'merchant' ? 1 : phase === 'redirect' || phase === 'page' ? 2 : phase === 'order' ? 3 : 0
  const cls = (n: number) => (step === n ? 'active' : step > n ? 'done' : '')
  const cur = (n: number) => (step === n ? 'step' : undefined)

  return (
    <>
      <div className="xp" role="region" aria-label="Browser window">
        <div className="xp-title">
          <span className="xp-title-text">{title} - Browser</span>
          <span className="xp-caption" aria-hidden="true"><i>_</i><i>▢</i><i className="x">✕</i></span>
        </div>
        <div className="xp-menu" aria-hidden="true">
          {['File', 'Edit', 'View', 'Favorites', 'Tools', 'Help'].map((m) => <span key={m}>{m}</span>)}
        </div>
        <div className="xp-toolbar">
          <button disabled title="Back">◀ Back</button>
          <button disabled title="Forward">▶</button>
          <button onClick={stop} disabled={!busy} title="Stop loading">✖ Stop</button>
          <button onClick={reset} title="Refresh">⟳ Refresh</button>
          <button onClick={reset} title="Home">⌂ Home</button>
          <span className={`xp-throbber${busy ? ' spin' : ''}`} aria-hidden="true">e</span>
        </div>
        <div className="xp-address">
          <label htmlFor="xp-url">Address</label>
          <input id="xp-url" value={address} readOnly />
          <span className="xp-go" aria-hidden="true">➜ Go</span>
        </div>

        <div className="xp-page">
          {phase === 'error' ? (
            <div className="xp-error" role="alert">
              <h1>The page cannot be displayed</h1>
              <p>The page you are looking for is currently unavailable. The website might be experiencing technical difficulties.</p>
              <hr />
              <ul>
                <li>Click the <b>Refresh</b> button, or try again later.</li>
              </ul>
            </div>
          ) : framed ? (
            <iframe key={redirectTo} className="xp-frame" src={redirectTo} title={phase === 'order' ? 'Demo Shop order page' : 'PyroCryo hosted page'} allow="clipboard-write" />
          ) : (
            <section className="item">
              <h1>{PRODUCT.name}</h1>
              <p>{PRODUCT.blurb}</p>
              <p className="price">{PRODUCT.price} USDC</p>
              <button className="xp-btn xp-checkout" onClick={() => { if (!busy) checkout() }} aria-disabled={busy}>Checkout</button>
            </section>
          )}
        </div>

        <div className="xp-status" role="status">
          <span className="xp-status-text">{status[phase]}</span>
          <span className="xp-progress" aria-hidden="true">{busy && <i />}</span>
          <span className="xp-zone">🌐 Internet</span>
        </div>
      </div>

      <aside className="dev-note" aria-label="What is happening">
        <ol className="flow">
          <li aria-current={cur(1)} className={cls(1)}>Customer clicks Checkout; the shop asks pyro_cryo for a payment link</li>
          <li aria-current={cur(2)} className={cls(2)}>Customer pays on pyro_cryo’s hosted page</li>
          <li aria-current={cur(3)} className={cls(3)}>Once the pay transaction is submitted, pyro_cryo hands the customer back to the shop’s order page</li>
          <li>The order page shows “payment pending” until the shop’s own backend gets the signed PAID webhook</li>
        </ol>
        {config && !config.ready && <p className="hint">The shop isn’t configured yet — Monitor tab → Setup.</p>}
        {phase === 'error' && <p className="error">{error}</p>}
      </aside>
    </>
  )
}
