import { availableStock } from './catalog'
import { effectiveSlipStatus } from './electronic-slip'
import { checkoutStatus, orderLastUpdated } from './order-workflow'
import { isActiveConversation, needsConversationAttention, orderAwaitsPayment, orderNeedsDispatch } from './work-queues'
import type { ConversationEvent, DemoMessage } from '@/services/demoStore'
import type { Conversation, Order, Product, Slip, User } from '@/types'

interface DashboardRecords {
  conversations: Conversation[]
  slips: Slip[]
  orders: Order[]
  products: Product[]
  messages: Record<string, DemoMessage[]>
  conversationActivity: Record<string, ConversationEvent[]>
}

const dayKey = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', dateStyle: 'short' })
const dayLabel = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short' })

export function lastSlipReviewStarted(slip: Slip) {
  return [...(slip.reviewHistory ?? [])].reverse().find((event) => event.action === 'generated' || event.action === 'repriced')?.at ?? slip.createdAt
}

export function dashboardRecords(records: DashboardRecords, user: User, now = Date.now()) {
  const admin = user.role === 'Admin'
  const conversations = records.conversations.filter((item) => admin || item.assignedTo === user.id)
  const byId = new Map(conversations.map((item) => [item.id, item]))
  const scopedSlips = records.slips.filter((item) => byId.has(item.conversationId))
  const orders = records.orders.filter((item) => admin || item.salesperson === user.id)
  const awaitingPayment = orders.filter(orderAwaitsPayment)
  const paid = orders.filter((item) => item.paymentStatus === 'paid')
  const reviews = scopedSlips.filter((item) => effectiveSlipStatus(item, now) === 'pending_approval')
    .sort((first, second) => lastSlipReviewStarted(first).localeCompare(lastSlipReviewStarted(second)))
  const attention = conversations.filter(needsConversationAttention)
    .sort((first, second) => Number(second.status === 'escalated') - Number(first.status === 'escalated') ||
      second.lastMessageAt.localeCompare(first.lastMessageAt))
  const recentOrders = [...orders].sort((first, second) => orderLastUpdated(second).localeCompare(orderLastUpdated(first)))
  const lowStock = admin ? records.products.filter((item) => item.status === 'low' || item.status === 'out')
    .sort((first, second) => availableStock(first) - availableStock(second)) : []

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now - (6 - index) * 86_400_000)
    return { key: dayKey.format(date), date: dayLabel.format(date), webchat: 0, whatsapp: 0 }
  })
  const dayMap = new Map(days.map((day) => [day.key, day]))
  for (const conversation of conversations) {
    const dates = new Set<string>()
    for (const message of records.messages[conversation.id] ?? []) {
      const timestamp = Date.parse(message.at)
      if (message.sender === 'customer' && Number.isFinite(timestamp)) dates.add(dayKey.format(timestamp))
    }
    dates.forEach((key) => { const day = dayMap.get(key); if (day) day[conversation.channel]++ })
  }

  const sentBySlip = new Map(scopedSlips.filter((item) => item.sentAt).map((item) => [item.id, item.conversationId]))
  const conversationsWithOrders = new Set<string>()
  const conversationsWithPayment = new Set<string>()
  for (const order of orders) {
    const id = sentBySlip.get(order.slipId)
    if (!id) continue
    conversationsWithOrders.add(id)
    if (order.paymentStatus === 'paid') conversationsWithPayment.add(id)
  }
  const funnel = [
    { label: 'Inquiries', count: conversations.length },
    { label: 'Slip prepared', count: new Set(scopedSlips.map((item) => item.conversationId)).size },
    { label: 'Slip sent', count: new Set(sentBySlip.values()).size },
    { label: 'Order placed', count: conversationsWithOrders.size },
    { label: 'Test payment confirmed', count: conversationsWithPayment.size },
  ]

  const activity = conversations.flatMap((conversation) =>
    (records.conversationActivity[conversation.id] ?? []).map((event) => ({ ...event, conversation })),
  ).sort((first, second) => second.at.localeCompare(first.at))

  return {
    admin, conversations, attention, reviews, recentOrders, lowStock, days, funnel, activity,
    activeCount: conversations.filter(isActiveConversation).length,
    escalatedCount: conversations.filter((item) => item.status === 'escalated').length,
    unpaidCount: awaitingPayment.length,
    expiredCount: awaitingPayment.filter((item) => checkoutStatus(item, now) === 'expired').length,
    dispatchCount: orders.filter(orderNeedsDispatch).length,
    orderCount: orders.length,
    paidOrderCount: paid.length,
    paidTotal: paid.reduce((total, item) => total + Math.round(item.total * 100), 0) / 100,
  }
}
