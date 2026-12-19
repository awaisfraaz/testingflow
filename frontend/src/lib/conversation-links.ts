import { checkoutStatus, getSlipAccess } from './order-workflow'
import type { DemoMessage } from '@/services/demoStore'
import type { Order, Slip } from '@/types'

export interface ConversationLink {
  label: string
  href?: string
}

export function conversationLinks(messages: DemoMessage[], slips: Slip[], orders: Order[]): Map<string, ConversationLink> {
  const links = new Map<string, ConversationLink>()
  const trackingShown = new Set<string>()

  for (const message of [...messages].reverse()) {
    if (!message.link) continue
    const { href, label } = message.link
    const [root, route, token, extra] = href.split('/')
    if (root || !token || extra !== undefined) continue
    if (route === 's') {
      const access = getSlipAccess(token, slips, orders)
      if (access.state === 'ready') links.set(message.id, { href, label })
      else if (access.state === 'accepted') links.set(message.id, { href, label: 'View accepted order' })
      else links.set(message.id, { label: access.state === 'expired' ? 'Electronic Slip expired'
        : access.state === 'voided' ? 'Electronic Slip withdrawn' : 'Electronic Slip unavailable' })
    } else if (route === 'checkout') {
      const order = orders.find((item) => item.checkoutToken === token)
      if (order) {
        const status = checkoutStatus(order)
        if (status === 'pending') links.set(message.id, { href, label })
        else if (status === 'paid') links.set(message.id, { href, label: 'View test payment receipt' })
        else links.set(message.id, { label: status === 'expired' ? 'Checkout link expired' : 'Checkout unavailable' })
      } else {
        const replaced = orders.some((item) => item.previousCheckoutTokens?.includes(token))
        links.set(message.id, { label: replaced ? 'Checkout link replaced' : 'Checkout unavailable' })
      }
    } else if (route === 'track' && !trackingShown.has(href)) {
      trackingShown.add(href)
      links.set(message.id, orders.some((item) => item.trackingToken === token) ? { href, label } : { label: 'Tracking unavailable' })
    }
  }

  return links
}
