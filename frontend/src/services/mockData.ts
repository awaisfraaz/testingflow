import type { Product, Conversation, Slip, Order, User, AgentRun, SkuAlias } from '@/types'

export const mockUsers: User[] = [
  {
    id: 'u1', name: 'Awais Fraaz', email: 'admin@tijaratflow.com', role: 'Admin',
    channels: ['WhatsApp', 'Website'], status: 'Active',
  },
  {
    id: 'u2', name: 'Areeba Tahir', email: 'salesperson@tijaratflow.com', role: 'Salesperson',
    channels: ['WhatsApp', 'Website'], status: 'Active', canApproveSlips: true,
  },
]

export const mockProducts: Product[] = [
  {
    id: 'p1', sku: 'MA-APL-15P-CLR', name: 'Clear Case iPhone 15 Pro', brand: 'Apple',
    category: 'Cases', compatibility: ['iPhone 15 Pro'], specifications: { 'Phone model': 'iPhone 15 Pro', Colour: 'Clear' }, unit: 'piece', unitsPerCarton: 50,
    cost: 450, priceWholesale: 850, priceRetail: 1200, stockQty: 124, reservedQty: 12,
    reorderPoint: 30, status: 'active', imageUrl: 'https://api.dicebear.com/7.x/notionists/svg?seed=iPhone15Case',
  },
  {
    id: 'p2', sku: 'MA-SAM-S23-STRAP', name: 'Samsung S23 Leather Strap', brand: 'Samsung',
    category: 'Straps', compatibility: ['Samsung Galaxy S23'], specifications: { Material: 'Leather' }, unit: 'piece', unitsPerCarton: 30,
    cost: 600, priceWholesale: 1100, priceRetail: 1600, stockQty: 8, reservedQty: 0,
    reorderPoint: 20, status: 'low', imageUrl: 'https://api.dicebear.com/7.x/notionists/svg?seed=S23Strap',
  },
  {
    id: 'p3', sku: 'MA-INF-X56-CHRG', name: 'Infinix X56 33W Charger', brand: 'Infinix',
    category: 'Chargers', compatibility: ['Infinix X56', 'Infinix Hot 30'], unit: 'piece',
    unitsPerCarton: 40, cost: 950, priceWholesale: 1400, priceRetail: 2100, stockQty: 0,
    reservedQty: 0, reorderPoint: 15, status: 'out', imageUrl: 'https://api.dicebear.com/7.x/notionists/svg?seed=X56Charger',
  },
  {
    id: 'p4', sku: 'MA-XIA-NOTE12-CVR', name: 'Xiaomi Redmi Note 12 Cover', brand: 'Xiaomi',
    category: 'Cases', compatibility: ['Xiaomi Redmi Note 12'], unit: 'piece', unitsPerCarton: 60,
    cost: 520, priceWholesale: 980, priceRetail: 1450, stockQty: 205, reservedQty: 45,
    reorderPoint: 40, status: 'active', imageUrl: 'https://api.dicebear.com/7.x/notionists/svg?seed=Note12Cover',
  },
  {
    id: 'p5', sku: 'MA-REAL-C11-BUDS', name: 'Realme C11 TWS Earbuds', brand: 'Realme',
    category: 'Earbuds', compatibility: ['Universal'], unit: 'piece', unitsPerCarton: 100,
    cost: 1800, priceWholesale: 2600, priceRetail: 3800, stockQty: 67, reservedQty: 0,
    reorderPoint: 25, status: 'active', imageUrl: 'https://api.dicebear.com/7.x/notionists/svg?seed=C11Buds',
  },
  ...[
    { sku: 'BAS-CC-1M-60', name: 'Baseus C-to-C 1M 60W Cable', brand: 'Baseus', category: 'Cables', stockQty: 80, priceWholesale: 650, specifications: { 'Connector type': 'USB-C to USB-C', Length: '1 m', 'Power rating': '60 W' } },
    { sku: 'BAS-CC-2M-60', name: 'Baseus C-to-C 2M 60W Cable', brand: 'Baseus', category: 'Cables', stockQty: 120, priceWholesale: 750, specifications: { 'Connector type': 'USB-C to USB-C', Length: '2 m', 'Power rating': '60 W' } },
    { sku: 'BAS-CC-1M-100', name: 'Baseus C-to-C 1M 100W Cable', brand: 'Baseus', category: 'Cables', stockQty: 95, priceWholesale: 900, specifications: { 'Connector type': 'USB-C to USB-C', Length: '1 m', 'Power rating': '100 W' } },
    { sku: 'BAS-AC-1M-18', name: 'Baseus USB-A to Type-C 1M 18W Cable', brand: 'Baseus', category: 'Cables', stockQty: 150, priceWholesale: 500, specifications: { 'Connector type': 'USB-A to USB-C', Length: '1 m', 'Power rating': '18 W' } },
    { sku: 'UGR-CC-1M-60', name: 'UGREEN C-to-C 1M 60W Cable', brand: 'UGREEN', category: 'Cables', stockQty: 110, priceWholesale: 700, specifications: { 'Connector type': 'USB-C to USB-C', Length: '1 m', 'Power rating': '60 W' } },
    { sku: 'MA-SAM-25W-CHRG', name: 'Samsung 25W Charger', brand: 'Samsung', category: 'Chargers', stockQty: 75, priceWholesale: 1200, specifications: { Wattage: '25 W', 'Port type': 'USB-C', 'Charging protocol': 'USB PD PPS' } },
    { sku: 'MA-APL-14-CLR', name: 'iPhone 14 Transparent Cover', brand: 'Apple', category: 'Cases', stockQty: 60, priceWholesale: 350, specifications: { 'Phone model': 'iPhone 14', Colour: 'Transparent' }, compatibility: ['iPhone 14'] },
  ].map((product): Product => ({
    id: product.sku, unit: 'piece', unitsPerCarton: 1, cost: 0, priceRetail: product.priceWholesale,
    reservedQty: 0, reorderPoint: 15, status: 'active', imageUrl: '', ...product,
    compatibility: product.compatibility ?? [],
    specifications: Object.fromEntries(Object.entries(product.specifications).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
  })),

]

export const mockAliases: SkuAlias[] = [
  { id: 'a1', alias: '15 pro cover', sku: 'MA-APL-15P-CLR' },
  { id: 'a2', alias: 'iphone fifteen cover', sku: 'MA-APL-15P-CLR' },
  { id: 'a3', alias: 'cover 15 pro', sku: 'MA-APL-15P-CLR' },
  { id: 'a4', alias: 's23 strap', sku: 'MA-SAM-S23-STRAP' },
  { id: 'a5', alias: 'samsung s23 belt', sku: 'MA-SAM-S23-STRAP' },
  { id: 'a6', alias: 'baseus c to c 1 meter 60 watt', sku: 'BAS-CC-1M-60' },
]

export const mockConversations: Conversation[] = [
  {
    id: 'c1', channel: 'webchat', customerName: 'Ali Traders', customerPhone: '+92 300 1234567',
    status: 'needs_approval', assignedTo: 'u2', lastMessageAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    unreadCount: 3, agentRunId: 'ar1', aiActive: false,
  },
  {
    id: 'c2', channel: 'whatsapp', customerName: 'Mobile Zone', customerPhone: '+92 311 9876543',
    status: 'open', assignedTo: null, lastMessageAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    unreadCount: 1, agentRunId: null, aiActive: true,
  },
  {
    id: 'c3', channel: 'whatsapp', customerName: 'Tech Hub', customerPhone: '+92 321 5550001',
    status: 'escalated', assignedTo: 'u1', lastMessageAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    unreadCount: 0, agentRunId: 'ar2', aiActive: false,
  },
  {
    id: 'c4', channel: 'whatsapp', customerName: 'City Mobile', customerPhone: '+92 300 7778889',
    status: 'escalated', assignedTo: 'u1', lastMessageAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
    unreadCount: 2, agentRunId: null, aiActive: false,
  },
]

export const mockAgentRuns: Record<string, AgentRun> = {
  ar1: {
    id: 'ar1', conversationId: 'c1',
    extracted: { itemType: 'mobile case', brand: 'Apple', model: 'iPhone 15 Pro', qty: 25, color: 'Clear', budget: 22000 },
    matches: [
      { sku: 'MA-APL-15P-CLR', matchType: 'alias', confidence: 88, stock: 112, price: 850 },
      { sku: 'MA-XIA-NOTE12-CVR', matchType: 'fuzzy', confidence: 42, stock: 160, price: 980 },
    ],
    missingInfo: [],
    clarificationsAsked: ['Which model is this for?'],
    steps: [
      { tool: 'extract_requirements', args: { text: 'need 25 iphone 15 pro clear covers' }, result: { brand: 'Apple', model: 'iPhone 15 Pro', qty: 25 }, durationMs: 890, status: 'ok' },
      { tool: 'search_sku', args: { query: '15 pro cover' }, result: [{ sku: 'MA-APL-15P-CLR', confidence: 88 }], durationMs: 420, status: 'ok' },
      { tool: 'check_stock', args: { sku: 'MA-APL-15P-CLR' }, result: { available: 112 }, durationMs: 310, status: 'ok' },
      { tool: 'get_price', args: { sku: 'MA-APL-15P-CLR', qty: 25 }, result: { price: 850, total: 21250 }, durationMs: 280, status: 'ok' },
      { tool: 'build_slip', args: { customer: 'Ali Traders', items: [{ sku: 'MA-APL-15P-CLR', qty: 25 }] }, result: { slipNo: 'TF-ES-2026-000123' }, durationMs: 510, status: 'ok' },
    ],
    decision: 'build_slip', tokensUsed: 1450, costPkr: 12.5, durationMs: 2410, status: 'completed',
  },
  ar2: {
    id: 'ar2', conversationId: 'c3',
    extracted: { itemType: 'charger', brand: 'Infinix', model: 'X56', qty: 10, color: 'Black', budget: 14000 },
    matches: [{ sku: 'MA-INF-X56-CHRG', matchType: 'exact', confidence: 96, stock: 0, price: 1400 }],
    missingInfo: [],
    clarificationsAsked: [],
    steps: [
      { tool: 'extract_requirements', args: {}, result: {}, durationMs: 750, status: 'ok' },
      { tool: 'search_sku', args: {}, result: [{ sku: 'MA-INF-X56-CHRG', confidence: 96 }], durationMs: 390, status: 'ok' },
      { tool: 'check_stock', args: { sku: 'MA-INF-X56-CHRG' }, result: { available: 0 }, durationMs: 290, status: 'blocked' },
    ],
    decision: 'ask_clarification', tokensUsed: 980, costPkr: 8.2, durationMs: 1430, status: 'blocked',
  },
}

const dateFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

export const mockSlips: Slip[] = [
  {
    id: 's1', slipNo: 'TF-ES-2026-000123', conversationId: 'c1', agentRunId: 'ar1',
    customer: 'Ali Traders', status: 'pending_approval', createdAt: dateFromNow(0), validUntil: dateFromNow(7),
    items: [{ sku: 'MA-APL-15P-CLR', description: 'Clear Case iPhone 15 Pro', compatibility: 'iPhone 15 Pro', qty: 25, unitPrice: 850, amount: 21250 }],
    subtotal: 21250, discount: 0, taxPct: 17, taxAmount: 3612.5, shipping: 200, total: 25062.5,
    amountInWords: 'Twenty-five thousand and sixty-two rupees and fifty paisa',
    publicToken: null, createdBy: 'u2', approvedBy: null, sentAt: null, confidence: 88,
  },
  {
    id: 's2', slipNo: 'TF-ES-2026-000124', conversationId: 'c2', agentRunId: null,
    customer: 'Mobile Zone', status: 'accepted', createdAt: dateFromNow(-1), validUntil: dateFromNow(6),
    items: [{ sku: 'MA-REAL-C11-BUDS', description: 'Realme C11 TWS Earbuds', compatibility: 'Universal', qty: 5, unitPrice: 2600, amount: 13000 }],
    subtotal: 13000, discount: 500, taxPct: 17, taxAmount: 2125, shipping: 150, total: 14775,
    amountInWords: 'Fourteen thousand seven hundred seventy-five rupees',
    publicToken: 'slip_def456uvw', createdBy: 'u1', approvedBy: 'u1', sentAt: dateFromNow(-1), confidence: 96,
  },
]

export const mockOrders: Order[] = [
  {
    id: 'o1', orderNo: 'TF-ORD-2026-000456', slipId: 's2', customer: 'Mobile Zone',
    items: [{ sku: 'MA-REAL-C11-BUDS', description: 'Realme C11 TWS Earbuds', compatibility: 'Universal', qty: 5, unitPrice: 2600, amount: 13000 }],
    total: 14775, paymentStatus: 'unpaid', fulfillment: 'pending', courier: null, trackingNo: null,
    checkoutToken: 'demo-checkout-mobile-zone', checkoutExpiresAt: dateFromNow(1), trackingToken: 'demo-track-mobile-zone', paidAt: null, placedAt: new Date().toISOString(), salesperson: 'u1',
  },
]

