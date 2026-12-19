import { availableStock } from './catalog'
import type { Product, Slip, SlipItem, SlipReviewEvent } from '@/types'

const minor = (amount: number) => Math.round(amount * 100)
const validMoney = (amount: number) => Number.isSafeInteger(minor(amount)) && amount >= 0 && minor(amount) / 100 === amount

export function slipLineAmount(quantity: number, price: number) {
  return quantity * minor(price) / 100
}

export function slipSubtotal(items: SlipItem[]) {
  return items.reduce((total, item) => total + minor(item.amount), 0) / 100
}

export function slipItemPack(item: SlipItem) {
  const legacyCarton = item.description.match(/\(carton of (\d+)\)$/i)
  return {
    unit: item.unit ?? (legacyCarton ? 'carton' : 'piece'),
    pieces: item.piecesPerUnit ?? (legacyCarton ? Number(legacyCarton[1]) : 1),
  }
}

export function effectiveSlipStatus(slip: Slip, now = Date.now()): Slip['status'] {
  if (['draft', 'pending_approval', 'sent'].includes(slip.status) && !(Date.parse(slip.validUntil) > now)) return 'expired'
  return slip.status
}

export const slipStatuses: Record<Slip['status'], { label: string; variant: string }> = {
  draft: { label: 'Draft', variant: 'secondary' },
  pending_approval: { label: 'Pending approval', variant: 'fuzzy' },
  changes_requested: { label: 'Changes requested', variant: 'fuzzy' },
  sent: { label: 'Sent', variant: 'info' },
  accepted: { label: 'Accepted', variant: 'exact' },
  converted: { label: 'Accepted', variant: 'exact' },
  expired: { label: 'Expired', variant: 'secondary' },
  voided: { label: 'Voided', variant: 'secondary' },
}

export function slipReviewHistory(slip: Slip, approverName?: string): SlipReviewEvent[] {
  if (slip.reviewHistory) return slip.reviewHistory
  const history: SlipReviewEvent[] = [{ action: 'generated', at: slip.createdAt, actor: 'Demo catalog' }]
  if (slip.approvedBy && slip.sentAt) history.push({ action: 'approved', at: slip.sentAt, actor: approverName ?? slip.approvedBy })
  return history
}

export interface SlipCheck {
  sku?: string
  kind: 'price' | 'stock' | 'product' | 'amount'
  detail: string
}

export function checkSlipCatalog(slip: Slip, products: Product[]): SlipCheck[] {
  const issues: SlipCheck[] = []
  const used = new Map<string, number>()
  for (const item of slip.items) {
    const pack = slipItemPack(item)
    const quantity = item.qty * pack.pieces
    if (!Number.isSafeInteger(item.qty) || item.qty < 1 || !Number.isSafeInteger(quantity) || quantity < 1 ||
        !validMoney(item.unitPrice) || !validMoney(item.amount) || minor(item.amount) !== minor(slipLineAmount(item.qty, item.unitPrice))) {
      issues.push({ kind: 'amount', sku: item.sku, detail: 'Quantity or line amount is invalid.' })
      continue
    }
    const product = products.find((product) => product.sku === item.sku)
    if (!product || product.status === 'discontinued') {
      issues.push({ kind: 'product', sku: item.sku, detail: 'This SKU is no longer available in the catalog.' })
      continue
    }
    const pieces = product.unit === 'carton' ? product.unitsPerCarton : 1
    if (pack.unit !== product.unit || pack.pieces !== pieces) {
      issues.push({ kind: 'product', sku: item.sku, detail: 'The selling unit or pack size changed. Ask the customer to confirm again.' })
      continue
    }
    const available = Math.max(0, Math.floor((availableStock(product) - (used.get(item.sku) ?? 0)) / pieces))
    if (item.qty > available) {
      issues.push({ kind: 'stock', sku: item.sku, detail: 'Only ' + available + ' ' + product.unit + 's available for this line. The slip shows ' + item.qty + '.' })
    }
    used.set(item.sku, (used.get(item.sku) ?? 0) + quantity)
    if (minor(item.unitPrice) !== minor(product.priceWholesale)) {
      issues.push({ kind: 'price', sku: item.sku, detail: 'The catalog price changed after this draft was prepared.' })
    }
  }
  const values = [slip.subtotal, slip.discount, slip.taxAmount, slip.shipping, slip.total]
  if (!slip.items.length || values.some((amount) => !validMoney(amount)) ||
      slip.discount > slip.subtotal || minor(slip.subtotal) !== minor(slipSubtotal(slip.items)) ||
      minor(slip.total) !== minor(slip.subtotal) - minor(slip.discount) + minor(slip.taxAmount) + minor(slip.shipping)) {
    issues.push({ kind: 'amount', detail: 'The Electronic Slip amounts do not add up.' })
  }
  return issues
}
