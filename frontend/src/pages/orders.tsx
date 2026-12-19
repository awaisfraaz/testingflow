import { useState } from 'react'
import { ModalDialog } from '@/components/ui/dialog'
import { Search } from 'lucide-react'
import { OrderFulfillment } from '@/components/order-fulfillment'
import { OrderTimeline } from '@/components/order-timeline'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { renewCheckoutLink, useDemoState } from '@/services/demoStore'
import { latestMockPayment, mockPaymentFailures } from '@/lib/mock-payment'
import { checkoutStatus, fulfillmentLabels, orderPaymentLabel } from '@/lib/order-workflow'
import { formatPKTime, moneyPKR, relativeTime } from '@/lib/utils'
import { orderAwaitsPayment, orderNeedsDispatch } from '@/lib/work-queues'
import { toast } from '@/components/ui/toaster'

const PAYMENT_VARIANT: Record<string, string> = {
  unpaid: 'fuzzy',
  paid: 'exact',
  refunded: 'secondary',
}
const FULFILL_VARIANT: Record<string, string> = {
  pending: 'info',
  packed: 'alias',
  dispatched: 'primary',
  delivered: 'exact',
  cancelled: 'secondary',
}

const orderViews = [
  ['all', 'All'], ['today', 'Today'], ['unpaid', 'Unpaid'], ['paid', 'Paid'], ['needs_dispatch', 'Needs dispatch'],
  ['dispatched', 'Dispatched'], ['delivered', 'Delivered'],
] as const

const businessDay = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', dateStyle: 'short' })

export default function OrdersPage() {
  const { employees, orders: allOrders, slips } = useDemoState()
  const { user } = useAuth()
  const orders = allOrders.filter((order) => user?.role === 'Admin' || order.salesperson === user?.id)
    .sort((first, second) => second.placedAt.localeCompare(first.placedAt))
  const [search, setSearch] = useState('')
  const [renewing, setRenewing] = useState(false)
  const [params, setParams] = useSearchParams()
  const view = orderViews.find(([key]) => key === params.get('view'))?.[0] ?? 'all'
  function changeOrderParam(key: string, value?: string) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const selected = orders.find((order) => order.id === params.get('order'))
  const paymentAttempt = selected && latestMockPayment(selected)
  const selectedCheckout = selected ? checkoutStatus(selected) : null
  const setSelected = (id: string | null) => changeOrderParam('order', id ?? undefined)
  const slipNumber = (id: string) => slips.find((slip) => slip.id === id)?.slipNo ?? '—'
  const filtered = orders.filter((order) => {
    const matchView = view === 'all' ||
      (view === 'today' && businessDay.format(new Date(order.placedAt)) === businessDay.format(new Date())) ||
      (view === 'unpaid' && orderAwaitsPayment(order)) ||
      (view === 'paid' && order.paymentStatus === 'paid') ||
      (view === 'needs_dispatch' && orderNeedsDispatch(order)) ||
      (view === 'dispatched' && order.fulfillment === 'dispatched') ||
      (view === 'delivered' && order.fulfillment === 'delivered')
    const query = search.trim().toLowerCase()
    return matchView && [order.orderNo, order.customer, slipNumber(order.slipId), order.courier ?? '', order.trackingNo ?? ''].some((value) => value.toLowerCase().includes(query))
  })

  async function renew() {
    if (!selected || renewing) return
    setRenewing(true)
    try {
      const error = await renewCheckoutLink(selected.id, user)
      if (error) toast.error(error)
      else toast.success('New checkout link posted to the demo conversation')
    } catch {
      toast.error('Checkout could not be renewed. Try again.')
    } finally {
      setRenewing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-text">Order Management</h1>
          <p className="text-sm text-muted">Review accepted Electronic Slips, payments and fulfillment.</p>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
          <Input
            aria-label="Search orders" placeholder="Search order, customer, slip or tracking…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {orderViews.map(([v, label]) => (
            <button
              key={v} type="button" aria-pressed={view === v}
              onClick={() => changeOrderParam('view', v)}
              className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                view === v ? 'bg-primary text-white border-primary' : 'border-border bg-surface text-muted hover:bg-gray-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Table label="Orders">
        <TableHeader>
          <TableRow>
            <TableHead className="w-24">Order no</TableHead>
            <TableHead className="w-20">Placed at</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead className="w-20">Slip</TableHead>
            <TableHead className="w-20">Items</TableHead>
            <TableHead className="w-24 text-right">Total</TableHead>
            <TableHead className="w-20">Payment</TableHead>
            <TableHead className="w-20">Fulfillment</TableHead>
            <TableHead className="w-20">Courier</TableHead>
            <TableHead className="w-24">Salesperson</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="h-48 text-center text-muted">
                No orders found.
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((o) => (
              <TableRow key={o.id} onClick={() => setSelected(o.id)}>
                <TableCell className="font-mono text-xs">
                  <button type="button" className="font-medium text-primary underline" onClick={(event) => { event.stopPropagation(); setSelected(o.id) }}>{o.orderNo}</button>
                </TableCell>
                <TableCell className="text-xs text-muted">{relativeTime(o.placedAt)}</TableCell>
                <TableCell className="text-sm">{o.customer}</TableCell>
                <TableCell className="font-mono text-xs text-muted">
                  {slipNumber(o.slipId)}
                </TableCell>
                <TableCell className="font-mono text-xs text-right">{o.items?.length || 1}</TableCell>
                <TableCell className="font-mono text-xs text-right">{moneyPKR(o.total)}</TableCell>
                <TableCell>
                  <Badge variant={PAYMENT_VARIANT[o.paymentStatus]} className="text-[10px]">
                    {orderPaymentLabel(o)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={FULFILL_VARIANT[o.fulfillment]} className="text-[10px]">
                    {fulfillmentLabels[o.fulfillment]}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-muted">
                  {o.courier || '—'}
                  {o.trackingNo && <div className="break-all font-mono">{o.trackingNo}</div>}
                </TableCell>
                <TableCell className="text-xs text-muted">{employees.find((item) => item.id === o.salesperson)?.name ?? '—'}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {selected && (
        <ModalDialog wide title="Order details" close={() => setSelected(null)}
          description={selected.orderNo + ' · ' + selected.customer + ' · Placed ' + formatPKTime(selected.placedAt)}
          headerAction={<Link className="text-xs font-medium text-primary underline" to={'/e-slips?slip=' + selected.slipId}>
            View Electronic Slip {slipNumber(selected.slipId)}
          </Link>}>
          <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.55fr)]">
            <section aria-label="Fulfillment" className="space-y-3 rounded-card border border-border p-3">
              <h2 className="text-sm font-semibold">Fulfillment</h2>
              <OrderTimeline order={selected} />
              <div className="border-t border-border pt-2">
                <p className="text-xs font-medium">Salesperson</p>
                <p className="text-xs text-muted">{employees.find((item) => item.id === selected.salesperson)?.name ?? '—'}</p>
              </div>
            </section>

            <Card className="min-w-0 self-start">
              <CardHeader><CardTitle className="text-sm">Line items</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {selected.items.map((item, index) => (
                  <div key={item.sku + index} className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{item.description}</p>
                      <p className="break-all text-xs text-muted">{item.sku} · {item.qty} × {moneyPKR(item.unitPrice)}</p>
                    </div>
                    <p className="whitespace-nowrap font-mono text-xs">{moneyPKR(item.amount)}</p>
                  </div>
                ))}
                <div className="flex justify-between gap-2 text-sm font-semibold"><span>Total</span><span className="font-mono">{moneyPKR(selected.total)}</span></div>
              </CardContent>
            </Card>

            <div className="min-w-0 space-y-3">
              <Card>
                <CardHeader><CardTitle className="text-sm">Payment</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <Badge variant={PAYMENT_VARIANT[selected.paymentStatus]}>{orderPaymentLabel(selected)}</Badge>
                  <p className="text-xs text-muted">Mock gateway{selected.paymentReference && ' · ' + selected.paymentReference}</p>
                  {paymentAttempt && (
                    <div className="space-y-1 border-t border-border pt-2 text-xs text-muted">
                      <p>Test attempts: {selected.paymentAttempts?.length}</p>
                      {paymentAttempt.failure && <p>{mockPaymentFailures[paymentAttempt.failure].title}</p>}
                      {paymentAttempt.finishedAt && <p>Last result {formatPKTime(paymentAttempt.finishedAt)}</p>}
                    </div>
                  )}
                  {selectedCheckout === 'expired' && (
                    <div className="space-y-2 border-t border-border pt-2 text-sm">
                      <p className="text-muted">Checkout link expired</p>
                      <Button variant="outline" size="sm" disabled={renewing} onClick={renew}>
                        {renewing ? 'Renewing…' : 'Renew checkout link'}
                      </Button>
                    </div>
                  )}
                  {selectedCheckout === 'pending' && (
                    <div className="space-y-1 border-t border-border pt-2 text-xs">
                      <Link className="font-medium text-primary underline" to={'/checkout/' + selected.checkoutToken}>Open checkout</Link>
                      <p className="text-muted">Expires {formatPKTime(selected.checkoutExpiresAt)}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
              <OrderFulfillment key={selected.id} order={selected} user={user} />
            </div>
          </div>
        </ModalDialog>
      )}
    </div>
  )
}
