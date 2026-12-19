import { slipLineAmount } from './electronic-slip'
import { availableStock, catalogKey, findCatalogMatches } from './catalog'
import type { Product, SkuAlias, SlipItem } from '@/types'

type Unit = Product['unit']
type Criteria = Partial<Record<'brand' | 'connector' | 'length' | 'power' | 'model' | 'finish', string>>

export interface InquiryLine {
  label: string
  category?: string
  criteria: Criteria
  requested?: number
  unit: Unit
  sku?: string
  matchType?: 'exact' | 'alias' | 'specification' | 'selected'
  stockCheck?: { available: number; unitPrice: number; unit: Unit }
  confirmed?: number
  removed?: boolean
}

export interface InquiryPrompt {
  type: 'describe' | 'quantity' | 'specify' | 'choose' | 'unit' | 'stock' | 'unavailable' | 'review'
  line?: number
  offered?: number
  message?: string
  skus?: string[]
  choices?: { label: string; value: string }[]
}

export const inquiryStage: Record<InquiryPrompt['type'], string> = {
  describe: 'Awaiting product details',
  quantity: 'Awaiting quantity',
  specify: 'Awaiting specifications',
  choose: 'Awaiting SKU selection',
  unit: 'Awaiting selling unit',
  stock: 'Awaiting stock confirmation',
  unavailable: 'Item unresolved',
  review: 'Awaiting customer review',
}

export interface WebInquiry {
  lines: InquiryLine[]
  status: 'clarifying' | 'awaiting_approval' | 'escalated' | 'closed'
  prompt: InquiryPrompt | null
  slipId?: string
}

interface Catalog {
  products: Product[]
  aliases: SkuAlias[]
}

interface Reply {
  inquiry: WebInquiry
  message: string
  slipItems?: SlipItem[]
}

const itemCategories: [string, RegExp][] = [
  ['Cables', /\b(cables?|wires?|taar)\b/],
  ['Chargers', /\b(chargers?|adapters?)\b/],
  ['Cases', /\b(covers?|cases?)\b/],
  ['Earbuds', /\b(earbuds?|handsfree|earphones?)\b/],
  ['Screen Protectors', /\b(screen protectors?|tempered glass)\b/],
  ['Power Banks', /\bpower\s*banks?\b/],
  ['Straps', /\b(straps?|belts?)\b/],
]

const normalize = (value: string) => catalogKey(value).replace(/[‐‑–—]/g, '-')
const amountPattern = /(?:^|\b)(\d+)\s*(?:x\s+|(?=pieces?\b|pcs\b|units?\b|cartons?\b))/
const leadingAmount = /^(?:(?:i\s+)?(?:need|want|order|give me|send(?: me)?|please|bhai)\s+)*(\d+)\s+(?!w(?:att)?\b|m(?:eters?|etres?)?\b)/i

function readQuantity(text: string) {
  const key = normalize(text).replace(/(?<=\d),(?=\d{3}\b)/g, '')
  const match = key.match(amountPattern) ?? key.match(leadingAmount) ?? key.match(/^(\d+)$/)
  if (!match) return undefined
  const quantity = Number(match[1])
  return Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 1_000_000 ? quantity : undefined
}

function readSpecifications(text: string, products: Product[]): Criteria {
  const key = normalize(text)
  const brand = [...new Set(products.map((product) => product.brand))]
    .map(normalize).filter(Boolean).sort((a, b) => b.length - a.length)
    .find((name) => (' ' + key.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').includes(' ' + name + ' '))
  const watts = key.match(/\b(\d+(?:\.\d+)?)\s*(?:watts?|w)\b/)
  const metres = key.match(/\b(\d+(?:\.\d+)?)\s*(?:meters?|metres?|m)\b/)
  const compact = key.replace(/(?:usb|type)[\s-]*/g, '').replace(/\s*-\s*/g, ' ').replace(/\s+/g, ' ')
  const connector = /\ba (?:to )?c\b/.test(compact) ? 'a-c' : /\bc (?:to )?c\b/.test(compact) ? 'c-c' : undefined
  const iphone = key.match(/\biphone\s*(\d{1,2})(?:\s*(pro\s+max|pro|max|plus|mini|standard))?\b/)
  const variant = key.match(/\b(pro\s+max|pro|plus|mini|standard|base model)\b/)
  const colour = key.match(/\b(transparent|clear|silicone|black|white)\b/)
  return {
    ...(brand ? { brand } : {}),
    ...(connector ? { connector } : {}),
    ...(metres ? { length: metres[1] } : {}),
    ...(watts ? { power: watts[1] } : {}),
    ...(iphone ? { model: 'iphone ' + iphone[1] + (iphone[2] ? ' ' + iphone[2].replace(/\s+/g, ' ') : '') }
      : variant ? { model: variant[1] === 'base model' ? 'standard' : variant[1].replace(/\s+/g, ' ') } : {}),
    ...(colour ? { finish: ['transparent', 'clear'].includes(colour[1]) ? 'clear' : colour[1] } : {}),
  }
}

function inquiryPhrase(text: string) {
  return normalize(text).replace(/^(?:(?:hi|hello|assalamualaikum|assalam o alaikum|bhai|i need|i want|please|send me|need|want)\s+)+/, '')
    .replace(/\s+(?:chahiye|chahie|chahye|chahiyen|please|pls|rate bata dein|ki zaroorat hai)\b.*$/, '')
    .trim().replace(/[.?!]+$/, '')
}

function productPhrase(text: string) {
  return inquiryPhrase(text).replace(leadingAmount, '')
    .replace(/^\s*(?:x\s+|pieces?\b|pcs\b|units?\b|cartons?\b)\s*/, '').trim()
}

function referencedProducts(text: string, catalog: Catalog) {
  const direct = findCatalogMatches(inquiryPhrase(text), catalog.products, catalog.aliases).products
  return direct.length ? direct : findCatalogMatches(productPhrase(text), catalog.products, catalog.aliases).products
}

function readLine(text: string, catalog: Catalog): InquiryLine | undefined {
  const fullPhrase = inquiryPhrase(text)
  // An alias such as “15 pro cover” starts with a model number, not a quantity.
  const direct = findCatalogMatches(fullPhrase, catalog.products, catalog.aliases)
  const label = direct.products.length ? fullPhrase : productPhrase(text)
  if (!label || /^(hi|hello|bhai|salam|assalamualaikum|assalam o alaikum|thanks|order|rate bata dein)$/i.test(label)) return undefined
  const category = itemCategories.find(([, pattern]) => pattern.test(label))?.[0]
  const match = direct.products.length ? direct : findCatalogMatches(label, catalog.products, catalog.aliases)
  const exact = match.products
  return {
    label, category: exact.length === 1 ? exact[0].category : category,
    criteria: readSpecifications(label, catalog.products),
    requested: direct.products.length ? undefined : readQuantity(text),
    unit: /\bcartons?\b/i.test(text) ? 'carton' : 'piece',
    ...(exact.length === 1 ? { sku: exact[0].sku, matchType: match.type } : {}),
  }
}

export function candidatesFor(line: InquiryLine, catalog: Catalog) {
  if (!line.category) return referencedProducts(line.label, catalog)
  return catalog.products.filter((product) => {
    if (product.status === 'discontinued' || product.category !== line.category) return false
    const attributes = readSpecifications([product.name, ...Object.values(product.specifications ?? {}), ...product.compatibility].join(' '), catalog.products)
    const model = line.criteria.model
    const productModel = attributes.model ?? ''
    const [family] = model?.match(/^iphone \d+/) ?? []
    const hasVariant = /\b(pro|plus|mini|max)\b/.test(productModel)
    const matchesModel = !model
      || (model === 'standard' && !hasVariant)
      || (family && model === family && productModel.match(/^iphone \d+/)?.[0] === family)
      || (model.endsWith(' standard') && productModel === model.slice(0, -9))
      || model === productModel
    return Boolean(matchesModel) && Object.entries(line.criteria).every(([field, value]) =>
      field === 'model' || (field === 'brand' ? normalize(product.brand) === value : attributes[field as keyof Criteria] === value))
  })
}

function prompt(inquiry: WebInquiry, message: string, next: InquiryPrompt): Reply {
  return { inquiry: { ...inquiry, prompt: { ...next, message } }, message }
}

function handoff(inquiry: WebInquiry, message: string): Reply {
  return { inquiry: { ...inquiry, status: 'escalated', prompt: null }, message }
}

const staffChoice = { label: 'Ask staff', value: 'Ask staff' }
const removeChoice = { label: 'Remove this item', value: 'Remove this item' }

function unresolved(inquiry: WebInquiry, line: number, message: string): Reply {
  return prompt(inquiry, message, { type: 'unavailable', line, choices: [removeChoice, staffChoice] })
}

function specQuestion(line: InquiryLine, candidates: Product[]): string | undefined {
  if (line.category === 'Cables' && candidates.length > 1) {
    const brands = [...new Set(candidates.map((product) => product.brand))]
    if (!line.criteria.brand && brands.length > 1) return 'Which brand do you want for the cables? ' + brands.join(' or ') + '?'
    if (!line.criteria.connector || !line.criteria.length || !line.criteria.power) {
      return 'For the cables, what connector, length and wattage do you need? For example, “Type-C to Type-C, 1 meter, 60W”.'
    }
  }
  if (line.category === 'Cases' && line.criteria.model?.startsWith('iphone ')) {
    if (/^iphone \d+$/.test(line.criteria.model)) {
      return 'For the ' + line.criteria.model.replace('iphone', 'iPhone') + ' covers, which model and finish do you need? For example, “standard model, transparent”.'
    }
    if (!line.criteria.finish) return 'For the covers, what finish do you need? For example, transparent or silicone.'
  }
}

function fullySpecified(line: InquiryLine) {
  const criteria = line.criteria
  if (line.category === 'Cables') return Boolean(criteria.brand && criteria.connector && criteria.length && criteria.power)
  if (line.category === 'Chargers') return Boolean(criteria.brand && criteria.power)
  if (line.category === 'Cases') return Boolean(criteria.model && criteria.finish)
  return false
}

function quantityAvailable(product: Product, piecesUsed: number) {
  const piecesPerUnit = product.unit === 'carton' ? product.unitsPerCarton : 1
  return Math.max(0, Math.floor((availableStock(product) - piecesUsed) / piecesPerUnit))
}

export function inquiryProduct(line: InquiryLine, products: Product[]) {
  return products.find((product) => product.sku === line.sku && product.status !== 'discontinued')
}

function nextStep(inquiry: WebInquiry, catalog: Catalog, submit = false): Reply {
  const lines: InquiryLine[] = inquiry.lines.map((line) => ({ ...line, stockCheck: undefined }))
  const draft = { ...inquiry, lines }
  if (!lines.some((line) => !line.removed)) {
    return { inquiry: { ...draft, status: 'closed', prompt: null }, message: 'There are no items left. Start a new inquiry whenever you are ready.' }
  }
  for (const [index, line] of lines.entries()) {
    if (line.removed) continue
    const selected = inquiryProduct(line, catalog.products)
    if (!selected) {
      if (line.sku) return unresolved(draft, index, 'SKU ' + line.sku + ' is no longer available. Choose a replacement or ask staff.')
      const candidates = candidatesFor(line, catalog)
      if (!candidates.length) return unresolved(draft, index, 'I could not find a catalog match for “' + line.label + '”. Enter a different product or ask staff for help.')
      const question = specQuestion(line, candidates)
      if (question) return prompt(draft, question, { type: 'specify', line: index, skus: candidates.map((product) => product.sku), choices: [staffChoice] })
      if (candidates.length > 1 || !fullySpecified(line)) {
        const questionText = candidates.length === 1
          ? 'Is ' + candidates[0].name + ' the product you meant by “' + line.label + '”?'
          : 'Which SKU would you like for “' + line.label + '”?'
        return prompt(draft, questionText, {
          type: 'choose', line: index, skus: candidates.map((product) => product.sku),
          choices: [...candidates.map((product) => ({ label: product.name + ' (' + product.sku + ')', value: product.sku })), staffChoice],
        })
      }
      line.sku = candidates[0].sku
      line.matchType = 'specification'
    }
    const product = inquiryProduct(line, catalog.products)!
    if (product.unit !== line.unit) {
      return prompt(draft, product.name + ' is sold by ' + product.unit + '. How many ' + product.unit + 's do you need?', { type: 'unit', line: index })
    }
    if (!line.requested) return prompt(draft, 'How many ' + product.unit + 's of ' + product.name + ' do you need?', { type: 'quantity', line: index })
  }

  const allocated = new Map<string, number>()
  const items = new Map<string, SlipItem>()
  for (const [index, line] of lines.entries()) {
    if (line.removed || !line.requested) continue
    const product = inquiryProduct(line, catalog.products)!
    const alreadyUsed = allocated.get(product.sku) ?? 0
    const available = quantityAvailable(product, alreadyUsed)
    line.stockCheck = { available, unitPrice: product.priceWholesale, unit: product.unit }
    const quantity = line.confirmed ?? line.requested
    if (available === 0) return unresolved(draft, index, product.name + ' has no available stock for this line. Remove it, ask staff, or enter a different product.')
    if (quantity > available) {
      return prompt(draft, 'You requested ' + line.requested + ' ' + product.unit + 's of ' + product.name + '. Only ' + available + ' are available for this line. Should I use ' + available + '?', {
        type: 'stock', line: index, offered: available,
        choices: [{ label: 'Use ' + available + ' ' + product.unit + 's', value: 'Use ' + available }, removeChoice, staffChoice],
      })
    }
    const piecesPerUnit = product.unit === 'carton' ? product.unitsPerCarton : 1
    allocated.set(product.sku, alreadyUsed + quantity * piecesPerUnit)
    const itemQuantity = (items.get(product.sku)?.qty ?? 0) + quantity
    items.set(product.sku, {
      sku: product.sku, qty: itemQuantity, unitPrice: product.priceWholesale,
      description: product.name + (piecesPerUnit > 1 ? ' (carton of ' + piecesPerUnit + ')' : ''),
      compatibility: product.compatibility.join(', '), amount: slipLineAmount(itemQuantity, product.priceWholesale),
      unit: product.unit, piecesPerUnit,
    })
  }

  if (submit) {
    return {
      inquiry: { ...draft, status: 'awaiting_approval', prompt: null },
      message: 'Your Electronic Slip is waiting for staff approval. I’ll share it here once it is approved.',
      slipItems: Array.from(items.values()),
    }
  }
  return prompt(draft, 'Please review the items and quantities below. Confirm to send your inquiry for staff approval.', inquiryReviewPrompt())
}

export function inquiryReviewPrompt(): InquiryPrompt {
  return { type: 'review', choices: [{ label: 'Confirm inquiry', value: 'Confirm inquiry' }, staffChoice] }
}

const asksForStaff = /^(?:ask staff|talk to (?:staff|a person)|human|staff se baat)$/i

function splitRequests(text: string) {
  return text.replace(/(?<=\d),(?=\d{3}\b)/g, '').split(/[,;\n]+/).flatMap((part) =>
    part.split(/\s+(?:and|aur)\s+(?=(?:\d+\s|[^,;]*\b(?:cables?|wires?|chargers?|covers?|cases?|earbuds?|straps?|power banks?|screen protectors?)\b))/i),
  )
}

export function startWebInquiry(text: string, catalog: Catalog): Reply {
  const lines = splitRequests(text).flatMap((part) => {
    const line = readLine(part, catalog)
    return line ? [line] : []
  })
  const inquiry: WebInquiry = { lines, status: 'clarifying', prompt: null }
  if (asksForStaff.test(normalize(text))) return handoff(inquiry, 'I’ve passed your inquiry to staff. You can continue the conversation here.')
  return lines.length ? nextStep(inquiry, catalog) : prompt(inquiry, 'What products and quantities do you need? You can list several items in one message.', { type: 'describe' })
}

export function replyToWebInquiry(inquiry: WebInquiry, text: string, catalog: Catalog): Reply {
  const reply = normalize(text).replace(/[.!?]+$/, '')
  if (inquiry.status !== 'clarifying') return { inquiry, message: '' }
  if (asksForStaff.test(reply)) {
    return handoff(inquiry, 'I’ve passed your inquiry to staff. You can continue the conversation here.')
  }
  const question = inquiry.prompt
  if (!question || question.type === 'describe') return startWebInquiry(text, catalog)
  if (question.type === 'review') {
    const change = reply.match(/^change item (\d+)$/)
    const index = change ? Number(change[1]) - 1 : -1
    if (inquiry.lines[index] && !inquiry.lines[index].removed) {
      return unresolved(inquiry, index, 'Enter the corrected product and quantity for “' + inquiry.lines[index].label + '”.')
    }
    if (/^(confirm(?: inquiry)?|yes|haan(?: bhai)?|theek hai|confirm kar dein)$/.test(reply)) return nextStep(inquiry, catalog, true)
    return prompt(inquiry, 'Choose Confirm inquiry when the list is correct, or use Change next to an item.', question)
  }
  const index = question.line!
  const line = { ...inquiry.lines[index] }
  const draft = { ...inquiry, lines: inquiry.lines.map((item, i) => i === index ? line : item) }
  if (['stock', 'unavailable'].includes(question.type) && /^(remove(?: this item)?|skip(?: this item)?|hata dein)$/.test(reply)) {
    line.removed = true
    return nextStep(draft, catalog)
  }
  if (question.type === 'stock') {
    const offered = question.offered!
    const explicitNumber = reply.match(/\b\d+\b/)
    const positive = /^(?:yes|haan|han|ji|ok|theek hai|use\b)/.test(reply) && !/\b(?:no|not|nahi|nahin|don't)\b/.test(reply)
    if (!positive || (explicitNumber && Number(explicitNumber[0]) !== offered)) {
      return prompt(inquiry, 'Please confirm ' + offered + ', remove this item, or ask staff. The requested quantity is unchanged.', question)
    }
    line.confirmed = offered
    return nextStep(draft, catalog)
  }
  if (question.type === 'quantity' || question.type === 'unit') {
    const quantity = readQuantity(text)
    if (!quantity) return prompt(inquiry, 'Please enter a positive whole quantity.', question)
    if (question.type === 'unit') line.unit = inquiryProduct(line, catalog.products)?.unit ?? line.unit
    line.requested = quantity
    delete line.confirmed
    return nextStep(draft, catalog)
  }
  if (question.type === 'unavailable') {
    const quantity = /^\d+(?:\s+(?:pieces?|cartons?|pcs|units?))?$/.test(reply) ? readQuantity(reply) : undefined
    if (quantity && inquiryProduct(line, catalog.products)) {
      line.requested = quantity
      delete line.confirmed
      return nextStep(draft, catalog)
    }
    const replacement = readLine(text, catalog)
    if (!replacement) return prompt(inquiry, 'Enter a replacement product, remove this item, or ask staff.', question)
    draft.lines[index] = { ...replacement, requested: replacement.requested ?? line.requested, unit: replacement.requested ? replacement.unit : line.unit }
    return nextStep(draft, catalog)
  }
  const matched = referencedProducts(text, catalog).filter((product) =>
    question.skus ? question.skus.includes(product.sku) : candidatesFor(line, catalog).some((candidate) => candidate.sku === product.sku))
  if (matched.length === 1) {
    line.sku = matched[0].sku
    line.matchType = 'selected'
    return nextStep(draft, catalog)
  }
  const newCriteria = readSpecifications(text, catalog.products)
  if (!Object.keys(newCriteria).length) return prompt(inquiry, 'Please enter the requested specification or choose a product SKU from the options.', question)
  if (line.criteria.model && /^iphone \d+$/.test(line.criteria.model) && newCriteria.model && !newCriteria.model.startsWith('iphone ')) {
    newCriteria.model = line.criteria.model + ' ' + newCriteria.model
  }
  line.criteria = { ...line.criteria, ...newCriteria }
  return nextStep(draft, catalog)
}
