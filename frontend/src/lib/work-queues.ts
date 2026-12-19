import type { Conversation, Order } from '@/types'

export const channelLabel = { whatsapp: 'WhatsApp', webchat: 'Website chat' } as const

export function isActiveConversation(conversation: Conversation) {
  return conversation.status !== 'resolved'
}

export function needsConversationAttention(conversation: Conversation) {
  return isActiveConversation(conversation) &&
    (conversation.status === 'escalated' || conversation.unreadCount > 0 || conversation.staffControlled === true)
}

export function orderAwaitsPayment(order: Order) {
  return order.paymentStatus === 'unpaid' && order.fulfillment !== 'cancelled'
}

export function orderNeedsDispatch(order: Order) {
  return order.paymentStatus === 'paid' && (order.fulfillment === 'pending' || order.fulfillment === 'packed')
}
