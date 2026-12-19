import { latestMockPayment, mockPaymentStage } from './mock-payment'
import { stockStatus } from './catalog'
import { effectiveSlipStatus, slipItemPack } from './electronic-slip'
import type { FulfillmentStage, Order, Product, ShipmentDetails, Slip, User } from '@/types'

type SlipAccess =
  | { state: 'invalid' | 'expired' | 'voided' | 'order_unavailable' }
  | { state: 'ready'; slip: Slip }
  | { state: 'accepted'; slip: Slip; order: Order }

export function getSlipAccess(token: string | undefined, slips: Slip[], orders: Order[], now = Date.now()): SlipAccess {
  const slip = token ? slips.find((item) => item.publicToken === token) : undefined
  if (!slip?.approvedBy) return { state: 'invalid' }
  if (slip.status === 'voided') return { state: 'voided' }
  if (!['sent', 'accepted', 'converted', 'expired'].includes(slip.status)) return { state: 'invalid' }
  const existing = orders.find((order) => order.slipId === slip.id)
  if (existing) return { state: 'accepted', slip, order: existing }
  if (effectiveSlipStatus(slip, now) === 'expired') return { state: 'expired' }
  if (slip.status !== 'sent') return { state: 'order_unavailable' }
  return { state: 'ready', slip }
}

export function checkoutStatus(order: Order, now = Date.now()) {
  if (order.fulfillment === 'cancelled') return 'cancelled'
  if (order.paymentStatus === 'paid') return 'paid'
  if (order.paymentStatus === 'refunded') return 'refunded'
  if (!order.checkoutToken) return 'unavailable'
  return Date.parse(order.checkoutExpiresAt) > now ? 'pending' : 'expired'
}

export function orderPaymentLabel(order: Order) {
  if (order.paymentStatus === 'paid') return 'Test payment confirmed'
  if (order.paymentStatus === 'refunded') return 'Refunded'
  if (checkoutStatus(order) === 'expired') return 'Checkout expired'
  const attempt = latestMockPayment(order)
  if (attempt?.status === 'pending') return mockPaymentStage(attempt) === 'processing' ? 'Processing test payment' : 'Verifying test payment'
  if (attempt?.status === 'failed') return 'Test payment failed'
  return 'Pending test payment'
}

export const fulfillmentLabels: Record<FulfillmentStage, string> = {
  pending: 'Order placed', packed: 'Packed', dispatched: 'Dispatched', delivered: 'Delivered', cancelled: 'Cancelled',
}

export const fulfillmentStages = ['pending', 'packed', 'dispatched', 'delivered'] as const

export function orderTimeline(order: Order) {
  const current = order.fulfillment === 'cancelled' ? 0 : fulfillmentStages.indexOf(order.fulfillment)
  return fulfillmentStages.map((stage, index) => {
    const event = order.fulfillmentEvents?.find((item) => item.stage === stage)
    return {
      stage,
      label: fulfillmentLabels[stage],
      at: stage === 'pending' ? order.placedAt : event?.at,
      by: event?.by,
      status: index < current ? 'done' : index === current ? 'current' : 'upcoming',
    } as const
  })
}

export function orderLastUpdated(order: Order) {
  const attempt = latestMockPayment(order)
  return [order.placedAt, order.paidAt, order.shipmentUpdatedAt, attempt?.finishedAt ?? attempt?.startedAt,
    ...(order.fulfillmentEvents ?? []).map((event) => event.at)]
    .reduce<string>((latest, date) => date && Date.parse(date) > Date.parse(latest) ? date : latest, order.placedAt)
}

export function canManageOrder(user: User | null, order: Order): user is User {
  return user?.status === 'Active' && (user.role === 'Admin' || order.salesperson === user.id)
}

export function shipmentError({ courier, trackingNo }: ShipmentDetails) {
  if (courier.trim().length > 80 || trackingNo.trim().length > 80) return 'Use 80 characters or fewer for courier and tracking number.'
  if (trackingNo.trim() && !courier.trim()) return 'Enter the courier for this tracking number.'
  return null
}

export function inventoryHold(items: Slip['items']): NonNullable<Order['inventoryHold']> {
  const totals = new Map<string, number>()
  for (const item of items) totals.set(item.sku, (totals.get(item.sku) ?? 0) + item.qty * slipItemPack(item).pieces)
  return Array.from(totals, ([sku, pieces]) => ({ sku, pieces }))
}

function hasActiveHold(order: Order, now: number) {
  if (!order.inventoryHold?.length || !['pending', 'packed'].includes(order.fulfillment)) return false
  const status = checkoutStatus(order, now)
  return status === 'pending' || status === 'paid'
}

export function catalogWithOrderHolds(products: Product[], orders: Order[], now = Date.now()) {
  const held = new Map<string, number>()
  for (const order of orders) {
    if (!hasActiveHold(order, now)) continue
    for (const item of order.inventoryHold!) held.set(item.sku, (held.get(item.sku) ?? 0) + item.pieces)
  }
  if (!held.size) return products
  return products.map((product) => {
    const quantity = held.get(product.sku)
    if (!quantity) return product
    const adjusted = { ...product, reservedQty: product.reservedQty + quantity }
    return { ...adjusted, status: stockStatus(adjusted) }
  })
}

export function nextCheckoutExpiry(orders: Order[], now: number) {
  return orders.reduce((next, order) => checkoutStatus(order, now) === 'pending'
    ? Math.min(next, Date.parse(order.checkoutExpiresAt)) : next, Infinity)
}

export function nextPaymentDeadline(orders: Order[], now: number) {
  return orders.reduce((next, order) => {
    const attempt = latestMockPayment(order)
    if (attempt?.status !== 'pending') return next
    if (checkoutStatus(order, now) !== 'pending') return now
    const stage = mockPaymentStage(attempt, now)
    return Math.min(next, stage === 'processing' ? Date.parse(attempt.verifyAt) : Math.max(now, Date.parse(attempt.resolveAt)))
  }, Infinity)
}

export function nextOrderNumber(orders: Order[], now: Date) {
  const year = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Karachi', year: 'numeric' }).format(now)
  const prefix = 'TF-ORD-' + year + '-'
  const last = orders.reduce((number, order) => {
    if (!order.orderNo.startsWith(prefix)) return number
    return Math.max(number, Number(order.orderNo.slice(prefix.length)) || 0)
  }, 455)
  return prefix + String(last + 1).padStart(6, '0')
}
