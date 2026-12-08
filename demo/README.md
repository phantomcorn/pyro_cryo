# pyro_cryo demo

Two views of one checkout flow against a running [pyro_cryo](..) server (the repository root).

- **Shop (user tab)**: the buyer. Click *Checkout* → browser → merchant server → pyro_cryo → redirect to pyro_cryo's hosted checkout page. Once the pay transaction is submitted, the hosted page sends the buyer back to the merchant's return URL: embedded, it posts `{type: "pyrocryo:payment-submitted", invoiceId, returnUrl}` to the parent window, which checks the message origin and opens the shop's order page; standalone, it redirects the whole page there.
- **Order page (`/order/{invoiceId}`)**: the merchant's confirmation page. It polls the merchant server's own order state (`GET /merchant/api/orders/{invoiceId}`) and shows "payment pending" until a signed webhook marks the order PAID. Arriving there is never treated as proof of payment, and the page never asks pyro_cryo for status.
- **Merchant (server tab)**: live log of every request the merchant server receives and makes, plus every webhook pyro_cryo sends back (with HMAC/JWT signature verification) and the resulting order status.
- **Eye (top right)**: green = web3j watcher online, red = offline, amber = unknown.

```
browser ──/merchant/api/checkout──▶ merchant server (:4000) ──X-API-Key──▶ pyro_cryo (:8080)
                                         ▲                                      │
                                         └──────── POST /webhook (signed) ◀─────┘
```

## Run

Start pyro_cryo from the repository root (Postgres via `docker compose up`, Spring app with the `local` profile), then:

```bash
cd demo
npm install
npm run dev        # merchant server on :4000 + Vite UI on :5173
```

Open the **Merchant** tab → **Setup**, enter a merchant wallet address and the ERC-20 token address, press *Register & configure*. It registers the merchant (webhook URI `http://localhost:4000/webhook`, `returnUrl` `http://localhost:5173/order/{invoiceId}`), logs in, mints an API key, and takes the webhook secret from the registration response (pyro_cryo returns it once). If the merchant already exists no secret is returned, so paste it into Setup or set `WEBHOOK_SECRET`. Config can also come from env: `PYRO_URL`, `MERCHANT_ADDRESS`, `TOKEN_ADDRESS`, `TOKEN_DECIMALS`, `PYRO_API_KEY`, `WEBHOOK_SECRET`, `WEBHOOK_URL`, `RETURN_URL`.

The UI must stay on `http://localhost:5173`: pyro_cryo only allows that origin to frame its checkout page (`frame-ancestors`), and the return URL points there.

## Things the demo depends on in pyro_cryo

1. **Watcher health endpoint.** The eye polls `GET /api/watcher/health` → `{"online": true, "blockNumber": 123}`.
2. **Webhooks may not fire.** Invoices now store `merchant_username`, but the `EventMessage`s built in `InvoiceService` (detect / finality / revert) still omit `username`, which `EventDispatcher` uses to find the merchant.
