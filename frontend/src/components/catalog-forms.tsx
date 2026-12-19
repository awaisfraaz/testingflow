import { useState, type FormEvent, type ReactNode } from 'react'
import { DialogFormActions } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { availableStock, categorySpecifications, type ProductDetails } from '@/lib/catalog'
import { adjustInventory, saveProduct, saveSkuAlias } from '@/services/demoStore'
import type { Product, SkuAlias, User } from '@/types'

const selectClass = 'h-10 w-full rounded-input border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium"><span>{name}</span>{children}</label>
}

function fieldText(data: FormData, key: string) {
  return String(data.get(key) ?? '')
}

export function ProductForm({ product, user, onSave }: { product?: Product; user: User | null; onSave: () => void }) {
  const [category, setCategory] = useState(product?.category ?? 'Cables')
  const [unit, setUnit] = useState<Product['unit']>(product?.unit ?? 'piece')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const categories = Object.keys(categorySpecifications)
  if (product && !categories.includes(product.category)) categories.push(product.category)
  const specifications = categorySpecifications[category] ?? []

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    const data = new FormData(event.currentTarget)
    const details: ProductDetails = {
      name: fieldText(data, 'name'), sku: fieldText(data, 'sku'), brand: fieldText(data, 'brand'), category,
      compatibility: fieldText(data, 'compatibility').split(','),
      unit, unitsPerCarton: unit === 'carton' ? Number(data.get('unitsPerCarton')) : 1,
      priceWholesale: Number(data.get('price')), reorderPoint: Number(data.get('reorderPoint')),
      specifications: Object.fromEntries(specifications.map((label) => [label, fieldText(data, 'spec:' + label)])),
    }
    const result = await saveProduct(product?.id ?? null, details, product ? 0 : Number(data.get('openingStock')), user)
    setSubmitting(false)
    if (result) setError(result)
    else onSave()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="Product name"><Input name="name" defaultValue={product?.name} required maxLength={120} /></Field>
        <Field name="SKU"><Input name="sku" defaultValue={product?.sku} readOnly={Boolean(product)} required maxLength={40} /></Field>
        <Field name="Brand"><Input name="brand" defaultValue={product?.brand} required maxLength={60} /></Field>
        <Field name="Category">
          <select className={selectClass} value={category} onChange={(event) => setCategory(event.target.value)}>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </Field>
      </div>
      {specifications.length > 0 && (
        <fieldset key={category} className="rounded-card border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Variant specifications</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {specifications.map((label) => (
              <Field key={label} name={label}><Input name={'spec:' + label} defaultValue={product?.specifications?.[label]} maxLength={80} /></Field>
            ))}
          </div>
        </fieldset>
      )}
      <Field name="Compatible devices (comma-separated)">
        <Input name="compatibility" defaultValue={product?.compatibility.join(', ')} maxLength={250} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="Selling unit">
          <select className={selectClass} value={unit} onChange={(event) => setUnit(event.target.value as Product['unit'])}>
            <option value="piece">Piece</option>
            <option value="carton">Carton</option>
          </select>
        </Field>
        {unit === 'carton' && (
          <Field name="Pieces per carton"><Input type="number" name="unitsPerCarton" defaultValue={product?.unitsPerCarton ?? 1} min={1} step={1} required /></Field>
        )}
        <Field name={unit === 'carton' ? 'Wholesale price per carton (PKR)' : 'Wholesale price per piece (PKR)'}>
          <Input type="number" name="price" defaultValue={product?.priceWholesale} min={0} step="0.01" required />
        </Field>
        {!product && <Field name="Opening stock (pieces)"><Input type="number" name="openingStock" defaultValue={0} min={0} step={1} required /></Field>}
        <Field name="Reorder point (pieces)"><Input type="number" name="reorderPoint" defaultValue={product?.reorderPoint ?? 0} min={0} step={1} required /></Field>
      </div>
      <DialogFormActions busy={submitting} error={error} label={product ? 'Save changes' : 'Add product'} />
    </form>
  )
}

export function InventoryForm({ product, user, onSave }: { product: Product; user: User | null; onSave: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    const data = new FormData(event.currentTarget)
    const quantity = Number(data.get('quantity'))
    const change = data.get('direction') === 'remove' ? -quantity : quantity
    const result = await adjustInventory(product.id, change, fieldText(data, 'reason'), fieldText(data, 'reference'), user)
    setSubmitting(false)
    if (result) setError(result)
    else onSave()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="rounded-input bg-bg p-3 text-sm">
        {product.stockQty} on hand · {product.reservedQty} reserved · {availableStock(product)} available
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="Adjustment">
          <select name="direction" className={selectClass}>
            <option value="receive">Receive stock</option><option value="remove">Remove stock</option>
          </select>
        </Field>
        <Field name="Quantity (pieces)"><Input name="quantity" type="number" min={1} step={1} required /></Field>
      </div>
      <Field name="Reason"><Input name="reason" required maxLength={160} placeholder="e.g. Stock received or damaged units" /></Field>
      <Field name="Reference (optional)"><Input name="reference" maxLength={100} /></Field>
      <DialogFormActions busy={submitting} error={error} label="Save adjustment" />
    </form>
  )
}

export function AliasForm({ alias, products, user, onSave }: {
  alias?: SkuAlias
  products: Product[]
  user: User | null
  onSave: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const selectable = products.filter((product) => product.status !== 'discontinued')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    const data = new FormData(event.currentTarget)
    const result = await saveSkuAlias(alias?.id ?? null, fieldText(data, 'phrase'), fieldText(data, 'sku'), user)
    setSubmitting(false)
    if (result) setError(result)
    else onSave()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field name="Customer phrase"><Input name="phrase" defaultValue={alias?.alias} required maxLength={120} /></Field>
      <Field name="Product SKU">
        <select name="sku" className={selectClass} defaultValue={selectable.some((product) => product.sku === alias?.sku) ? alias?.sku : ''} required>
          <option value="" disabled>Choose a product</option>
          {selectable.map((product) => <option key={product.id} value={product.sku}>{product.sku} · {product.name}</option>)}
        </select>
      </Field>
      <DialogFormActions busy={submitting} error={error} label={alias ? 'Save alias' : 'Add alias'} />
    </form>
  )
}
