const base = (pyroUrl: string) => pyroUrl.replace(/\/$/, '')

export function checkoutPageUrl(pyroUrl: string, hashId: string): string {
  return `${base(pyroUrl)}/checkout/${encodeURIComponent(hashId)}`
}

const PAYMENT_SUBMITTED = 'pyrocryo:payment-submitted'

interface PaymentSubmitted {
  invoiceId: string | null
  returnUrl: string | null
}

export function readPaymentSubmitted(event: MessageEvent, checkoutOrigin: string): PaymentSubmitted | null {
  if (!checkoutOrigin || event.origin !== checkoutOrigin) return null
  const data: unknown = event.data
  if (typeof data !== 'object' || data === null) return null
  const { type, invoiceId, returnUrl } = data as Record<string, unknown>
  if (type !== PAYMENT_SUBMITTED) return null
  return {
    invoiceId: typeof invoiceId === 'string' ? invoiceId : null,
    returnUrl: typeof returnUrl === 'string' ? returnUrl : null,
  }
}
