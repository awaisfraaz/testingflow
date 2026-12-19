import { ArrowUpRight, ClipboardList, CreditCard, MessageCircle, Package, ShoppingCart, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ChannelActivityChart } from '@/components/charts/line-chart'
import { useDemoState } from '@/services/demoStore'
import { availableStock } from '@/lib/catalog'
import { dashboardRecords, lastSlipReviewStarted } from '@/lib/dashboard'
import { fulfillmentLabels, orderLastUpdated, orderPaymentLabel } from '@/lib/order-workflow'
import { canApproveElectronicSlip } from '@/lib/staff-access'
import { formatPKTime, moneyPKR, relativeTime } from '@/lib/utils'
import { channelLabel } from '@/lib/work-queues'
import type { ReactNode } from 'react'

const linkStyle = 'text-xs font-medium text-primary underline-offset-2 hover:underline'
const previewSize = 4

function DashboardLink({ to, label }: { to: string; label: string }) {
  return <Link className={linkStyle + ' inline-flex items-center gap-1'} to={to}>{label}<ArrowUpRight className="h-3 w-3" aria-hidden /></Link>
}

function Metric({ title, value, note, to, icon: Icon }: { title: string; value: number | string; note: string; to: string; icon: LucideIcon }) {
  return (
    <Card className="kpi-card h-full p-0 transition-colors hover:border-primary/40 sm:p-5">
      <Link to={to} className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <CardHeader className="flex flex-row items-start justify-between gap-2 px-3 pb-1 pt-3 sm:px-6 sm:pt-6">
          <CardTitle className="text-xs">{title}</CardTitle><Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        </CardHeader>
        <CardContent className="space-y-1 px-3 pb-3 sm:px-6 sm:pb-6">
          <p className="break-words text-lg font-bold">{typeof value === 'number' ? value.toLocaleString('en-PK') : value}</p>
          <p className="text-xs text-muted">{note}</p>
        </CardContent>
      </Link>
    </Card>
  )
}

function QueueCard({ title, to, action, headers, children, empty, note }: {
  title: string; to: string; action: string; headers: string[]; children?: ReactNode[]; empty: string; note?: string
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle className="text-sm">{title}</CardTitle><DashboardLink to={to} label={action} />
        </div>
        {note && <p className="text-xs text-muted">{note}</p>}
      </CardHeader>
      <CardContent>
        <Table label={title}>
          <TableHeader><TableRow>{headers.map((header) => <TableHead key={header}>{header}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {children?.length ? children : <TableRow><TableCell colSpan={headers.length} className="h-20 text-center text-muted">{empty}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

export default function DashboardPage() {
  const data = useDemoState()
  const { user } = useAuth()
  if (!user) return null
  const {
    admin, conversations, attention, reviews, recentOrders, lowStock, days, funnel, activity,
    activeCount, escalatedCount, unpaidCount, expiredCount, dispatchCount, orderCount, paidOrderCount, paidTotal,
  } = dashboardRecords(data, user)

  function scopedPath(page: 'conversations' | 'e-slips', values: Record<string, string>) {
    const query = new URLSearchParams(values)
    if (!admin) query.set('scope', 'mine')
    return '/' + page + '?' + query.toString()
  }

  const pendingSlipsPath = scopedPath('e-slips', { status: 'pending_approval' })
  const attentionPath = scopedPath('conversations', { filter: 'attention' })
  const conversationPath = (id: string) => scopedPath('conversations', { conversation: id })
  const hasApproval = canApproveElectronicSlip(user)

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-text">Dashboard</h1>
        <p className="text-sm text-muted">{admin
          ? 'Team conversations, approvals, orders and inventory.'
          : 'Your assigned conversations, Electronic Slips and orders.'}</p>
      </header>

      <section aria-label="Work overview" className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Metric title={admin ? 'Active conversations' : 'My active conversations'} value={activeCount}
          note={escalatedCount ? escalatedCount + ' escalated' : 'Open work queue'} to={scopedPath('conversations', { filter: 'active' })} icon={MessageCircle} />
        <Metric title="Slips awaiting review" value={reviews.length} note={hasApproval ? 'Electronic Slip approval' : 'Review access'}
          to={pendingSlipsPath} icon={ClipboardList} />
        <Metric title="Awaiting test payment" value={unpaidCount} note={expiredCount ? expiredCount + ' checkout links expired' : 'Unpaid orders'}
          to="/orders?view=unpaid" icon={CreditCard} />
        <Metric title="Needs dispatch" value={dispatchCount} note="Paid orders to pack or dispatch"
          to="/orders?view=needs_dispatch" icon={Package} />
        <Metric title={admin ? 'Confirmed test payments' : 'My orders'} value={admin ? moneyPKR(paidTotal) : orderCount}
          note={paidOrderCount + (paidOrderCount === 1 ? ' paid order' : ' paid orders')} to={admin ? '/orders?view=paid' : '/orders'} icon={ShoppingCart} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Customer activity by channel</CardTitle>
            <p className="text-xs text-muted">Conversations with a customer message each day over the last 7 days.</p>
          </CardHeader>
          <CardContent className="space-y-2">
            <ChannelActivityChart data={days} />
            <div className="flex flex-wrap gap-4 border-t border-border pt-3">
              <DashboardLink to={scopedPath('conversations', { channel: 'webchat' })} label="Website chat queue" />
              <DashboardLink to={scopedPath('conversations', { channel: 'whatsapp' })} label="WhatsApp queue" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{admin ? 'Conversion funnel' : 'My conversation funnel'}</CardTitle>
            <p className="text-xs text-muted">Each conversation counts once per stage.</p>
          </CardHeader>
          <CardContent>
            <ol className="space-y-4">
              {funnel.map((stage) => {
                const percent = conversations.length ? Math.round(stage.count / conversations.length * 100) : 0
                return (
                  <li key={stage.label} className="space-y-1">
                    <div className="flex justify-between gap-2 text-xs">
                      <span>{stage.label}</span><span className="whitespace-nowrap text-muted">{stage.count} · {percent}%</span>
                    </div>
                    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-bg">
                      <div className="h-full rounded-full bg-primary" style={{ width: percent + '%' }} />
                    </div>
                  </li>
                )
              })}
            </ol>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <QueueCard title="Conversations needing attention" to={attentionPath} action="Open queue"
          headers={['Customer', 'Status', 'Last activity']} empty="No conversations need attention.">
          {attention.slice(0, previewSize).map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <Link to={conversationPath(item.id)} className={linkStyle}>{item.customerName}</Link>
                <div className="text-xs text-muted">{channelLabel[item.channel]}</div>
              </TableCell>
              <TableCell>
                <Badge variant={item.status === 'escalated' ? 'fuzzy' : 'info'}>
                  {item.status === 'escalated' ? 'Escalated'
                    : item.status === 'needs_approval' ? 'Needs approval'
                    : item.unreadCount ? item.unreadCount + ' unread' : 'Staff handling'}
                </Badge>
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted" title={formatPKTime(item.lastMessageAt)}>
                {relativeTime(item.lastMessageAt)}
              </TableCell>
            </TableRow>
          ))}
        </QueueCard>

        <QueueCard title="Electronic Slips awaiting review" to={pendingSlipsPath} action="View all"
          headers={['Electronic Slip', 'Total', 'Waiting since']} empty="No slips awaiting review."
          note={!hasApproval ? 'An authorized employee must approve these slips.' : undefined}>
          {reviews.slice(0, previewSize).map((slip) => (
            <TableRow key={slip.id}>
              <TableCell>
                <Link to={scopedPath('e-slips', { status: 'pending_approval', slip: slip.id })} className={linkStyle + ' whitespace-nowrap'}>{slip.slipNo}</Link>
                <div className="text-xs text-muted">{slip.customer}</div>
              </TableCell>
              <TableCell className="whitespace-nowrap font-mono text-xs">{moneyPKR(slip.total)}</TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted" title={formatPKTime(lastSlipReviewStarted(slip))}>
                {relativeTime(lastSlipReviewStarted(slip))}
              </TableCell>
            </TableRow>
          ))}
        </QueueCard>

        <QueueCard title="Recent order activity" to="/orders" action="View orders"
          headers={['Order', 'Payment and fulfillment', 'Total']} empty="No orders yet.">
          {recentOrders.slice(0, previewSize).map((order) => (
            <TableRow key={order.id}>
              <TableCell>
                <Link to={'/orders?order=' + encodeURIComponent(order.id)} className={linkStyle + ' whitespace-nowrap'}>{order.orderNo}</Link>
                <div className="text-xs text-muted" title={formatPKTime(orderLastUpdated(order))}>{order.customer} · {relativeTime(orderLastUpdated(order))}</div>
              </TableCell>
              <TableCell className="text-xs">
                <Badge variant={order.paymentStatus === 'paid' ? 'exact' : 'secondary'}>{orderPaymentLabel(order)}</Badge>
                <div className="mt-1 text-muted">{fulfillmentLabels[order.fulfillment]}</div>
              </TableCell>
              <TableCell className="whitespace-nowrap font-mono text-xs">{moneyPKR(order.total)}</TableCell>
            </TableRow>
          ))}
        </QueueCard>

        {admin && (
          <QueueCard title="Low stock alerts" to="/products?tab=low-stock" action="View inventory"
            headers={['Product', 'Available', 'Reorder point']} empty="No low-stock products.">
            {lowStock.slice(0, previewSize).map((product) => (
              <TableRow key={product.id}>
                <TableCell>
                  <Link to={'/products?tab=low-stock&q=' + encodeURIComponent(product.sku)} className={linkStyle}>{product.name}</Link>
                  <div className="font-mono text-xs text-muted">{product.sku}</div>
                </TableCell>
                <TableCell className="font-mono text-xs">{availableStock(product)}</TableCell>
                <TableCell className="font-mono text-xs text-muted">{product.reorderPoint}</TableCell>
              </TableRow>
            ))}
          </QueueCard>
        )}

        <Card className={'min-w-0 ' + (admin ? 'lg:col-span-2' : '')}>
          <CardHeader><CardTitle className="text-sm">Recent workflow activity</CardTitle></CardHeader>
          <CardContent>
            {activity.length ? (
              <ul className="divide-y divide-border text-sm">
                {activity.slice(0, previewSize).map((event) => (
                  <li key={event.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{event.label}</p>
                      <p className="text-xs text-muted">{event.actor} · {relativeTime(event.at)}</p>
                    </div>
                    <Link to={conversationPath(event.conversation.id)} className={linkStyle}>{event.conversation.customerName}</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="py-3 text-sm text-muted">No workflow events recorded yet.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
