import { Link, useParams } from 'react-router-dom'
import { Package, Truck } from 'lucide-react'
import { ProjectLogo } from '@/components/project-logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from '@/components/ui/toaster'
import { OrderTimeline } from '@/components/order-timeline'
import { fulfillmentLabels, orderLastUpdated, orderPaymentLabel } from '@/lib/order-workflow'
import { formatPKTime, moneyPKR } from '@/lib/utils'
import { useDemoState } from '@/services/demoStore'

export default function TrackPage() {
  const { token } = useParams()
  const { orders, slips, conversations } = useDemoState()
  const order = token ? orders.find((item) => item.trackingToken === token) : undefined
  const slip = order && slips.find((item) => item.id === order.slipId)
  const conversation = slip && conversations.find((item) => item.id === slip.conversationId)
  const shipped = order?.fulfillment === 'dispatched' || order?.fulfillment === 'delivered'

  async function copyTrackingNumber(trackingNo: string) {
    try {
      await navigator.clipboard.writeText(trackingNo)
      toast.success('Tracking number copied')
    } catch {
      toast.error('Select and copy the tracking number shown above.')
    }
  }

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border bg-surface px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ProjectLogo />
            <p className="font-bold text-text">Tijarat<span className="text-primary">Flow</span></p>
          </div>
          <p className="text-xs text-muted">Order tracking</p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        {!order ? (
          <Card className="mx-auto max-w-md">
            <CardHeader><h1 className="text-lg font-semibold">Tracking link unavailable</h1></CardHeader>
            <CardContent><p className="text-sm text-muted">Open the tracking link shared for your order or contact your distributor.</p></CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h1 className="text-lg font-bold">{order.orderNo}</h1>
                    {slip && <p className="text-xs text-muted">Electronic Slip {slip.slipNo}</p>}
                  </div>
                  <Badge variant={order.fulfillment === 'delivered' ? 'exact' : order.fulfillment === 'cancelled' ? 'secondary' : 'info'}>
                    {fulfillmentLabels[order.fulfillment]}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <OrderTimeline order={order} />
                <div className="border-t border-border pt-3 text-xs text-muted">
                  Last updated <time dateTime={orderLastUpdated(order)}>{formatPKTime(orderLastUpdated(order))}</time>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Truck className="h-4 w-4 text-primary" /> Shipment details</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {shipped ? (
                    <dl className="space-y-3">
                      <div><dt className="text-xs text-muted">Courier</dt><dd>{order.courier ?? 'Awaiting courier details'}</dd></div>
                      <div>
                        <dt className="text-xs text-muted">Tracking number</dt>
                        <dd className="break-all font-mono">{order.trackingNo ?? 'Awaiting tracking number'}</dd>
                        {order.trackingNo && <Button type="button" variant="ghost" size="sm" className="mt-1"
                          onClick={() => copyTrackingNumber(order.trackingNo!)}>Copy tracking number</Button>}
                      </div>
                    </dl>
                  ) : (
                    <p className="text-muted">{order.fulfillment === 'cancelled' ? 'There is no active shipment for this order.'
                      : order.paymentStatus === 'paid' ? 'Shipment details will appear after dispatch.' : 'Fulfillment starts after the test payment is confirmed.'}</p>
                  )}
                  {conversation?.channel === 'webchat' && (
                    <Link to={'/chat?conversation=' + conversation.id} className="inline-block text-xs font-medium text-primary underline">Contact your distributor in chat</Link>
                  )}
                  {conversation?.channel === 'whatsapp' && <p className="text-xs text-muted">For help, reply in the original WhatsApp conversation.</p>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Package className="h-4 w-4 text-primary" /> Order summary</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <ul className="space-y-2">
                    {order.items.map((item, index) => (
                      <li className="flex items-start justify-between gap-2" key={item.sku + index}>
                        <span className="text-muted">{item.description}</span><span className="shrink-0 font-mono">×{item.qty}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="space-y-2 border-t border-border pt-3">
                    <div className="flex justify-between gap-2"><dt>Payment</dt><dd className="text-right text-muted">{orderPaymentLabel(order)}</dd></div>
                    <div className="flex justify-between gap-2 font-semibold"><dt>Total</dt><dd className="font-mono">{moneyPKR(order.total)}</dd></div>
                  </dl>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
