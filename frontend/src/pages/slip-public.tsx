import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SlipDocument } from '@/components/slip-document'
import { ProjectLogo } from '@/components/project-logo'
import { checkSlipCatalog } from '@/lib/electronic-slip'
import { checkoutStatus, getSlipAccess, orderPaymentLabel } from '@/lib/order-workflow'
import { formatDate, formatPKTime, moneyPKR } from '@/lib/utils'
import { acceptSlip, useDemoState } from '@/services/demoStore'
import type { Conversation, Order } from '@/types'

const unavailable = {
  invalid: { title: 'Electronic Slip unavailable', text: 'Open the approved Electronic Slip link from your conversation or ask your distributor for the link.' },
  expired: { title: 'Electronic Slip expired', text: 'The acceptance period has ended. Ask your distributor for an updated Electronic Slip.' },
  voided: { title: 'Electronic Slip withdrawn', text: 'Your distributor withdrew this Electronic Slip. Contact them for the latest version.' },
  order_unavailable: { title: 'Order confirmation unavailable', text: 'Contact your distributor to recover this order’s details.' },
} as const

function ConversationLink({ conversation }: { conversation?: Conversation }) {
  return conversation?.channel === 'webchat'
    ? <Link to={'/chat?conversation=' + conversation.id} className="font-medium text-primary underline">Return to conversation</Link>
    : null
}

function OrderConfirmation({ order, slipNo, conversation }: { order: Order; slipNo: string; conversation?: Conversation }) {
  const payment = checkoutStatus(order)
  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="space-y-4 p-6 sm:p-8">
        <CheckCircle2 className="h-8 w-8 text-success" />
        <div>
          <h1 className="text-xl font-bold text-text">Electronic Slip accepted</h1>
          <p className="text-sm text-muted">Order {order.orderNo} · {slipNo}</p>
        </div>
        <dl className="space-y-2 rounded-input bg-bg p-3 text-sm">
          <div className="flex justify-between gap-2"><dt>Payment</dt><dd className="text-right">{orderPaymentLabel(order)}</dd></div>
          <div className="flex justify-between gap-2 font-semibold"><dt>Order total</dt><dd className="font-mono">{moneyPKR(order.total)}</dd></div>
          {payment === 'pending' && <div className="flex justify-between gap-2"><dt>Checkout expires</dt><dd className="text-right">{formatPKTime(order.checkoutExpiresAt)}</dd></div>}
        </dl>

        {payment === 'pending' && (
          <p className="text-sm text-muted">
            {order.inventoryHold?.length ? 'Your items are reserved in the demo until checkout expires. ' : ''}
            Continue to checkout for test payment.
          </p>
        )}
        {payment === 'expired' && <p className="text-sm text-muted">This order’s checkout link has expired. Contact your distributor for help.</p>}
        {payment === 'cancelled' && <p className="text-sm text-muted">Your distributor cancelled this order.</p>}
        {payment === 'refunded' && <p className="text-sm text-muted">The payment on this order was refunded.</p>}
        {payment === 'unavailable' && <p className="text-sm text-muted">Checkout is unavailable. Contact your distributor for help.</p>}
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {payment === 'pending' && <Link to={'/checkout/' + order.checkoutToken} className="rounded-input bg-primary px-4 py-2 font-medium text-white">Proceed to checkout</Link>}
          {payment === 'paid' && <Link to={'/track/' + order.trackingToken} className="rounded-input bg-primary px-4 py-2 font-medium text-white">Track order</Link>}
          <ConversationLink conversation={conversation} />
        </div>
      </CardContent>
    </Card>
  )
}

export default function SlipPublicPage() {
  const { token } = useParams()
  const { slips, orders, conversations, products } = useDemoState()
  const access = getSlipAccess(token, slips, orders)
  const slip = 'slip' in access ? access.slip : undefined
  const conversation = conversations.find((item) => item.id === slip?.conversationId)
  const needsReview = access.state === 'ready' && checkSlipCatalog(access.slip, products).some((issue) => issue.kind !== 'price')
  const [confirmingToken, setConfirmingToken] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submitting = useRef(false)

  async function confirmAcceptance() {
    if (!token || submitting.current) return
    submitting.current = true
    setIsSubmitting(true)
    setError(null)
    try {
      const result = await acceptSlip(token)
      if (result.state !== 'accepted') setError(result.state === 'needs_review'
        ? 'Stock or product details changed. Ask your distributor for an updated Electronic Slip.'
        : unavailable[result.state].text)
    } catch {
      setError('We could not save your acceptance. Try again.')
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border bg-surface">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <ProjectLogo />
            <span className="text-sm font-bold tracking-tight text-text">Tijarat<span className="text-primary">Flow</span></span>
          </div>
          {slip && <span className="text-xs font-medium text-muted">{access.state === 'accepted' ? 'Accepted' : 'Valid until ' + formatDate(slip.validUntil)}</span>}
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
        {access.state === 'accepted' ? (
          <OrderConfirmation order={access.order} slipNo={access.slip.slipNo} conversation={conversation} />
        ) : access.state === 'ready' ? (
          <>
            <SlipDocument slip={access.slip} channel={conversation?.channel} phone={conversation?.customerPhone} publicView />
            {needsReview ? (
              <Card>
                <CardContent className="space-y-2 p-4 text-sm">
                  <h2 className="font-semibold">This Electronic Slip needs an update</h2>
                  <p className="text-muted">Stock or product details changed. Ask your distributor for an updated Electronic Slip.</p>
                  <ConversationLink conversation={conversation} />
                </CardContent>
              </Card>
            ) : confirmingToken === token ? (
              <Card>
                <CardContent className="space-y-3 p-4">
                  <h2 className="text-sm font-semibold">Confirm your order</h2>
                  <p className="text-sm text-muted">Accepting creates one order for {moneyPKR(access.slip.total)}. You can then continue to test checkout.</p>
                  {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" size="default" onClick={confirmAcceptance} disabled={isSubmitting}>
                      {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {isSubmitting ? 'Creating order…' : 'Confirm acceptance'}
                    </Button>
                    <Button variant="outline" size="default" disabled={isSubmitting} onClick={() => { setConfirmingToken(undefined); setError(null) }}>Cancel</Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                <Button size="default" variant="primary" className="w-full" onClick={() => setConfirmingToken(token)}>Accept slip</Button>
                <p className="text-sm text-muted">Contact your distributor if anything looks wrong.</p>
              </div>
            )}
          </>
        ) : (
          <Card className="mx-auto max-w-md">
            <CardContent className="space-y-3 p-6">
              <AlertCircle className="h-6 w-6 text-danger" />
              <h1 className="text-lg font-semibold">{unavailable[access.state].title}</h1>
              <p className="text-sm text-muted">{unavailable[access.state].text}</p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
