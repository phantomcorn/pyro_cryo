// Demo merchant backend. Plays the role of a real shop's server:
//   user browser -> THIS server -> pyro_cryo (API key)      (POST /api/checkout)
//   pyro_cryo    -> THIS server (signed webhook)            (POST /webhook)
// Everything it sees is pushed to the Monitor panel over SSE.
import { createServer } from 'node:http'
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'

const PORT = Number(process.env.MERCHANT_PORT ?? 4000)

const config = {
  pyroUrl: process.env.PYRO_URL ?? 'http://localhost:8080',
  // URL pyro_cryo will POST webhooks to (stored as the merchant's `uri` at registration)
  webhookUrl: process.env.WEBHOOK_URL ?? `http://localhost:${PORT}/webhook`,
  returnUrl: process.env.RETURN_URL ?? 'http://localhost:5173/order/{invoiceId}',
  username: process.env.MERCHANT_USERNAME ?? 'demo-shop',
  password: process.env.MERCHANT_PASSWORD ?? 'demo-password',
  merchantAddress: process.env.MERCHANT_ADDRESS ?? '0x207F6986e453D5AEcaDa283E252fb78946E38A37',
  tokenAddress: process.env.TOKEN_ADDRESS ?? '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238', // Sepolia testnet USDC
  tokenDecimals: Number(process.env.TOKEN_DECIMALS ?? 6), // USDC has 6 decimals
  apiKey: process.env.PYRO_API_KEY ?? '', // raw key (no username prefix)
  webhookSecret: process.env.WEBHOOK_SECRET ?? '', // base64 HS256 key, shared with pyro_cryo
  pgContainer: process.env.PG_CONTAINER ?? '', // empty = auto-detect the running postgres:17 container
}

/** @type {{id:string,ts:number,kind:string,title:string,[k:string]:unknown}[]} */
const events = []
/** @type {Map<string, {invoiceId:string,product:string,amount:string,status:string,createdAt:number,updatedAt:number}>} */
const orders = new Map()
const seenWebhookSignatures = new Set()
const clients = new Set()

function emit(ev) {
  const full = { id: randomUUID(), ts: Date.now(), ...ev }
  events.push(full)
  if (events.length > 500) events.shift()
  for (const res of clients) res.write(`data: ${JSON.stringify({ type: 'event', event: full })}\n\n`)
  return full
}
function pushState() {
  for (const res of clients) res.write(`data: ${JSON.stringify({ type: 'state', ...snapshot() })}\n\n`)
}
const publicConfig = () => ({
  ...config,
  password: undefined,
  apiKey: config.apiKey ? `${config.apiKey.slice(0, 4)}…(${config.apiKey.length})` : '',
  webhookSecret: config.webhookSecret ? 'set' : '',
  ready: Boolean(config.apiKey && config.merchantAddress && config.tokenAddress),
  canVerifyWebhooks: Boolean(config.webhookSecret),
})
const snapshot = () => ({ orders: [...orders.values()].sort((a, b) => b.createdAt - a.createdAt), config: publicConfig() })

const redact = (headers) => {
  const h = { ...headers }
  if (h['X-API-Key']) h['X-API-Key'] = `${config.username}:${String(config.apiKey).slice(0, 4)}…`
  return h
}

// ---- helpers --------------------------------------------------------------
async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  return Buffer.concat(chunks).toString('utf8')
}
const json = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}
const tryParse = (s) => { try { return JSON.parse(s) } catch { return s } }

/** HS256 JWT check, matching jjwt's HMacUtil on the pyro_cryo side. */
function verifyJwt(token, base64Key) {
  const parts = String(token).split('.')
  if (parts.length !== 3) return { ok: false, reason: 'not a JWT' }
  const [h, p, s] = parts
  let claims
  try { claims = JSON.parse(Buffer.from(p, 'base64url').toString()) } catch { return { ok: false, reason: 'bad payload' } }
  if (!base64Key) return { ok: null, claims, reason: 'no webhook secret configured' }
  const expected = createHmac('sha256', Buffer.from(base64Key, 'base64')).update(`${h}.${p}`).digest()
  const got = Buffer.from(s, 'base64url')
  const ok = got.length === expected.length && timingSafeEqual(got, expected)
  return { ok, claims, reason: ok ? 'HMAC valid' : 'HMAC mismatch' }
}

const toUnits = (decimal, decimals) => {
  const [i, f = ''] = String(decimal).split('.')
  return BigInt(i + f.padEnd(decimals, '0').slice(0, decimals)).toString()
}

/** Call pyro_cryo and log both directions. */
async function callPyro(method, path, { headers = {}, body, label, parent } = {}) {
  const url = config.pyroUrl + path
  const reqHeaders = { 'Content-Type': 'application/json', ...headers }
  const started = Date.now()
  emit({ kind: 'out', title: label ?? `${method} ${path}`, method, url, request: { headers: redact(reqHeaders), body }, parent })
  try {
    const r = await fetch(url, { method, headers: reqHeaders, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' })
    const text = await r.text()
    const parsed = tryParse(text)
    emit({ kind: 'in-resp', title: `${r.status} ← ${method} ${path}`, status: r.status, ms: Date.now() - started, response: { body: parsed }, parent })
    return { status: r.status, body: parsed, headers: r.headers }
  } catch (e) {
    emit({ kind: 'error', title: `pyro_cryo unreachable: ${method} ${path}`, error: String(e.cause?.code ?? e.message), parent })
    return { status: 0, body: { error: 'pyro_cryo unreachable' }, headers: new Headers() }
  }
}

// ---- routes ----------------------------------------------------------------
async function checkout(req, res) {
  const input = tryParse(await readBody(req))
  const inbound = emit({
    kind: 'in', title: 'POST /api/checkout  ← user browser', method: 'POST', url: '/api/checkout',
    request: { headers: { 'user-agent': req.headers['user-agent'], origin: req.headers.origin }, body: input },
  })
  if (!config.apiKey || !config.merchantAddress || !config.tokenAddress) {
    emit({ kind: 'error', title: 'Merchant not configured (API key / addresses missing). Use Setup.', parent: inbound.id })
    return json(res, 503, { error: 'merchant_not_configured' })
  }
  const price = String(input?.price ?? '1')
  const payload = {
    amount: toUnits(price, config.tokenDecimals), // BigInteger on the Java side; JSON number-or-string
    merchantAddress: config.merchantAddress,
    tokenAddress: config.tokenAddress,
  }
  // BigInteger deserialises from a JSON string in Jackson, which keeps precision for 18-decimals amounts.
  const r = await callPyro('POST', '/api/checkout', {
    headers: { 'X-API-Key': `${config.username}:${config.apiKey}` },
    body: payload, label: 'POST /api/checkout  → pyro_cryo', parent: inbound.id,
  })
  if (r.status !== 200 || !r.body?.checkoutUrl) return json(res, 502, { error: 'pyro_cryo_rejected', status: r.status, detail: r.body })

  const invoice = r.body.newInvoice ?? {}
  const invoiceId = invoice.hashId ?? ''
  orders.set(invoiceId, {
    invoiceId, product: String(input?.product ?? 'item'), amount: `${price}`,
    status: 'CREATED', createdAt: Date.now(), updatedAt: Date.now(),
  })
  pushState()
  // The browser is sent to exactly the checkoutUrl pyro_cryo returned.
  const redirectUrl = r.body.checkoutUrl
  emit({ kind: 'out-resp', title: '200 → user browser (redirect to pyro_cryo checkout)', response: { body: { redirectUrl, invoiceId } }, parent: inbound.id })
  json(res, 200, { redirectUrl, invoiceId })
}

async function webhook(req, res) {
  const raw = await readBody(req)
  const body = tryParse(raw)
  const sigCheck = body?.signature ? verifyJwt(body.signature, config.webhookSecret) : { ok: false, reason: 'no signature field' }
  const claimsMatch = sigCheck.claims && sigCheck.claims.invoiceId === body.invoiceId && sigCheck.claims.status === body.status && sigCheck.claims.return_url === body.return_url
  const verified = sigCheck.ok === true && claimsMatch ? 'valid' : sigCheck.ok === null ? 'unverified' : 'invalid'
  const duplicate = body?.signature && seenWebhookSignatures.has(body.signature)
  if (body?.signature) seenWebhookSignatures.add(body.signature)

  emit({
    kind: 'webhook', title: `Webhook ${body?.status ?? '?'}  ← pyro_cryo`, method: 'POST', url: '/webhook',
    request: { headers: { 'content-type': req.headers['content-type'], 'user-agent': req.headers['user-agent'] }, body },
    verified, verifyNote: sigCheck.ok !== false && !claimsMatch && sigCheck.claims ? 'JWT claims differ from body' : sigCheck.reason, duplicate: Boolean(duplicate),
    decoded: sigCheck.claims,
  })
  // A real merchant must reject bad signatures. With no secret configured we accept but flag it.
  if (verified === 'invalid') return json(res, 401, { error: 'bad_signature' })
  const o = orders.get(body.invoiceId)
  if (o && !duplicate) { o.status = body.status; o.updatedAt = Date.now(); pushState() }
  else if (!o) emit({ kind: 'note', title: `Webhook for unknown invoice ${String(body.invoiceId).slice(0, 12)}… (not created by this demo session)` })
  json(res, 200, { received: true })
}

/** Is the web3j watcher alive? pyro_cryo: GET /api/watcher/health -> {offline:boolean, blockNumber:number} */
function order(_req, res, invoiceId) {
  const o = orders.get(invoiceId)
  if (!o) return json(res, 404, { error: 'unknown_order' })
  json(res, 200, { invoiceId: o.invoiceId, product: o.product, amount: o.amount, status: o.status, updatedAt: o.updatedAt })
}

async function watcher(_req, res) {
  try {
    const r = await fetch(`${config.pyroUrl}/api/watcher/health`, { signal: AbortSignal.timeout(2500) })
    if (!r.ok) return json(res, 200, { state: 'unknown', detail: `/api/watcher/health returned ${r.status}` })
    const b = await r.json()
    if (typeof b.online !== 'boolean') return json(res, 200, { state: 'unknown', detail: 'unexpected /api/watcher/health response' })
    return json(res, 200, { state: b.online ? 'online' : 'offline', detail: b.online ? 'watcher subscribed to newHeads' : 'watcher reports offline', lastBlock: Number(b.blockNumber) || null })
  } catch {
    return json(res, 200, { state: 'offline', detail: 'pyro_cryo unreachable' })
  }
}

/** One-click setup: register merchant, log in, mint API key, (best effort) read webhook secret from Postgres. */
async function setup(req, res) {
  const input = tryParse(await readBody(req)) || {}
  for (const k of ['merchantAddress', 'tokenAddress', 'username', 'password', 'pyroUrl', 'webhookUrl', 'returnUrl']) if (input[k]) config[k] = String(input[k])
  if (input.tokenDecimals) config.tokenDecimals = Number(input.tokenDecimals)
  if (input.webhookSecret) config.webhookSecret = String(input.webhookSecret)
  if (input.apiKey) config.apiKey = String(input.apiKey)
  // Always re-register and mint a fresh key unless credentials were pasted: a stored key goes stale
  // when pyro_cryo's database is recreated, and the UI would otherwise keep saying "ready".
  const wantRegister = input.register !== false && !input.apiKey
  if (wantRegister) {
    if (!input.webhookSecret) config.webhookSecret = '' // the merchant row (and its secret) may be new
    if (!process.env.PG_CONTAINER) config.pgContainer = '' // compose project/container may have been renamed
    if (!config.merchantAddress) return json(res, 400, { error: 'merchantAddress required' })
    const reg = await callPyro('POST', '/api/merchant/register', {
      body: { username: config.username, password: config.password, name: 'Demo Shop', merchantAddress: config.merchantAddress, uri: config.webhookUrl, returnUrl: config.returnUrl },
      label: 'POST /api/merchant/register (setup)',
    })
    if (reg.status === 0) return json(res, 502, { error: 'pyro_cryo unreachable' })
    const login = await callPyro('POST', '/api/merchant/login', { body: { username: config.username, password: config.password }, label: 'POST /api/merchant/login (setup)' })
    if (login.status !== 200) return json(res, 502, { error: 'login failed', detail: login.body })
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('access_token='))
    const key = await callPyro('POST', '/api/key/create', { headers: { Cookie: cookie ?? '' }, body: { label: `demo-${Date.now()}` }, label: 'POST /api/key/create (setup)' })
    if (key.status !== 200 || typeof key.body !== 'string') return json(res, 502, { error: 'key creation failed', detail: key.body })
    config.apiKey = key.body
  }
  if (!config.webhookSecret) {
    // Compose names the container after the project folder, so find the running postgres instead of hardcoding it.
    if (!config.pgContainer) {
      config.pgContainer = await new Promise((resolve) =>
        execFile('docker', ['ps', '--filter', 'ancestor=postgres:17', '--format', '{{.Names}}'], { timeout: 5000 }, (_e, out) => resolve(out?.split('\n')[0]?.trim() ?? '')))
    }
    await new Promise((resolve) => {
      execFile('docker', ['exec', config.pgContainer, 'psql', '-U', 'crypto', '-d', 'pyro_cryo', '-At', '-c', `select secret_key from merchant where username='${config.username.replace(/'/g, '')}'`],
        { timeout: 8000 }, (err, out) => {
          const v = out?.trim()
          if (!err && v) { config.webhookSecret = v; emit({ kind: 'note', title: 'Webhook secret read from Postgres (docker exec)' }) }
          else emit({ kind: 'note', title: 'Could not read webhook secret from Postgres; paste it in Setup to verify webhook signatures' })
          resolve()
        })
    })
  }
  pushState()
  json(res, 200, publicConfig())
}

function sse(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
  res.write(`data: ${JSON.stringify({ type: 'init', events, ...snapshot() })}\n\n`)
  clients.add(res)
  const ping = setInterval(() => res.write(': ping\n\n'), 20000)
  req.on('close', () => { clearInterval(ping); clients.delete(res) })
}

const routes = {
  'POST /api/checkout': checkout,
  'POST /webhook': webhook,
  'GET /api/watcher': watcher,
  'POST /api/setup': setup,
  'GET /api/events': sse,
  'GET /api/state': (_q, r) => json(r, 200, snapshot()),
  'POST /api/reset': (_q, r) => { events.length = 0; orders.clear(); seenWebhookSignatures.clear(); pushState(); for (const c of clients) c.write(`data: ${JSON.stringify({ type: 'init', events, ...snapshot() })}\n\n`); json(r, 200, { ok: true }) },
}

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  const orderMatch = req.method === 'GET' && /^\/api\/orders\/([^/]+)$/.exec(path)
  const handler = orderMatch ? (q, r) => order(q, r, decodeURIComponent(orderMatch[1])) : routes[`${req.method} ${path}`]
  if (!handler) return json(res, 404, { error: 'not_found' })
  try { await handler(req, res) } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { error: String(e.message) }) }
}).listen(PORT, () => console.log(`merchant server on http://localhost:${PORT}  (pyro_cryo: ${config.pyroUrl})`))
