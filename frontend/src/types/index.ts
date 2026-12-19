export type Role = 'Admin' | 'Salesperson'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  channels: Array<'WhatsApp' | 'Website' | 'Both'>
  status: 'Active' | 'Invited' | 'Suspended'
  lastActive?: string
  canApproveSlips?: boolean
  sessionVersion?: number
  avatar?: string
}

export interface Product {
  id: string
  sku: string
  name: string
  brand: string
  category: string
  compatibility: string[]
  specifications?: Record<string, string>
  unit: 'piece' | 'carton'
  unitsPerCarton: number
  cost: number
  priceWholesale: number
  priceRetail: number
  stockQty: number
  reservedQty: number
  reorderPoint: number
  status: 'active' | 'low' | 'out' | 'discontinued'
  imageUrl: string
}

export interface SkuAlias {
  id: string
  alias: string
  sku: string
}

export interface StockMovement {
  id: string
  sku: string
  change: number
  balance: number
  reason: string
  sourceDocument: string
  user: string
  timestamp: string
}

export interface Conversation {
  id: string
  channel: 'whatsapp' | 'webchat'
  customerName: string
  customerPhone: string
  status: 'open' | 'needs_approval' | 'escalated' | 'resolved'
  assignedTo: string | null
  lastMessageAt: string
  unreadCount: number
  agentRunId: string | null
  aiActive: boolean
  staffControlled?: boolean
}

export interface AgentStep {
  tool: string
  args: any
  result: any
  durationMs: number
  status: 'ok' | 'blocked'
}

export interface AgentRun {
  id: string
  conversationId: string
  extracted: {
    itemType?: string
    brand?: string
    model?: string
    qty?: number
    color?: string
    budget?: number
  }
  matches: Array<{
    sku: string
    matchType: 'exact' | 'alias' | 'fuzzy'
    confidence: number
    stock: number
    price: number
  }>
  missingInfo: string[]
  clarificationsAsked: string[]
  steps: AgentStep[]
  decision: 'ask_clarification' | 'build_slip' | 'handoff'
  tokensUsed: number
  costPkr: number
  durationMs: number
  status: 'completed' | 'blocked' | 'handoff'
}

export interface SlipItem {
  sku: string
  description: string
  compatibility: string
  qty: number
  unitPrice: number
  amount: number
  unit?: Product['unit']
  piecesPerUnit?: number
}

export interface SlipReviewEvent {
  action: 'generated' | 'repriced' | 'changes_requested' | 'approved' | 'voided'
  at: string
  actor: string
  detail?: string
}

export interface Slip {
  id: string
  slipNo: string
  conversationId: string
  agentRunId: string | null
  customer: string
  status: 'draft' | 'pending_approval' | 'changes_requested' | 'sent' | 'accepted' | 'converted' | 'expired' | 'voided'
  createdAt: string
  validUntil: string
  items: SlipItem[]
  subtotal: number
  discount: number
  taxPct: number
  taxAmount: number
  shipping: number
  total: number
  amountInWords: string
  publicToken: string | null
  revision?: number
  reviewHistory?: SlipReviewEvent[]
  createdBy: string
  approvedBy: string | null
  sentAt: string | null
  confidence: number | null
}

export type MockPaymentScenario = 'success' | 'declined' | 'insufficient_funds' | 'timeout'
export type MockPaymentFailure = Exclude<MockPaymentScenario, 'success'> | 'checkout_unavailable'

export interface MockPaymentAttempt {
  id: string
  scenario: MockPaymentScenario
  amount: number
  status: 'pending' | 'failed' | 'verified'
  startedAt: string
  verifyAt: string
  resolveAt: string
  finishedAt?: string
  failure?: MockPaymentFailure
}

export type FulfillmentStage = 'pending' | 'packed' | 'dispatched' | 'delivered' | 'cancelled'

export interface FulfillmentEvent {
  stage: Exclude<FulfillmentStage, 'pending' | 'cancelled'>
  at: string
  by: string
}

export interface ShipmentDetails {
  courier: string
  trackingNo: string
}

export interface Order {
  id: string
  orderNo: string
  slipId: string
  customer: string
  items: SlipItem[]
  total: number
  paymentStatus: 'unpaid' | 'paid' | 'refunded'
  fulfillment: FulfillmentStage
  fulfillmentEvents?: FulfillmentEvent[]
  shipmentUpdatedAt?: string
  courier: string | null
  trackingNo: string | null
  checkoutToken: string | null
  checkoutExpiresAt: string
  previousCheckoutTokens?: string[]
  paymentAttempts?: MockPaymentAttempt[]
  inventoryHold?: { sku: string; pieces: number }[]
  trackingToken: string
  paymentReference?: string
  paidAt: string | null
  placedAt: string
  salesperson: string
}

export interface KpiCard {
  label: string
  value: string | number
  delta?: string
  trend?: number[]
}
