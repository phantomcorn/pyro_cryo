const ORDER_PATH = /^\/order\/([^/]+)\/?$/

function orderUrl(invoiceId: string): string {
  return `${window.location.origin}/order/${encodeURIComponent(invoiceId)}`
}

export function orderIdFromPath(pathname: string): string | null {
  const m = ORDER_PATH.exec(pathname)
  if (!m) return null
  try { return decodeURIComponent(m[1]) } catch { return null }
}

function ownOrderUrl(url: string): string | null {
  try {
    const u = new URL(url)
    const ok = (u.protocol === 'http:' || u.protocol === 'https:') && u.origin === window.location.origin && orderIdFromPath(u.pathname) !== null
    return ok ? u.href : null
  } catch {
    return null
  }
}

export function shopOrderUrl(returnUrl: string | null, invoiceId: string | null): string | null {
  const fromReturn = returnUrl ? ownOrderUrl(returnUrl) : null
  if (fromReturn) return fromReturn
  if (invoiceId && /^[A-Za-z0-9_-]{1,128}$/.test(invoiceId)) return orderUrl(invoiceId)
  return null
}
