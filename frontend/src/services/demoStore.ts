import { useMemo, useSyncExternalStore } from 'react'
import { mockAliases, mockConversations, mockOrders, mockProducts, mockSlips, mockUsers } from './mockData'
import type { Conversation, MockPaymentAttempt, MockPaymentScenario, Order, Product, ShipmentDetails, SkuAlias, Slip, SlipReviewEvent, StockMovement, User } from '@/types'
import { catalogKey, categorySpecifications, stockStatus } from '@/lib/catalog'
import { canManageOrder, catalogWithOrderHolds, checkoutStatus, fulfillmentLabels, getSlipAccess, inventoryHold, nextCheckoutExpiry, nextOrderNumber, nextPaymentDeadline, shipmentError } from '@/lib/order-workflow'
import { latestMockPayment, mockPaymentScenarios, recordMockPayment } from '@/lib/mock-payment'
import { canApproveElectronicSlip, canHandleChannel, createDemoCredential, demoPasswordVerifier, normalizeStaffEmail,
  type DemoCredential, type EmployeeDetails } from '@/lib/staff-access'
import { moneyPKR } from '@/lib/utils'
import type { ProductDetails } from '@/lib/catalog'
import type { ProductSheetRow } from '@/lib/product-sheet'
import { checkSlipCatalog, effectiveSlipStatus, slipItemPack, slipLineAmount, slipReviewHistory, slipSubtotal } from '@/lib/electronic-slip'
import { inquiryReviewPrompt, inquiryStage, startWebInquiry, replyToWebInquiry, type WebInquiry } from '@/lib/web-inquiry'

export interface DemoMessage {
  id: string
  sender: 'customer' | 'staff' | 'assistant'
  text: string
  at: string
  author?: string
  link?: { href: string; label: string }
}

export interface ConversationEvent {
  id: string
  at: string
  actor: string
  source: 'staff' | 'assistant' | 'customer'
  label: string
  detail?: string
}

interface DemoState {
  employees: User[]
  employeeCredentials: Record<string, DemoCredential>
  conversations: Conversation[]
  slips: Slip[]
  orders: Order[]
  products: Product[]
  aliases: SkuAlias[]
  stockMovements: StockMovement[]
  webInquiries: Record<string, WebInquiry>
  conversationActivity: Record<string, ConversationEvent[]>
  messages: Record<string, DemoMessage[]>
}

const storageKey = 'tijaratflow.demo.v1'
const listeners = new Set<() => void>()
const initial: DemoState = {
  employees: mockUsers,
  employeeCredentials: {},
  conversations: mockConversations,
  slips: mockSlips,
  orders: mockOrders,
  products: mockProducts,
  aliases: mockAliases,
  stockMovements: [],
  webInquiries: {},
  conversationActivity: {},
  messages: {
    c1: [
      { id: 'm1', sender: 'customer', text: 'Assalam o alaikum, I need 25 iPhone 15 Pro clear covers please.', at: mockConversations[0].lastMessageAt },
      { id: 'm2', sender: 'assistant', text: 'Your Electronic Slip is ready for staff review. We will share it after approval.', at: mockConversations[0].lastMessageAt },
    ],
    c2: [
      { id: 'm3', sender: 'customer', text: 'Please send 5 Realme C11 earbuds.', at: mockConversations[1].lastMessageAt },
      { id: 'm4', sender: 'assistant', text: 'Your Electronic Slip was approved.', at: mockSlips[1].sentAt!,
        link: { href: '/s/' + mockSlips[1].publicToken, label: 'View Electronic Slip' } },
      { id: 'm5', sender: 'assistant', text: 'Your order is awaiting test payment.', at: mockOrders[0].placedAt,
        link: { href: '/checkout/' + mockOrders[0].checkoutToken, label: 'Open checkout' } },
    ],
    c3: [
      { id: 'm6', sender: 'customer', text: 'Do you have 10 Infinix X56 chargers?', at: mockConversations[2].lastMessageAt },
      { id: 'm7', sender: 'assistant', text: 'This model is out of stock. A staff member can help with your inquiry.', at: mockConversations[2].lastMessageAt },
    ],
  },
}

function readStorage(): DemoState | undefined {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return undefined
    const value = JSON.parse(raw) as DemoState
    if (!Array.isArray(value.slips) || !Array.isArray(value.orders) || !Array.isArray(value.conversations) || !value.messages) return undefined
    // Older demo sessions have order history but no saved catalog.
    return {
      ...value,
      employees: Array.isArray(value.employees) ? value.employees : initial.employees,
      employeeCredentials: value.employeeCredentials ?? initial.employeeCredentials,
      products: Array.isArray(value.products) ? value.products : initial.products,
      aliases: Array.isArray(value.aliases) ? value.aliases : initial.aliases,
      stockMovements: Array.isArray(value.stockMovements) ? value.stockMovements : initial.stockMovements,
      webInquiries: value.webInquiries ?? initial.webInquiries,
      conversationActivity: value.conversationActivity ?? initial.conversationActivity,
    }
  } catch {
    // The demo remains usable in this tab when browser storage is unavailable.
  }
}

let snapshot = readStorage() ?? initial
let memoryOnly = false
let expiryTimer: ReturnType<typeof setTimeout> | undefined

function checkDeadlines() {
  void settleMockPayments().catch(() => {
    // Refresh visible deadlines even if the browser temporarily cannot settle payments.
    snapshot = { ...current() }
    listeners.forEach((notify) => notify())
  })
}

function planDeadlines() {
  if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') return
  if (expiryTimer !== undefined) clearTimeout(expiryTimer)
  const now = Date.now()
  const slipDeadline = snapshot.slips.reduce((next, slip) => {
    const expiry = Date.parse(slip.validUntil)
    return expiry > now && ['draft', 'pending_approval', 'sent'].includes(slip.status) ? Math.min(next, expiry) : next
  }, Infinity)
  const deadline = Math.min(slipDeadline, nextCheckoutExpiry(snapshot.orders, now), nextPaymentDeadline(snapshot.orders, now))
  if (Number.isFinite(deadline)) {
    expiryTimer = setTimeout(checkDeadlines, Math.min(2_147_483_647, deadline - now + 5))
  }
}

let localWrites = Promise.resolve()

function serializeWrite<Args extends unknown[], Result>(write: (...args: Args) => Result) {
  return async (...args: Args) => {
    // Coordinate every writer because the browser stores the demo as a single snapshot.
    const locks = globalThis.navigator?.locks
    const task = () => write(...args)
    if (locks) return await locks.request(storageKey, task)
    const result = localWrites.then(task)
    localWrites = result.then(() => undefined, () => undefined)
    return await result
  }
}

function publish(next: DemoState) {
  snapshot = next
  planDeadlines()
  listeners.forEach((notify) => notify())
}

function commit(next: DemoState) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next))
    memoryOnly = false
  } catch {
    memoryOnly = true
  }
  publish(next)
}

function current() {
  return (!memoryOnly && readStorage()) || snapshot
}

if (typeof window !== 'undefined') {
  planDeadlines()
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) publish(readStorage() ?? initial)
  })
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkDeadlines()
    })
  }
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export function useDemoState() {
  const state = useSyncExternalStore(subscribe, () => snapshot)
  return useMemo(() => {
    const { employeeCredentials, ...data } = state
    return { ...data, products: catalogWithOrderHolds(data.products, data.orders) }
  }, [state])
}

export function useEmployees() {
  return useSyncExternalStore(subscribe, () => snapshot.employees)
}

function currentEmployee(state: DemoState, actor: User | null) {
  if (!actor) return null
  return state.employees.find((employee) => employee.id === actor.id && employee.status === 'Active' &&
    (employee.sessionVersion ?? 0) === (actor.sessionVersion ?? 0)) ?? null
}

const seedPasswords = new Map([['u1', 'admin123'], ['u2', 'sales123']])

export const signInEmployee = serializeWrite(async function signInEmployee(email: string, password: string) {
  const state = current()
  const employee = state.employees.find((item) => item.email === normalizeStaffEmail(email))
  if (!employee || typeof password !== 'string' || password.length > 128) return { error: 'Invalid email or password.' } as const
  const saved = state.employeeCredentials[employee.id]
  const matches = saved ? await demoPasswordVerifier(password, saved.salt) === saved.verifier : seedPasswords.get(employee.id) === password
  if (!matches) return { error: 'Invalid email or password.' } as const
  if (employee.status !== 'Active') return { error: 'This staff account is inactive. Contact your administrator.' } as const
  const signedIn = { ...employee, lastActive: new Date().toISOString() }
  const credentials = saved ? state.employeeCredentials : { ...state.employeeCredentials, [employee.id]: await createDemoCredential(password) }
  commit({ ...state, employeeCredentials: credentials, employees: state.employees.map((item) => item.id === employee.id ? signedIn : item) })
  return { user: signedIn } as const
})

function replaceEmployee(state: DemoState, employee: User, actor: User): DemoState {
  const previous = state.employees.some((item) => item.id === employee.id)
  let next: DemoState = { ...state, employees: previous
    ? state.employees.map((item) => item.id === employee.id ? employee : item) : [...state.employees, employee] }
  for (const conversation of state.conversations) {
    if (conversation.assignedTo !== employee.id || conversation.status === 'resolved' || canHandleChannel(employee, conversation.channel)) continue
    next = addActivity(replaceConversation(next, { ...conversation, assignedTo: null }), conversation.id, {
      source: 'staff', actor: actor.name, label: 'Assignment released after staff access changed',
    })
  }
  return next
}

function keepsActiveAdmin(state: DemoState, employee: User) {
  return (employee.role === 'Admin' && employee.status === 'Active') ||
    state.employees.some((item) => item.id !== employee.id && item.role === 'Admin' && item.status === 'Active')
}

export const saveEmployee = serializeWrite(async function saveEmployee(
  id: string | null, input: EmployeeDetails, password: string, user: User | null,
): Promise<string | null> {
  const state = current()
  const actor = currentEmployee(state, user)
  if (!isActiveAdmin(actor)) return 'Only an active Admin can manage employee accounts.'
  const previous = state.employees.find((employee) => employee.id === id)
  if (id && !previous) return 'This employee does not exist.'
  const name = input.name.trim()
  const email = normalizeStaffEmail(input.email)
  if (!name || name.length > 80) return 'Enter a name of 80 characters or fewer.'
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid work email.'
  if (state.employees.some((employee) => employee.id !== id && normalizeStaffEmail(employee.email) === email)) return 'An employee already uses that email.'
  if (input.role !== 'Admin' && input.role !== 'Salesperson') return 'Select a staff role.'
  if ((!previous || password) && (password.length < 8 || password.length > 128 || !password.trim())) return 'Use 8 to 128 characters for the demo password.'
  const channels: User['channels'] = input.role === 'Admin' ? ['WhatsApp', 'Website']
    : (['WhatsApp', 'Website'] as const).filter((channel) => input.channels.includes(channel) || input.channels.includes('Both'))
  const employee: User = {
    ...previous, id: previous?.id ?? crypto.randomUUID(), name, email, role: input.role, channels,
    status: previous?.status ?? 'Active', canApproveSlips: input.role === 'Salesperson' && input.canApproveSlips === true,
    sessionVersion: (previous?.sessionVersion ?? 0) + (previous && password ? 1 : 0),
  }
  if (!keepsActiveAdmin(state, employee)) return 'Keep at least one active Admin.'
  const credentials = password ? { ...state.employeeCredentials, [employee.id]: await createDemoCredential(password) } : state.employeeCredentials
  commit(replaceEmployee({ ...state, employeeCredentials: credentials }, employee, actor))
  return null
})

export const setEmployeeStatus = serializeWrite(function setEmployeeStatus(
  id: string, status: 'Active' | 'Suspended', user: User | null,
): string | null {
  const state = current()
  const actor = currentEmployee(state, user)
  if (!isActiveAdmin(actor)) return 'Only an active Admin can manage employee accounts.'
  const employee = state.employees.find((item) => item.id === id)
  if (!employee) return 'This employee does not exist.'
  if (status !== 'Active' && status !== 'Suspended') return 'Select a valid status.'
  if (employee.status === status) return null
  const updated = { ...employee, status, sessionVersion: (employee.sessionVersion ?? 0) + 1 }
  if (!keepsActiveAdmin(state, updated)) return 'Keep at least one active Admin.'
  commit(replaceEmployee(state, updated, actor))
  return null
})

export function isExpired(date: string) {
  return !(Date.parse(date) > Date.now())
}

export function canApproveSlip(user: User | null) {
  return canApproveElectronicSlip(user)
}

export function canShareSlip(slip: Slip) {
  const status = effectiveSlipStatus(slip)
  return Boolean(slip.approvedBy && slip.publicToken && (status === 'sent' || status === 'accepted' || status === 'converted'))
}

function addMessage(state: DemoState, conversationId: string, sender: DemoMessage['sender'], text: string, link?: DemoMessage['link'], author?: string) {
  const at = new Date().toISOString()
  return {
    ...state,
    conversations: state.conversations.map((conversation) =>
      conversation.id === conversationId
        ? { ...conversation, lastMessageAt: at, unreadCount: conversation.unreadCount + Number(sender === 'customer') }
        : conversation),
    messages: {
      ...state.messages,
      [conversationId]: [...(state.messages[conversationId] ?? []), { id: crypto.randomUUID(), sender, text, at, link, author }],
    },
  }
}

function addActivity(state: DemoState, id: string, event: Omit<ConversationEvent, 'id' | 'at'>): DemoState {
  return {
    ...state,
    conversationActivity: {
      ...state.conversationActivity,
      [id]: [...(state.conversationActivity[id] ?? []), {
        ...event, id: crypto.randomUUID(), at: new Date().toISOString(),
      }],
    },
  }
}

function replaceConversation(state: DemoState, conversation: Conversation): DemoState {
  return { ...state, conversations: state.conversations.map((item) => item.id === conversation.id ? conversation : item) }
}

export function canManageConversation(user: User | null, conversation: Conversation) {
  return user !== null && canHandleChannel(user, conversation.channel) && (user.role === 'Admin' || !conversation.assignedTo || conversation.assignedTo === user.id)
}

export function canReplyToConversation(user: User | null, conversation: Conversation) {
  return user !== null && canHandleChannel(user, conversation.channel) && (user.role === 'Admin' || conversation.assignedTo === user.id)
    && conversation.status !== 'resolved' && !conversation.aiActive
}

export const markConversationRead = serializeWrite(function markConversationRead(id: string, user: User | null) {
  const state = current()
  user = currentEmployee(state, user)
  const conversation = state.conversations.find((item) => item.id === id)
  if (user?.status !== 'Active' || !conversation?.unreadCount) return
  commit(replaceConversation(state, { ...conversation, unreadCount: 0 }))
})

export const assignConversation = serializeWrite(function assignConversation(id: string, assignee: string | null, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const conversation = state.conversations.find((item) => item.id === id)
  if (!user || !conversation || !canManageConversation(user, conversation)) return 'This conversation is managed by another staff member.'
  if (user.role !== 'Admin' && ((assignee !== null && assignee !== user.id) || (assignee === null && conversation.assignedTo !== user.id))) {
    return 'You can only claim an unassigned conversation or release your own assignment.'
  }
  const employee = state.employees.find((item) => item.id === assignee && canHandleChannel(item, conversation.channel))
  if (assignee && !employee) return 'Select an active employee assigned to this channel.'
  if (conversation.assignedTo === assignee) return null
  const next = replaceConversation(state, { ...conversation, assignedTo: assignee })
  commit(addActivity(next, id, { source: 'staff', actor: user.name, label: employee ? 'Assigned to ' + employee.name : 'Assignment released' }))
  return null
})

export type ConversationAction = 'takeover' | 'resume' | 'escalate' | 'resolve' | 'reopen'

export const updateConversation = serializeWrite(function updateConversation(id: string, action: ConversationAction, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const conversation = state.conversations.find((item) => item.id === id)
  if (!user || !conversation || !canManageConversation(user, conversation)) return 'This conversation is managed by another staff member.'
  if (action !== 'reopen' && conversation.status === 'resolved') return 'Reopen this conversation before making changes.'
  const updated = { ...conversation }
  let label: string
  let notice: string | undefined
  switch (action) {
    case 'takeover':
      if (conversation.staffControlled && conversation.assignedTo === user.id) return null
      updated.assignedTo = user.id
      updated.aiActive = false
      updated.staffControlled = true
      label = 'Staff took over'
      notice = user.name + ' from the sales team is handling this conversation.'
      break
    case 'resume': {
      const inquiry = state.webInquiries[id]
      if (!conversation.staffControlled || conversation.channel !== 'webchat' || inquiry?.status !== 'clarifying') {
        return 'There is no paused website clarification to resume.'
      }
      updated.staffControlled = false
      updated.aiActive = true
      updated.status = 'open'
      label = 'Assistant resumed'
      const lastQuestion = [...(state.messages[id] ?? [])].reverse().find((message) => message.sender === 'assistant' && !message.link && !message.author)
      notice = inquiry.prompt?.message ?? lastQuestion?.text ?? 'Please continue with the product details.'
      break
    }
    case 'escalate':
    case 'resolve': {
      const pendingSlip = state.slips.some((item) => item.conversationId === id && item.status === 'pending_approval')
      if (pendingSlip) return 'Review the pending Electronic Slip before changing this status.'
      if (action === 'escalate' && conversation.status === 'escalated') return null
      updated.status = action === 'resolve' ? 'resolved' : 'escalated'
      updated.aiActive = false
      updated.staffControlled = true
      label = action === 'resolve' ? 'Conversation resolved' : 'Escalated for staff follow-up'
      break
    }
    case 'reopen':
      if (conversation.status !== 'resolved') return 'Only resolved conversations can be reopened.'
      updated.status = 'open'
      updated.aiActive = false
      updated.staffControlled = true
      label = 'Conversation reopened for staff'
      break
  }
  let next = addActivity(replaceConversation(state, updated), id, { source: 'staff', actor: user.name, label })
  if (notice) next = addMessage(next, id, action === 'takeover' ? 'staff' : 'assistant', notice, undefined, action === 'takeover' ? user.name : undefined)
  commit(next)
  return null
})

export const replyFromStaff = serializeWrite(function replyFromStaff(id: string, text: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const conversation = state.conversations.find((item) => item.id === id)
  if (!user || !conversation || !canReplyToConversation(user, conversation)) return 'Claim or take over this conversation before replying.'
  if (!text.trim()) return 'Enter a reply.'
  commit(addMessage(state, id, 'staff', text.trim(), undefined, user.name))
  return null
})

export const submitWebInquiry = serializeWrite(function submitWebInquiry(conversationId: string | undefined, text: string) {
  const message = text.trim()
  if (!message) return
  const state = current()
  const existing = state.conversations.find((item) => item.id === conversationId && item.channel === 'webchat')
  const now = new Date()
  const conversation: Conversation = existing ?? {
    id: crypto.randomUUID(), channel: 'webchat', customerName: 'Ali Traders', customerPhone: '',
    status: 'open', assignedTo: null, lastMessageAt: now.toISOString(),
    unreadCount: 0, agentRunId: null, aiActive: true,
  }
  const opened = existing ? state : { ...state, conversations: [conversation, ...state.conversations] }
  let next = addMessage(opened, conversation.id, 'customer', message)
  if (conversation.status === 'resolved') {
    const received = next.conversations.find((item) => item.id === conversation.id)!
    next = addActivity(replaceConversation(next, { ...received, status: 'open', staffControlled: true, aiActive: false }),
      conversation.id, { source: 'customer', actor: 'Customer', label: 'New message reopened the conversation for staff' })
    commit(next)
    return conversation.id
  }
  if (conversation.staffControlled) {
    commit(next)
    return conversation.id
  }
  const previousInquiry = state.webInquiries[conversation.id]
  // Earlier demo conversations keep their original staff-only reply behavior.
  if (existing && !previousInquiry) {
    commit(next)
    return conversation.id
  }
  const catalog = { ...next, products: catalogWithOrderHolds(next.products, next.orders) }
  const response = previousInquiry ? replyToWebInquiry(previousInquiry, message, catalog) : startWebInquiry(message, catalog)
  const inquiry = response.inquiry
  const updated = { ...next, webInquiries: { ...next.webInquiries, [conversation.id]: inquiry } }
  if (inquiry.status === 'escalated' || inquiry.status === 'closed') {
    updated.conversations = updated.conversations.map((item) => item.id === conversation.id
      ? { ...item, status: inquiry.status === 'closed' ? 'resolved' : 'escalated', aiActive: false } : item)
  }
  if (response.slipItems) {
    const previous = updated.slips.find((item) => item.id === previousInquiry?.slipId && item.status === 'changes_requested')
    const slipId = previous?.id ?? crypto.randomUUID()
    const total = slipSubtotal(response.slipItems)
    const revision = previous ? (previous.revision ?? 1) + 1 : 1
    const at = now.toISOString()
    const sequence = String(123 + next.slips.length).padStart(6, '0')
    const slip: Slip = {
      id: slipId, slipNo: previous?.slipNo ?? 'TF-ES-' + now.getFullYear() + '-' + sequence, conversationId: conversation.id,
      agentRunId: null, customer: conversation.customerName, status: 'pending_approval', createdAt: previous?.createdAt ?? at,
      validUntil: new Date(now.getTime() + 7 * 86_400_000).toISOString(), items: response.slipItems,
      subtotal: total, discount: 0, taxPct: 0, taxAmount: 0, shipping: 0, total, amountInWords: '',
      publicToken: null, createdBy: 'web-demo', approvedBy: null, sentAt: null, confidence: null, revision,
      reviewHistory: [...(previous ? slipReviewHistory(previous) : []),
        { action: 'generated', actor: 'Demo catalog', at, detail: 'Revision ' + revision + ' · Customer confirmed the items and quantities.' }],
    }
    inquiry.slipId = slipId
    updated.slips = previous ? updated.slips.map((item) => item.id === slipId ? slip : item) : [...updated.slips, slip]
    updated.conversations = updated.conversations.map((item) => item.id === conversation.id
      ? { ...item, status: 'needs_approval', aiActive: false } : item)
  }
  let completed = updated
  if (response.message) {
    const label = inquiry.prompt ? inquiryStage[inquiry.prompt.type]
      : inquiry.status === 'awaiting_approval' ? 'Electronic Slip sent to staff for review'
      : inquiry.status === 'closed' ? 'Inquiry closed' : 'Customer requested staff follow-up'
    completed = addActivity(addMessage(updated, conversation.id, 'assistant', response.message), conversation.id, {
      source: 'assistant', actor: 'Demo assistant', label, detail: response.message,
    })
  }
  commit(completed)
  return conversation.id
})

function reviewSlip(state: DemoState, slip: Slip, action: SlipReviewEvent['action'], user: User, detail?: string) {
  const previousApprover = state.employees.find((item) => item.id === slip.approvedBy)?.name
  return [...slipReviewHistory(slip, previousApprover), {
    action, actor: user.name, at: new Date().toISOString(), detail,
  }]
}

function saveSlip(state: DemoState, slip: Slip): DemoState {
  return { ...state, slips: state.slips.map((item) => item.id === slip.id ? slip : item) }
}

export const approveSlip = serializeWrite(function approveSlip(id: string, user: User | null) {
  const state = current()
  user = currentEmployee(state, user)
  const slip = state.slips.find((item) => item.id === id)
  if (!user || !canApproveSlip(user) || !slip || effectiveSlipStatus(slip) !== 'pending_approval' ||
      checkSlipCatalog(slip, catalogWithOrderHolds(state.products, state.orders)).length || !state.conversations.some((item) => item.id === slip.conversationId)) return false
  const approved: Slip = {
    ...slip, status: 'sent', approvedBy: user.id, sentAt: new Date().toISOString(),
    publicToken: crypto.randomUUID(), reviewHistory: reviewSlip(state, slip, 'approved', user),
  }
  const next = saveSlip({
    ...state,
    conversations: state.conversations.map((item) => item.id === slip.conversationId ? { ...item, status: 'open' } : item),
  }, approved)
  commit(addActivity(addMessage(next, slip.conversationId, 'assistant', 'Your Electronic Slip was approved and is ready to review.', {
    href: '/s/' + approved.publicToken, label: 'Review Electronic Slip',
  }), slip.conversationId, { source: 'staff', actor: user.name, label: 'Approved and shared ' + slip.slipNo }))
  return true
})

export const refreshSlipPricing = serializeWrite(function refreshSlipPricing(id: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const slip = state.slips.find((item) => item.id === id)
  if (!user || !canApproveSlip(user) || !slip || effectiveSlipStatus(slip) !== 'pending_approval') return 'This draft cannot be updated.'
  const issues = checkSlipCatalog(slip, catalogWithOrderHolds(state.products, state.orders))
  if (!issues.length || issues.some((issue) => issue.kind !== 'price')) return 'The draft needs review before its prices can be refreshed.'
  if (slip.discount || slip.taxAmount || slip.taxPct || slip.shipping) return 'Return this draft for correction to review its existing price adjustments.'
  const items = slip.items.map((item) => {
    const unitPrice = state.products.find((product) => product.sku === item.sku)!.priceWholesale
    return { ...item, unitPrice, amount: slipLineAmount(item.qty, unitPrice) }
  })
  const total = slipSubtotal(items)
  const revision = (slip.revision ?? 1) + 1
  const updated = saveSlip(state, { ...slip, items, subtotal: total, total, revision,
    reviewHistory: reviewSlip(state, slip, 'repriced', user, 'Revision ' + revision + ' · Total changed from ' + moneyPKR(slip.total) + ' to ' + moneyPKR(total) + '. Quantities stayed the same.'),
  })
  commit(addActivity(updated, slip.conversationId, { source: 'staff', actor: user.name, label: 'Refreshed draft prices for ' + slip.slipNo }))
  return null
})

export const requestSlipChanges = serializeWrite(function requestSlipChanges(id: string, reason: string, user: User | null, customerNote: string = ''): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const slip = state.slips.find((item) => item.id === id)
  if (!user || !canApproveSlip(user) || !slip || !['draft', 'pending_approval'].includes(slip.status)) return 'This draft cannot be returned.'
  if (!reason.trim()) return 'Enter a reason for returning this draft.'
  const conversation = state.conversations.find((item) => item.id === slip.conversationId)
  if (!conversation) return 'The source conversation is unavailable.'
  const canReviseInChat = conversation.channel === 'webchat'
  const instructions = canReviseInChat
    ? 'Staff returned this inquiry for another review. Check the items and quantities, make any needed changes, then confirm again.'
    : 'Staff is reviewing the items on your Electronic Slip and will follow up here.'
  const customerMessage = customerNote.trim() ? instructions + '\n\n' + customerNote.trim() : instructions
  const updated = saveSlip(state, { ...slip, status: 'changes_requested', publicToken: null,
    reviewHistory: reviewSlip(state, slip, 'changes_requested', user, reason.trim()),
  })
  const next = replaceConversation(updated, {
    ...conversation, status: canReviseInChat ? 'open' : 'escalated',
    aiActive: canReviseInChat && !conversation.staffControlled,
  })
  if (canReviseInChat) {
    const previous = state.webInquiries[conversation.id]
    const lines = previous?.lines ?? slip.items.map((item) => ({
      label: item.description, sku: item.sku, requested: item.qty, unit: slipItemPack(item).unit, criteria: {},
    }))
    next.webInquiries = { ...next.webInquiries, [conversation.id]: {
      lines, status: 'clarifying', slipId: slip.id, prompt: { ...inquiryReviewPrompt(), message: customerMessage },
    } }
  }
  commit(addActivity(addMessage(next, conversation.id, 'assistant', customerMessage), conversation.id, {
    source: 'staff', actor: user.name, label: 'Requested changes to ' + slip.slipNo, detail: reason.trim(),
  }))
  return null
})

export const voidSlip = serializeWrite(function voidSlip(id: string, user: User | null, reason: string) {
  const state = current()
  user = currentEmployee(state, user)
  const slip = state.slips.find((item) => item.id === id)
  if (!user || !canApproveSlip(user) || !reason.trim() || !slip ||
      !['draft', 'pending_approval', 'changes_requested', 'sent'].includes(slip.status)) return false
  const next = saveSlip(state, { ...slip, status: 'voided', publicToken: slip.status === 'sent' ? slip.publicToken : null,
    reviewHistory: reviewSlip(state, slip, 'voided', user, reason.trim()),
  })
  const conversation = next.conversations.find((item) => item.id === slip.conversationId)
  const inquiry = next.webInquiries[slip.conversationId]
  if (inquiry?.slipId === id) {
    next.webInquiries = { ...next.webInquiries, [slip.conversationId]: { ...inquiry, status: 'closed', prompt: null } }
  }
  const updated = conversation && conversation.status === 'needs_approval'
    ? replaceConversation(next, { ...conversation, status: 'open' })
    : next
  const shouldNotify = slip.status !== 'draft'
  commit(addActivity(shouldNotify
    ? addMessage(updated, slip.conversationId, 'assistant', 'This Electronic Slip is no longer available. Contact staff if you need a new one.')
    : updated,
  slip.conversationId, { source: 'staff', actor: user.name, label: 'Voided ' + slip.slipNo, detail: reason.trim() },
  ))
  return true
})

export type AcceptanceResult =
  | { state: 'accepted'; order: Order }
  | { state: 'invalid' | 'expired' | 'voided' | 'order_unavailable' | 'needs_review' }

export const acceptSlip = serializeWrite(function acceptSlip(token: string): AcceptanceResult {
  const state = current()
  const now = new Date()
  const access = getSlipAccess(token, state.slips, state.orders, now.getTime())
  if (access.state !== 'ready') return access.state === 'accepted'
    ? { state: 'accepted', order: access.order } : { state: access.state }
  const slip = access.slip
  const catalog = catalogWithOrderHolds(state.products, state.orders, now.getTime())
  if (checkSlipCatalog(slip, catalog).some((issue) => issue.kind !== 'price')) return { state: 'needs_review' }
  if (!state.conversations.some((item) => item.id === slip.conversationId)) return { state: 'order_unavailable' }

  const order: Order = {
    id: 'order-' + slip.id,
    orderNo: nextOrderNumber(state.orders, now),
    slipId: slip.id,
    customer: slip.customer,
    items: slip.items.map((item) => ({ ...item })),
    total: slip.total,
    paymentStatus: 'unpaid',
    fulfillment: 'pending',
    courier: null,
    trackingNo: null,
    checkoutToken: crypto.randomUUID(),
    checkoutExpiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
    inventoryHold: inventoryHold(slip.items),
    trackingToken: crypto.randomUUID(),
    paidAt: null,
    placedAt: now.toISOString(),
    salesperson: state.conversations.find((item) => item.id === slip.conversationId)?.assignedTo ?? slip.approvedBy!,
  }
  const next: DemoState = {
    ...state,
    slips: state.slips.map((item) => item.id === slip.id ? { ...item, status: 'accepted' } : item),
    orders: [...state.orders, order],
  }
  commit(addActivity(addMessage(next, slip.conversationId, 'assistant', order.orderNo + ' is awaiting test payment.', {
    href: '/checkout/' + order.checkoutToken, label: 'Open checkout',
  }), slip.conversationId, { source: 'customer', actor: 'Customer', label: 'Accepted ' + slip.slipNo + ' · Order ' + order.orderNo }))
  return { state: 'accepted', order }
})

function approvedOrderSlip(state: DemoState, order: Order) {
  return state.slips.find((slip) => slip.id === order.slipId && slip.approvedBy && slip.total === order.total &&
    ['sent', 'accepted', 'converted'].includes(slip.status))
}

export const startMockPayment = serializeWrite(function startMockPayment(token: string, scenario: MockPaymentScenario) {
  const state = current()
  const order = state.orders.find((item) => item.checkoutToken === token)
  const now = Date.now()
  if (!order || checkoutStatus(order, now) !== 'pending' || !approvedOrderSlip(state, order) ||
      !Object.prototype.hasOwnProperty.call(mockPaymentScenarios, scenario)) return false
  if (latestMockPayment(order)?.status === 'pending') return true

  const attempt: MockPaymentAttempt = {
    id: crypto.randomUUID(), status: 'pending', scenario, amount: order.total,
    startedAt: new Date(now).toISOString(), verifyAt: new Date(now + 750).toISOString(),
    resolveAt: new Date(now + (scenario === 'timeout' ? 3600 : 2300)).toISOString(),
  }
  const updated = recordMockPayment(order, attempt)
  commit({ ...state, orders: state.orders.map((item) => item.id === order.id ? updated : item) })
  return true
})

export const settleMockPayments = serializeWrite(function settleMockPayments() {
  let state = current()
  const now = Date.now()
  const finishedAt = new Date(now).toISOString()
  let finished = 0
  for (const order of state.orders) {
    const attempt = latestMockPayment(order)
    if (attempt?.status !== 'pending') continue
    const available = checkoutStatus(order, now) === 'pending'
    if (available && Date.parse(attempt.resolveAt) > now) continue
    const slip = approvedOrderSlip(state, order)
    const failure = !available || !slip || attempt.amount !== order.total ? 'checkout_unavailable'
      : attempt.scenario === 'success' ? undefined : attempt.scenario
    const updated = recordMockPayment(order, { ...attempt, status: failure ? 'failed' : 'verified', finishedAt, failure })
    const paid: Order = failure ? updated : {
      ...updated, paymentStatus: 'paid', paidAt: finishedAt,
      paymentReference: 'TEST-' + attempt.id.slice(0, 8).toUpperCase(),
    }
    state = { ...state, orders: state.orders.map((item) => item.id === order.id ? paid : item) }
    if (!failure && slip) {
      state = addActivity(addMessage(state, slip.conversationId, 'assistant', 'Test payment confirmed for ' + order.orderNo + '.', {
        href: '/track/' + order.trackingToken, label: 'Track order',
      }), slip.conversationId, { source: 'assistant', actor: 'Mock payment gateway', label: 'Verified test payment for ' + order.orderNo })
    }
    finished++
  }
  if (finished) commit(state)
  else publish({ ...state })
  return finished
})

export const renewCheckoutLink = serializeWrite(function renewCheckoutLink(id: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const order = state.orders.find((item) => item.id === id)
  if (!order || !canManageOrder(user, order)) return 'You cannot renew checkout for this order.'
  if (checkoutStatus(order) !== 'expired' || order.fulfillment !== 'pending') return 'Only an expired, unpaid checkout can be renewed.'
  const slip = approvedOrderSlip(state, order)
  if (!slip) return 'The approved Electronic Slip is unavailable.'
  const catalog = catalogWithOrderHolds(state.products, state.orders)
  if (checkSlipCatalog(slip, catalog).some((issue) => issue.kind !== 'price')) {
    return 'The approved stock or selling unit is no longer available. Review the order before renewing checkout.'
  }
  const now = Date.now()
  const previous = latestMockPayment(order)
  const closed = previous?.status === 'pending' ? recordMockPayment(order, {
    ...previous, status: 'failed', finishedAt: new Date(now).toISOString(), failure: 'checkout_unavailable',
  }) : order
  const checkoutToken = crypto.randomUUID()
  const renewed: Order = {
    ...closed, checkoutToken, checkoutExpiresAt: new Date(now + 86_400_000).toISOString(),
    previousCheckoutTokens: [...(order.previousCheckoutTokens ?? []), ...(order.checkoutToken ? [order.checkoutToken] : [])],
    inventoryHold: inventoryHold(order.items),
  }
  const updated = { ...state, orders: state.orders.map((item) => item.id === order.id ? renewed : item) }
  commit(addActivity(addMessage(updated, slip.conversationId, 'assistant', 'A new checkout link is ready for ' + order.orderNo + '.', {
    href: '/checkout/' + checkoutToken, label: 'Open renewed checkout',
  }), slip.conversationId, { source: 'staff', actor: user.name, label: 'Renewed checkout for ' + order.orderNo }))
  return null
})

const nextFulfillment = { pending: 'packed', packed: 'dispatched', dispatched: 'delivered' } as const

export const advanceFulfillment = serializeWrite(function advanceFulfillment(
  id: string, expected: Order['fulfillment'], user: User | null, shipment?: ShipmentDetails,
) {
  const state = current()
  user = currentEmployee(state, user)
  const order = state.orders.find((item) => item.id === id)
  if (!order || !canManageOrder(user, order)) return false
  if (order.paymentStatus !== 'paid' || order.fulfillment !== expected || expected === 'cancelled' || expected === 'delivered') return false
  if (shipment && (expected !== 'packed' || shipmentError(shipment))) return false

  const stage = nextFulfillment[expected]
  const at = new Date().toISOString()
  const advanced: Order = {
    ...order, fulfillment: stage,
    fulfillmentEvents: [...(order.fulfillmentEvents ?? []), { stage, at, by: user.id }],
    ...(shipment ? { courier: shipment.courier.trim() || null, trackingNo: shipment.trackingNo.trim() || null, shipmentUpdatedAt: at } : {}),
  }
  let updated: DemoState = { ...state, orders: state.orders.map((item) => item.id === id ? advanced : item) }
  if (stage === 'dispatched' && order.inventoryHold?.length) {
    const catalog = catalogWithOrderHolds(state.products, state.orders)
    if (order.inventoryHold.some(({ sku }) => {
      const product = catalog.find((item) => item.sku === sku)
      return !product || product.stockQty < product.reservedQty
    })) return false
    const dispatched = new Map(order.inventoryHold.map(({ sku, pieces }) => [sku, pieces]))
    updated.products = state.products.map((product) => {
      const pieces = dispatched.get(product.sku)
      if (!pieces) return product
      const remaining = { ...product, stockQty: product.stockQty - pieces }
      updated.stockMovements = [stockMovement(remaining, -pieces, 'Order dispatched', order.orderNo, user), ...updated.stockMovements]
      return { ...remaining, status: stockStatus(remaining) }
    })
  }

  const slip = state.slips.find((item) => item.id === order.slipId)
  if (slip) {
    updated = addActivity(updated, slip.conversationId, {
      source: 'staff', actor: user.name, label: fulfillmentLabels[stage] + ' · ' + order.orderNo,
    })
    if (stage === 'dispatched' || stage === 'delivered') {
      updated = addMessage(updated, slip.conversationId, 'assistant', order.orderNo + ' was marked ' + stage + '.', {
        href: '/track/' + order.trackingToken, label: 'Track order',
      })
    }
  }
  commit(updated)
  return true
})

export const updateShipmentDetails = serializeWrite(function updateShipmentDetails(
  id: string, shipment: ShipmentDetails, user: User | null,
): string | null {
  const state = current()
  user = currentEmployee(state, user)
  const order = state.orders.find((item) => item.id === id)
  if (!order || !canManageOrder(user, order)) return 'You cannot update this order’s shipment details.'
  if (order.paymentStatus !== 'paid' || !['dispatched', 'delivered'].includes(order.fulfillment)) {
    return 'Record dispatch before updating shipment details.'
  }
  const error = shipmentError(shipment)
  if (error) return error
  const courier = shipment.courier.trim() || null
  const trackingNo = shipment.trackingNo.trim() || null
  if (courier === order.courier && trackingNo === order.trackingNo) return null
  const updated: Order = { ...order, courier, trackingNo, shipmentUpdatedAt: new Date().toISOString() }
  const next = { ...state, orders: state.orders.map((item) => item.id === id ? updated : item) }
  const slip = state.slips.find((item) => item.id === order.slipId)
  commit(slip ? addActivity(next, slip.conversationId, {
    source: 'staff', actor: user.name, label: 'Updated shipment details for ' + order.orderNo,
  }) : next)
  return null
})

function isActiveAdmin(user: User | null): user is User {
  return user?.role === 'Admin' && user.status === 'Active'
}

function inventoryCount(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

function stockMovement(product: Product, change: number, reason: string, source: string, user: User): StockMovement {
  return {
    id: crypto.randomUUID(), sku: product.sku, change, balance: product.stockQty,
    reason, sourceDocument: source, user: user.name, timestamp: new Date().toISOString(),
  }
}

function prepareProduct(
  state: Pick<DemoState, 'products' | 'aliases'>, existing: Product | undefined,
  details: ProductDetails, openingStock: number,
): Product | string {
  const sku = existing?.sku ?? details.sku.trim().toUpperCase()
  const name = details.name.trim()
  const brand = details.brand.trim()
  const category = details.category.trim()
  if (!name || !brand || !category || !/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(sku)) {
    return 'Enter a name, brand, category and valid SKU. SKUs use up to 40 letters, digits, dots, hyphens or underscores.'
  }
  if (state.products.some((product) => product.id !== existing?.id && catalogKey(product.sku) === catalogKey(sku))) return 'That SKU is already in use.'
  if (state.aliases.some((alias) => alias.sku !== sku && [catalogKey(sku), catalogKey(name)].includes(catalogKey(alias.alias)))) {
    return 'This SKU or product name conflicts with an alias for another product.'
  }
  if (!Number.isFinite(details.priceWholesale) || details.priceWholesale < 0) return 'Enter a valid wholesale price of zero or more.'
  if (!inventoryCount(details.reorderPoint) || !inventoryCount(openingStock)) return 'Stock and reorder point must be whole numbers of zero or more.'
  if (details.unit !== 'piece' && details.unit !== 'carton') return 'Choose a selling unit.'
  if (details.unit === 'carton' && (!inventoryCount(details.unitsPerCarton) || details.unitsPerCarton < 1)) return 'Enter at least one piece per carton.'
  const fields = Object.prototype.hasOwnProperty.call(categorySpecifications, category) ? categorySpecifications[category] : []
  const specifications = Object.fromEntries(fields
    .map((field) => [field, details.specifications[field]?.trim() ?? ''])
    .filter(([, value]) => value))
  const product: Product = {
    id: existing?.id ?? crypto.randomUUID(), sku, name, brand, category,
    compatibility: Array.from(new Set(details.compatibility.map((item) => item.trim()).filter(Boolean))),
    specifications, unit: details.unit, unitsPerCarton: details.unit === 'carton' ? details.unitsPerCarton : 1,
    priceWholesale: details.priceWholesale, reorderPoint: details.reorderPoint,
    cost: existing?.cost ?? 0, priceRetail: existing?.priceRetail ?? details.priceWholesale,
    stockQty: existing?.stockQty ?? openingStock, reservedQty: existing?.reservedQty ?? 0,
    status: existing?.status ?? 'active', imageUrl: existing?.imageUrl ?? '',
  }
  product.status = stockStatus(product)
  return product
}

// A null result means the catalog change was saved. Otherwise return a form error.
export const saveProduct = serializeWrite(function saveProduct(id: string | null, details: ProductDetails, openingStock: number, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  if (!isActiveAdmin(user)) return 'Only an active Admin can manage products.'
  const existing = state.products.find((product) => product.id === id)
  if (id && !existing) return 'This product is no longer available.'
  const product = prepareProduct(state, existing, details, openingStock)
  if (typeof product === 'string') return product
  commit({
    ...state,
    products: existing ? state.products.map((item) => item.id === product.id ? product : item) : [...state.products, product],
    stockMovements: !existing && openingStock > 0
      ? [stockMovement(product, openingStock, 'Opening stock', '', user), ...state.stockMovements]
      : state.stockMovements,
  })
  return null
})

export const importProducts = serializeWrite(function importProducts(rows: ProductSheetRow[], filename: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  if (!isActiveAdmin(user)) return 'Only an active Admin can import products.'
  if (!rows.length) return 'The sheet has no products to import.'

  const products = [...state.products]
  const stockMovements: StockMovement[] = []
  const catalog = { products, aliases: state.aliases }
  for (const { rowNumber, details, openingStock } of rows) {
    const product = prepareProduct(catalog, undefined, details, openingStock)
    if (typeof product === 'string') return 'Row ' + rowNumber + ' (' + details.sku + '): ' + product
    products.push(product)
    if (openingStock > 0) {
      stockMovements.push(stockMovement(product, openingStock, 'Opening stock', filename.slice(0, 100), user))
    }
  }

  commit({ ...state, products, stockMovements: [...stockMovements, ...state.stockMovements] })
  return null
})

export const setProductDiscontinued = serializeWrite(function setProductDiscontinued(id: string, discontinued: boolean, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  if (!isActiveAdmin(user)) return 'Only an active Admin can manage products.'
  const product = state.products.find((item) => item.id === id)
  if (!product) return 'This product is no longer available.'
  const updated: Product = { ...product, status: discontinued ? 'discontinued' : 'active' }
  updated.status = stockStatus(updated)
  commit({ ...state, products: state.products.map((item) => item.id === id ? updated : item) })
  return null
})

export const adjustInventory = serializeWrite(function adjustInventory(id: string, change: number, reason: string, source: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  if (!isActiveAdmin(user)) return 'Only an active Admin can adjust inventory.'
  const product = state.products.find((item) => item.id === id)
  if (!product) return 'This product is no longer available.'
  if (!Number.isSafeInteger(change) || change === 0 || !reason.trim()) return 'Enter a positive whole quantity and a reason.'
  const stockQty = product.stockQty + change
  const available = catalogWithOrderHolds([product], state.orders)[0]
  if (!inventoryCount(stockQty) || stockQty < available.reservedQty) return 'The adjustment would use reserved stock or leave an invalid balance.'
  const updated = { ...product, stockQty }
  updated.status = stockStatus(updated)
  commit({
    ...state,
    products: state.products.map((item) => item.id === id ? updated : item),
    stockMovements: [stockMovement(updated, change, reason.trim(), source.trim(), user), ...state.stockMovements],
  })
  return null
})

export const saveSkuAlias = serializeWrite(function saveSkuAlias(id: string | null, phrase: string, sku: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  if (!isActiveAdmin(user)) return 'Only an active Admin can manage aliases.'
  const alias = phrase.trim().replace(/\s+/g, ' ')
  const key = catalogKey(alias)
  if (!key) return 'Enter a customer phrase.'
  if (!state.products.some((product) => product.sku === sku && product.status !== 'discontinued')) return 'Select a product that is still in the catalog.'
  if (id && !state.aliases.some((item) => item.id === id)) return 'This alias is no longer available.'
  if (state.aliases.some((item) => item.id !== id && catalogKey(item.alias) === key)) return 'That phrase already belongs to an alias.'
  if (state.products.some((product) => product.sku !== sku && [catalogKey(product.sku), catalogKey(product.name)].includes(key))) {
    return 'That phrase is already the SKU or name of another product.'
  }
  const saved: SkuAlias = { id: id ?? crypto.randomUUID(), alias, sku }
  commit({ ...state, aliases: id ? state.aliases.map((item) => item.id === id ? saved : item) : [...state.aliases, saved] })
  return null
})

export const removeSkuAlias = serializeWrite(function removeSkuAlias(id: string, user: User | null): string | null {
  const state = current()
  user = currentEmployee(state, user)
  if (!isActiveAdmin(user)) return 'Only an active Admin can manage aliases.'
  commit({ ...state, aliases: state.aliases.filter((item) => item.id !== id) })
  return null
})
