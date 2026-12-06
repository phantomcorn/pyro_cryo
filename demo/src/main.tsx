import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { OrderPage } from './OrderPage.tsx'
import { orderIdFromPath } from './orderRoute.ts'

const orderId = orderIdFromPath(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {orderId ? <OrderPage invoiceId={orderId} /> : <App />}
  </StrictMode>,
)
