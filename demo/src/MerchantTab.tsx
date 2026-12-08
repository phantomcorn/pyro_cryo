import { useMemo, useState } from 'react'
import { traceCaption, traceFor, type ArrowKey, type Flash } from './arrows'
import { LiveFlow } from './LiveFlow'
import { checkoutPageUrl } from './pyroClient'
import type { LogEvent, MerchantConfig, Order } from './types'

const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour12: false }) + '.' + String(ts % 1000).padStart(3, '0')
const pathOf = (url?: string) => {
  try { return new URL(url ?? '').pathname } catch { return url ?? '' }
}

interface RowInfo { method?: string; path: string; code?: string; chip?: { text: string; tone: 'ok' | 'bad' | 'hook' | 'warn' }; caption: string; ms?: number }

/** What a log row shows: the mock's method badge, route, status, latency and direction. */
function rowInfo(ev: LogEvent): RowInfo {
  const body = ev.request?.body as { status?: string } | undefined
  switch (ev.kind) {
    case 'in': return { method: ev.method, path: ev.url ?? '', caption: 'User ➔ Merchant' }
    case 'out': return { method: ev.method, path: pathOf(ev.url), caption: `Merchant ➔ PyroCryo${ev.title.includes('(setup)') ? ' · setup' : ''}` }
    case 'in-resp': {
      const m = /← (\w+) (\S+)/.exec(ev.title)
      return { method: m?.[1], path: m?.[2] ?? '', code: String(ev.status), chip: { text: (ev.status ?? 0) < 400 ? 'OK' : 'FAILED', tone: (ev.status ?? 0) < 400 ? 'ok' : 'bad' }, caption: 'PyroCryo ➔ Merchant', ms: ev.ms }
    }
    case 'out-resp': return { path: 'redirect to checkout', code: '200', chip: { text: 'OK', tone: 'ok' }, caption: 'Merchant ➔ User' }
    case 'webhook': {
      const chip = ev.verified === 'valid' ? { text: 'DELIVERED', tone: 'hook' as const } : ev.verified === 'invalid' ? { text: 'REJECTED', tone: 'bad' as const } : { text: 'UNVERIFIED', tone: 'warn' as const }
      return { method: ev.method, path: ev.url ?? '/webhook', code: body?.status, chip, caption: `PyroCryo ➔ Merchant (webhook${ev.duplicate ? ', repeat' : ''})` }
    }
    case 'error': return { method: 'ERROR', path: ev.title, caption: '' }
    default: return { method: 'NOTE', path: ev.title, caption: '' }
  }
}

function LogRow({ ev, nested, pinned, onHover, onPin }: { ev: LogEvent; nested: boolean; pinned: boolean; onHover: (ev: LogEvent | null) => void; onPin: (ev: LogEvent) => void }) {
  const [open, setOpen] = useState(false)
  const info = rowInfo(ev)
  const detail = { request: ev.request, response: ev.response, decoded: ev.decoded, error: ev.error }
  const hasDetail = Object.values(detail).some((v) => v !== undefined)
  return (
    <li className={`log-row k-${ev.kind}${nested ? ' nested' : ''}${pinned ? ' pinned' : ''}`} onMouseEnter={() => onHover(ev)} onMouseLeave={() => onHover(null)}>
      <button className="log-pin" aria-pressed={pinned} onClick={() => onPin(ev)} onFocus={() => onHover(ev)} onBlur={() => onHover(null)}>
        <span className="log-top">
          {info.method && <span className={`method m-${info.method.toLowerCase()}`}>{info.method}</span>}
          <span className="log-path">{info.path}</span>
          {info.code && <span className="log-code">{info.code}</span>}
          {info.chip && <span className={`chip c-${info.chip.tone}`}>{info.chip.text}</span>}
        </span>
        <span className="log-sub">
          <span>{info.caption}</span>
          <span>{info.ms !== undefined && `${info.ms}ms · `}{time(ev.ts)}</span>
        </span>
      </button>
      {hasDetail && <button className="log-more" aria-expanded={open} aria-label={`${open ? 'Hide details' : 'Details'} for ${[info.method, info.path].filter(Boolean).join(' ')}, ${time(ev.ts)}`} onClick={() => setOpen(!open)}>{open ? 'Hide details' : 'Details'}</button>}
      {open && <pre className="ev-body">{JSON.stringify(ev.verifyNote ? { ...detail, verification: ev.verifyNote } : detail, null, 2)}</pre>}
    </li>
  )
}

function Setup({ config }: { config: MerchantConfig | null }) {
  const [form, setForm] = useState({ merchantAddress: '0x207F6986e453D5AEcaDa283E252fb78946E38A37', tokenAddress: '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238', tokenDecimals: '6', returnUrl: 'http://localhost:5173/order/{invoiceId}', webhookSecret: '', apiKey: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''))
    try {
      const r = await fetch('/merchant/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json()
      setMsg(r.ok ? 'Saved.' : `Failed: ${j.error ?? r.status}`)
    } catch {
      setMsg('Merchant server unreachable.')
    }
    setBusy(false)
  }

  return (
    <details className="card" open={!config?.ready}>
      <summary>
        Setup <span className={`pill ${config?.ready ? 'v-valid' : 'v-invalid'}`}>{config?.ready ? 'ready' : 'not configured'}</span>
      </summary>
      <form onSubmit={submit} className="setup">
        <p className="muted">
          Registers a new <code>{config?.username}</code>-&lt;random&gt; merchant on {config?.pyroUrl}, logs in, mints an API key, and takes the webhook secret from the registration response.
          Webhooks go to <code>{config?.webhookUrl}</code>.
        </p>
        <label htmlFor="setup-merchantAddress">Merchant wallet address<input id="setup-merchantAddress" value={form.merchantAddress} onChange={set('merchantAddress')} placeholder={config?.merchantAddress || '0x…'} /></label>
        <label htmlFor="setup-tokenAddress">Token address (ERC-20)<input id="setup-tokenAddress" value={form.tokenAddress} onChange={set('tokenAddress')} placeholder={config?.tokenAddress || '0x…'} /></label>
        <label htmlFor="setup-tokenDecimals">Token decimals<input id="setup-tokenDecimals" value={form.tokenDecimals} onChange={set('tokenDecimals')} inputMode="numeric" /></label>
        <label htmlFor="setup-returnUrl">Return URL ({'{invoiceId}'} is filled in)<input id="setup-returnUrl" value={form.returnUrl} onChange={set('returnUrl')} placeholder={config?.returnUrl || 'https://…/order/{invoiceId}'} /></label>
        <details>
          <summary>Already registered? Paste credentials</summary>
          <label htmlFor="setup-apiKey">API key<input id="setup-apiKey" value={form.apiKey} onChange={set('apiKey')} placeholder={config?.apiKey || 'skips registration'} /></label>
          <label htmlFor="setup-webhookSecret">Webhook secret (base64)<input id="setup-webhookSecret" value={form.webhookSecret} onChange={set('webhookSecret')} placeholder={config?.webhookSecret || 'needed to verify webhooks'} /></label>
        </details>
        <button className="primary" disabled={busy}>{busy ? 'Working…' : 'Register & configure'}</button>
        {msg && <p className="muted" role="status">{msg}</p>}
      </form>
    </details>
  )
}

const STATUS: Record<string, string> = { CREATED: 'Awaiting payment', PENDING: 'Payment received · confirming', PAID: 'Paid', REVERTED: 'Payment reversed' }

function Orders({ orders, pyroUrl, onCheckout }: { orders: Order[]; pyroUrl?: string; onCheckout: (url: string) => void }) {
  return (
    <div className="card">
      <h2>Orders</h2>
      {orders.length === 0 ? (
        <p className="muted">No orders yet.</p>
      ) : (
        <table>
          <caption className="visually-hidden">Orders received by the merchant</caption>
          <thead><tr><th scope="col">Invoice</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col"><span className="visually-hidden">Action</span></th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.invoiceId}>
                <td title={o.invoiceId}><code>{o.invoiceId.slice(0, 10)}…</code></td>
                <td>{o.amount}</td>
                <td><span className={`pill s-${o.status}`}>{STATUS[o.status] ?? o.status}</span></td>
                <td>{pyroUrl && (o.status === 'CREATED' || o.status === 'PENDING') && <button type="button" className="order-checkout" onClick={() => onCheckout(checkoutPageUrl(pyroUrl, o.invoiceId))} aria-label={`Checkout invoice ${o.invoiceId.slice(0, 10)} in the shop window`}>Checkout</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

export function MerchantTab({ events, orders, config, connected, flashes, onCheckout }: { onCheckout: (url: string) => void; events: LogEvent[]; orders: Order[]; config: MerchantConfig | null; connected: boolean; flashes: Partial<Record<ArrowKey, Flash>> }) {
  const [filter, setFilter] = useState<'all' | 'webhook'>('all')
  const [hovered, setHovered] = useState<LogEvent | null>(null)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const ids = useMemo(() => new Set(events.map((e) => e.id)), [events])
  // Newest request first, but each request stays on top of its own sub-requests (in the order they happened).
  const shown = useMemo(() => {
    const rootOf = new Map<string, string>()
    const groups = new Map<string, LogEvent[]>()
    for (const e of events) {
      const root = e.parent && rootOf.has(e.parent) ? rootOf.get(e.parent)! : e.id
      rootOf.set(e.id, root)
      if (!groups.has(root)) groups.set(root, [])
      groups.get(root)!.push(e)
    }
    return [...groups.values()].reverse().flat().filter((e) => filter === 'all' || e.kind === 'webhook')
  }, [events, filter])

  // Hover wins while the pointer is on a row; otherwise the pinned log keeps its trace lit.
  const pinned = events.find((e) => e.id === pinnedId) ?? null
  const active = hovered ?? pinned
  const trace = active ? traceFor(active, events) : []
  const pin = (ev: LogEvent) => setPinnedId((id) => (id === ev.id ? null : ev.id))

  return (
    <div className="merchant">
      <aside>
        <Setup config={config} />
        <Orders orders={orders} pyroUrl={config?.pyroUrl} onCheckout={onCheckout} />
        {config && !config.canVerifyWebhooks && <p className="hint">No webhook secret set: incoming webhooks are shown as “unverified”.</p>}
      </aside>
      <section className="activity">
        <div className="diagram mcard">
          <h2>Activity <small className="muted">{connected ? 'live' : 'reconnecting…'}</small></h2>
          <LiveFlow flashes={flashes} trace={trace} />
          <div className="trace-strip">
            <span className={`trace-tag${trace.length ? ' on' : ''}`}>{trace.length ? 'TRACING' : 'IDLE'}</span>
            <span className="trace-label">{trace.length ? traceCaption(trace) : 'Hover or click a log to trace where it travelled.'}</span>
            <span className="trace-pin">Pinned: <b>{pinned ? rowInfo(pinned).path.slice(0, 22) : 'none'}</b></span>
          </div>
        </div>
        <div className="log mcard">
          <div className="log-head">
            <h2>Logs</h2>
            <div className="seg" role="group" aria-label="Filter logs">
              <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
              <button aria-pressed={filter === 'webhook'} onClick={() => setFilter('webhook')}>Payment updates</button>
            </div>
            <button onClick={() => { setPinnedId(null); fetch('/merchant/api/reset', { method: 'POST' }) }}>Clear</button>
          </div>
          <p className="log-hint">Hover or click a log to trace where it travelled.</p>
          {shown.length === 0 ? (
            <p className="muted empty">Waiting for requests…</p>
          ) : (
            <ul className="log-list">{shown.map((e) => <LogRow key={e.id} ev={e} nested={Boolean(e.parent && ids.has(e.parent))} pinned={e.id === pinnedId} onHover={setHovered} onPin={pin} />)}</ul>
          )}
        </div>
      </section>
    </div>
  )
}
