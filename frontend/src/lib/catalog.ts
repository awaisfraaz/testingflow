import type { Product, SkuAlias } from '@/types'

export const categorySpecifications: Record<string, string[]> = {
  Cables: ['Connector type', 'Length', 'Power rating'],
  Chargers: ['Wattage', 'Port type', 'Charging protocol'],
  Cases: ['Phone model', 'Material', 'Colour', 'Design'],
  'Screen Protectors': ['Device model', 'Material', 'Protector type'],
  'Power Banks': ['Capacity', 'Power rating', 'Ports'],
  Earbuds: ['Model', 'Connectivity'],
  Straps: ['Material', 'Colour', 'Width'],
  Other: [],
}

export type ProductDetails = Pick<Product,
  'sku' | 'name' | 'brand' | 'category' | 'compatibility' | 'unit' |
  'unitsPerCarton' | 'priceWholesale' | 'reorderPoint'
> & { specifications: Record<string, string> }

export function catalogKey(value: string) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function availableStock(product: Product) {
  return product.stockQty - product.reservedQty
}

export function stockStatus(product: Product): Product['status'] {
  if (product.status === 'discontinued') return 'discontinued'
  const available = availableStock(product)
  if (available === 0) return 'out'
  return available <= product.reorderPoint ? 'low' : 'active'
}

export function findCatalogMatches(phrase: string, products: Product[], aliases: SkuAlias[]) {
  const key = catalogKey(phrase)
  const active = products.filter((product) => product.status !== 'discontinued')
  const exact = active.filter((product) => catalogKey(product.sku) === key || catalogKey(product.name) === key)
  if (exact.length) return { type: 'exact', products: exact } as const
  const linkedSkus = new Set(aliases.filter((alias) => catalogKey(alias.alias) === key).map((alias) => alias.sku))
  return { type: 'alias', products: active.filter((product) => linkedSkus.has(product.sku)) } as const
}
