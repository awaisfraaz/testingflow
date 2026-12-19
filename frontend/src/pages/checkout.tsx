import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, CreditCard, Loader2 } from 'lucide-react'
import { ProjectLogo } from '@/components/project-logo'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { checkoutStatus } from '@/lib/order-workflow'
import { latestMockPayment, mockPaymentFailures, mockPaymentScenarios, mockPaymentStage } from '@/lib/mock-payment'
import { formatPKTime, moneyPKR } from '@/lib/utils'
import { startMockPayment, useDemoState } from '@/services/demoStore'
import type { MockPaymentScenario, Order, Slip } from '@/types'

const checkoutMessages = {
  unavailable: { title: 'Checkout unavailable', body: 'Open the checkout link issued for your order or contact your distributor.' },
  expired: { title: 'Checkout link expired', body: 'Ask your distributor to issue a new checkout link for the same order.' },
  replaced: { title: 'This checkout link was replaced', body: 'Use the latest checkout link from your distributor.' },
  cancelled: { title: 'Order cancelled', body: 'This order is no longer accepting payments. Contact your distributor for help.' },
  refunded: { title: 'Payment refunded', body: 'The payment on this order was refunded. Contact your distributor for help.' },
} as const

function CheckoutOrder({ order, slip }: { order: Order; slip: Slip }) {
  const [expanded, setExpanded] = useState(() => window.matchMedia('(min-width: 768px)').matches)

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    const resize = (event: MediaQueryListEvent) => setExpanded(event.matches)
    desktop.addEventListener('change', resize)
    return () => desktop.removeEventListener('change', resize)
  }, [])

  return (
    <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}
      className="min-w-0 rounded-card border border-border bg-surface shadow-sm">
      <summary className="cursor-pointer rounded-card px-4 py-3 text-sm font-semibold md:hidden">
        Order summary <span className="ml-1 font-mono text-xs text-muted">{moneyPKR(order.total)}</span>
      </summary>
      <CardHeader className="px-4 pb-3 pt-2 md:p-6">
        <h2 className="hidden text-sm font-semibold md:block">Order review</h2>
        <p className="break-words text-sm text-muted">{order.orderNo} · {order.customer}</p>
        <p className="text-xs text-muted">Electronic Slip {slip.slipNo} · Checkout expires {formatPKTime(order.checkoutExpiresAt)}</p>
      </CardHeader>
      <CardContent className="space-y-3 px-4 pb-4 md:px-6 md:pb-6">
        {order.items.map((item, index) => (
          <div key={item.sku + index} className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3 sm:gap-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{item.description}</p>
              <p className="break-words text-xs text-muted">{item.sku} · {item.qty} × {moneyPKR(item.unitPrice)}</p>
            </div>
            <span className="whitespace-nowrap font-mono text-sm">{moneyPKR(item.amount)}</span>
          </div>
        ))}
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{moneyPKR(slip.subtotal)}</dd></div>
          {slip.discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>−{moneyPKR(slip.discount)}</dd></div>}
          {slip.taxAmount > 0 && <div className="flex justify-between"><dt>Tax ({slip.taxPct}%)</dt><dd>{moneyPKR(slip.taxAmount)}</dd></div>}
          {slip.shipping > 0 && <div className="flex justify-between"><dt>Shipping</dt><dd>{moneyPKR(slip.shipping)}</dd></div>}
        </dl>
      </CardContent>
    </details>
  )
}

function MockPaymentPanel({ order, token }: { order: Order; token: string }) {
  const attempt = latestMockPayment(order)
  const stage = attempt ? mockPaymentStage(attempt) : null
  const failure = attempt?.failure && mockPaymentFailures[attempt.failure]
  const [scenario, setScenario] = useState<MockPaymentScenario>('success')
  const [showGateway, setShowGateway] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState(false)
  const submitted = useRef(false)
  const busy = starting || stage === 'processing' || stage === 'verifying'

  async function pay() {
    if (busy || submitted.current) return
    submitted.current = true
    setStarting(true)
    setError(false)
    try {
      setError(!await startMockPayment(token, scenario))
    } catch {
      setError(true)
    } finally {
      setStarting(false)
      submitted.current = false
    }
  }

  return (
    <Card>
      <CardHeader><h2 className="text-sm font-semibold">Mock payment gateway</h2></CardHeader>
      <CardContent className="space-y-4">
        <p className="rounded-input bg-approval-soft p-3 text-sm text-text">Test mode. No real payment will be processed.</p>
        <div className="flex justify-between gap-2 text-sm font-semibold">
          <span>Total payable</span><span className="whitespace-nowrap font-mono">{moneyPKR(order.total)}</span>
        </div>
        {busy && (
          <div role="status" aria-live="polite" className="space-y-1 rounded-input border border-border bg-bg p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {stage === 'verifying' ? 'Verifying test payment…' : 'Processing test payment…'}
            </p>
            <p className="text-xs text-muted">The order will update when the mock gateway confirms the result.</p>
          </div>
        )}
        {stage === 'failed' && failure && !busy && (
          <div role="alert" className="space-y-1 rounded-input border border-approval-border bg-approval-soft p-3 text-sm text-approval">
            <p className="font-semibold">{failure.title}</p><p>{failure.guidance}</p>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-danger">Unable to start a test payment. Check the current link and try again.</p>}
        {!busy && (showGateway || !!attempt) && (
          <>
            <details className="rounded-input border border-border p-3 text-sm">
              <summary className="cursor-pointer font-medium text-text">Demo scenarios</summary>
              <label className="mt-2 block space-y-1 text-xs text-muted">
                Simulated outcome
                <select value={scenario} onChange={(event) => setScenario(event.target.value as MockPaymentScenario)}
                  className="block w-full rounded-input border border-border bg-surface p-2 text-base text-text sm:text-sm">
                  {Object.entries(mockPaymentScenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </details>
            <Button variant="primary" size="default" className="w-full" onClick={pay}>
              {stage === 'failed' ? 'Retry test payment' : 'Confirm test payment'}
            </Button>
          </>
        )}
        {!busy && !showGateway && !attempt && (
          <Button variant="primary" size="default" className="w-full" onClick={() => setShowGateway(true)}>
            <CreditCard className="mr-2 h-4 w-4" /> Proceed to payment
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function PaymentConfirmation({ order, slip }: { order: Order; slip: Slip }) {
  return (
    <Card className="mx-auto max-w-md">
      <CardContent className="space-y-4 p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
        <h1 className="text-xl font-semibold">Test payment confirmed</h1>
        <p className="text-sm text-muted">{order.orderNo} · {slip.slipNo}</p>
        <dl className="space-y-2 rounded-input bg-bg p-3 text-sm sm:text-left">
          <div className="flex justify-between gap-2"><dt>Test amount</dt><dd className="font-mono font-semibold">{moneyPKR(order.total)}</dd></div>
          {order.paymentReference && <div className="flex justify-between gap-2"><dt>Reference</dt><dd className="font-mono">{order.paymentReference}</dd></div>}
          {order.paidAt && <div className="flex justify-between gap-2"><dt>Verified at</dt><dd>{formatPKTime(order.paidAt)}</dd></div>}
        </dl>
        <p className="text-sm text-muted">No real payment was processed.</p>
        <Link to={'/track/' + order.trackingToken} className="inline-flex rounded-input bg-primary px-4 py-2 text-sm font-medium text-white">Track order</Link>
      </CardContent>
    </Card>
  )
}

export default function CheckoutPage() {
  const { token } = useParams()
  const { orders, slips } = useDemoState()
  const order = token ? orders.find((item) => item.checkoutToken === token) : undefined
  const slip = order && slips.find((item) => item.id === order.slipId)
  const replaced = !!token && !order && orders.some((item) => item.previousCheckoutTokens?.includes(token))
  const access = order && slip ? checkoutStatus(order) : replaced ? 'replaced' : 'unavailable'

  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-border bg-surface px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ProjectLogo />
            <span className="font-bold text-text">Tijarat<span className="text-primary">Flow</span></span>
          </div>
          {access === 'pending'
            ? <h1 className="text-xs font-medium text-muted">Customer checkout</h1>
            : <span className="text-xs text-muted">Customer checkout</span>}
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-4 sm:p-6">
        {access === 'pending' && order && slip && token && (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-6">
            <CheckoutOrder order={order} slip={slip} />
            <MockPaymentPanel key={token} order={order} token={token} />
          </div>
        )}
        {access === 'paid' && order && slip && <PaymentConfirmation order={order} slip={slip} />}
        {access !== 'paid' && access !== 'pending' && (
          <Card className="mx-auto max-w-md">
            <CardContent className="space-y-3 p-6">
              <AlertCircle className="h-6 w-6 text-danger" />
              <h1 className="text-lg font-semibold">{checkoutMessages[access].title}</h1>
              <p className="text-sm text-muted">{checkoutMessages[access].body}</p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
