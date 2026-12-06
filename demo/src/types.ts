export type Json = unknown

export interface LogEvent {
  id: string
  ts: number
  kind: 'in' | 'out' | 'in-resp' | 'out-resp' | 'webhook' | 'error' | 'note'
  title: string
  method?: string
  url?: string
  status?: number
  ms?: number
  request?: { headers?: Record<string, Json>; body?: Json }
  response?: { body?: Json }
  parent?: string
  verified?: 'valid' | 'invalid' | 'unverified'
  verifyNote?: string
  duplicate?: boolean
  decoded?: Json
  error?: string
}

export interface Order {
  invoiceId: string
  product: string
  amount: string
  status: string
  createdAt: number
  updatedAt: number
}

export interface MerchantConfig {
  pyroUrl: string
  webhookUrl: string
  returnUrl: string
  username: string
  merchantAddress: string
  tokenAddress: string
  tokenDecimals: number
  apiKey: string
  webhookSecret: string
  ready: boolean
  canVerifyWebhooks: boolean
}

export type WatcherState = 'online' | 'offline' | 'unknown'
export interface WatcherInfo {
  state: WatcherState
  detail: string
  lastBlock?: number | null
}
