import { useState } from 'react'
import { Link2, Package, Plus, Search, Upload } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { AliasForm, InventoryForm, ProductForm } from '@/components/catalog-forms'
import { ProductSheetDialog } from '@/components/product-sheet-dialog'
import { DialogFormActions, ModalDialog } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/context/AuthContext'
import { availableStock, catalogKey, findCatalogMatches } from '@/lib/catalog'
import { formatPKTime, moneyPKR } from '@/lib/utils'
import { removeSkuAlias, setProductDiscontinued, useDemoState } from '@/services/demoStore'
import type { Product } from '@/types'

const statusBadges = {
  active: { label: 'Active', variant: 'success' },
  low: { label: 'Low stock', variant: 'warning' },
  out: { label: 'Out of stock', variant: 'danger' },
  discontinued: { label: 'Discontinued', variant: 'default' },
} as const

const tabs = [
  ['products', 'Products'],
  ['aliases', 'SKU Aliases'],
  ['movements', 'Stock Movements'],
  ['low-stock', 'Low Stock'],
] as const

type Editor =
  | { kind: 'product'; id?: string }
  | { kind: 'import'; id?: never }
  | { kind: 'stock'; id: string }
  | { kind: 'alias'; id?: string }
  | { kind: 'discontinue' | 'remove-alias'; id: string }

export default function ProductsPage() {
  const { products, aliases, stockMovements } = useDemoState()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const activeTab = tabs.find(([value]) => value === params.get('tab'))?.[0] ?? 'products'
  const search = params.get('q') ?? ''
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [phrase, setPhrase] = useState('')
  const [editor, setEditor] = useState<Editor | null>(null)
  const query = catalogKey(search)
  const selectedProduct = products.find((product) => product.id === editor?.id)
  const selectedAlias = aliases.find((alias) => alias.id === editor?.id)
  const match = phrase.trim() ? findCatalogMatches(phrase, products, aliases) : null

  const filtered = products.filter((product) => {
    if (activeTab === 'low-stock' && product.status !== 'low' && product.status !== 'out') return false
    const aliasPhrases = aliases.filter((alias) => alias.sku === product.sku).map((alias) => alias.alias)
    return [
      product.sku, product.name, product.brand, product.category, ...product.compatibility,
      ...Object.values(product.specifications ?? {}), ...aliasPhrases,
    ].some((value) => catalogKey(value).includes(query))
  })

  function close() {
    setEditor(null)
    setActionError(null)
  }

  function saved(message: string) {
    toast.success(message)
    close()
  }

  function updateSearch(value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    setParams(next, { replace: true })
  }

  async function changeProductStatus(product: Product) {
    if (product.status !== 'discontinued') {
      setEditor({ kind: 'discontinue', id: product.id })
      return
    }
    try {
      const error = await setProductDiscontinued(product.id, false, user)
      if (error) toast.error(error)
      else toast.success('Product reactivated')
    } catch {
      toast.error('The product could not be reactivated.')
    }
  }

  async function confirmChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !editor || (editor.kind !== 'discontinue' && editor.kind !== 'remove-alias')) return
    setBusy(true)
    setActionError(null)
    try {
      const error = editor.kind === 'discontinue'
        ? await setProductDiscontinued(editor.id, true, user) : await removeSkuAlias(editor.id, user)
      if (error) setActionError(error)
      else saved(editor.kind === 'discontinue' ? 'Product discontinued' : 'Alias removed')
    } catch {
      setActionError('The change could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Products &amp; Inventory</h1>
          <p className="text-sm text-muted">Manage product variants, wholesale prices, stock and SKU aliases.</p>
        </div>
        {activeTab === 'aliases' ? (
          <Button variant="primary" size="default" onClick={() => setEditor({ kind: 'alias' })}><Plus className="mr-2 h-4 w-4" />Add alias</Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditor({ kind: 'import' })}><Upload className="mr-2 h-4 w-4" aria-hidden />Upload sheet</Button>
            <Button onClick={() => setEditor({ kind: 'product' })}><Plus className="mr-2 h-4 w-4" />Add product</Button>
          </div>
        )}
      </div>

      <nav aria-label="Inventory sections" className="flex flex-wrap gap-2 border-b border-border pb-4">
        {tabs.map(([value, label]) => (
          <button key={value} type="button" aria-current={activeTab === value ? 'page' : undefined}
            onClick={() => setParams(value === 'products' ? {} : { tab: value })}
            className={'border-b-2 px-4 py-2 text-xs font-medium ' + (activeTab === value
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-text')}>
            {label}
          </button>
        ))}
      </nav>

      {(activeTab === 'products' || activeTab === 'low-stock') && (
        <>
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input aria-label="Search products" placeholder="Search name, SKU or alias…" value={search}
              onChange={(event) => updateSearch(event.target.value)} className="pl-10" />
          </div>
          <Table label="Products and inventory">
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead>
                <TableHead>Selling unit</TableHead><TableHead className="text-right">Available (pieces)</TableHead>
                <TableHead className="text-right">Reorder point</TableHead><TableHead>Status</TableHead>
                <TableHead className="text-right">Wholesale price</TableHead><TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!filtered.length && (
                <TableRow><TableCell colSpan={9} className="h-32 text-center text-muted">
                  {activeTab === 'low-stock' && !query ? 'No low-stock products.' : 'No products found.'}
                </TableCell></TableRow>
              )}
              {filtered.map((product) => {
                const status = statusBadges[product.status]
                const specs = Object.values(product.specifications ?? {})
                return (
                  <TableRow key={product.id}>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{product.sku}</TableCell>
                    <TableCell>
                      <div className="flex min-w-44 items-center gap-2">
                        <Package aria-hidden className="h-5 w-5 shrink-0 text-muted" />
                        <div>
                          <div className="text-sm font-medium">{product.name}</div>
                          <div className="text-xs text-muted">{product.brand}{specs.length > 0 && ' · ' + specs.join(' · ')}</div>
                          {product.compatibility.length > 0 && <div className="text-xs text-muted">{product.compatibility.join(', ')}</div>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{product.category}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{product.unit === 'carton' ? 'Carton (×' + product.unitsPerCarton + ')' : 'Piece'}</TableCell>
                    <TableCell className="text-right text-xs">
                      <span className={'font-mono ' + (product.status === 'low' || product.status === 'out' ? 'text-danger' : 'text-text')}>
                        {availableStock(product)}
                      </span>
                      {product.reservedQty > 0 && <div className="whitespace-nowrap text-muted">{product.reservedQty} reserved</div>}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{product.reorderPoint}</TableCell>
                    <TableCell><Badge variant={status.variant} className="whitespace-nowrap">{status.label}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono text-xs">{moneyPKR(product.priceWholesale)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setEditor({ kind: 'product', id: product.id })}>Edit</Button>
                        <Button variant="ghost" size="sm" className="whitespace-nowrap" onClick={() => setEditor({ kind: 'stock', id: product.id })}>Adjust stock</Button>
                        <Button variant="ghost" size="sm" onClick={() => changeProductStatus(product)}>
                          {product.status === 'discontinued' ? 'Reactivate' : 'Discontinue'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </>
      )}

      {activeTab === 'aliases' && (
        <>
          <div className="rounded-card border border-approval-border bg-approval-soft/50 p-4">
            <label htmlFor="alias-probe" className="mb-2 flex items-center gap-2 text-sm font-medium text-approval">
              <Link2 className="h-4 w-4" />Test a customer phrase
            </label>
            <Input id="alias-probe" placeholder="e.g. 15 pro cover" value={phrase} onChange={(event) => setPhrase(event.target.value)} />
            <div className="mt-2 text-xs text-muted" aria-live="polite">
              {match ? (
                match.products.length ? (
                  <>
                    <p>{match.products.length > 1 ? 'Multiple exact matches. Ask for the SKU.' : match.type === 'exact' ? 'Exact catalog match' : 'Alias match'}</p>
                    <ul className="mt-1 space-y-1">
                      {match.products.map((product) => (
                        <li key={product.id}><b>{product.sku}</b> · {product.name} · {availableStock(product)} available · {moneyPKR(product.priceWholesale)}</li>
                      ))}
                    </ul>
                  </>
                ) : 'No active SKU matches this phrase.'
              ) : 'Checks exact SKUs, product names and saved aliases.'}
            </div>
          </div>
          <Table label="SKU aliases">
            <TableHeader><TableRow>
              <TableHead>Alias</TableHead><TableHead>SKU</TableHead><TableHead>Product</TableHead><TableHead>Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {!aliases.length && <TableRow><TableCell colSpan={4} className="text-center text-muted">No aliases added.</TableCell></TableRow>}
              {aliases.map((alias) => {
                const product = products.find((item) => item.sku === alias.sku)
                return (
                  <TableRow key={alias.id}>
                    <TableCell className="text-sm">{alias.alias}</TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{alias.sku}</TableCell>
                    <TableCell className="text-sm">{product?.name ?? 'Unavailable'} {product?.status === 'discontinued' && <Badge variant="default">Discontinued</Badge>}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setEditor({ kind: 'alias', id: alias.id })}>Edit</Button>
                        <Button size="sm" variant="ghost" className="text-danger" onClick={() => setEditor({ kind: 'remove-alias', id: alias.id })}>Remove</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </>
      )}

      {activeTab === 'movements' && (
        <Table label="Stock movements">
          <TableHeader><TableRow>
            <TableHead>Date</TableHead><TableHead>SKU</TableHead><TableHead className="text-right">Change (pieces)</TableHead>
            <TableHead className="text-right">On hand after change</TableHead><TableHead>Reason</TableHead><TableHead>Reference</TableHead><TableHead>Recorded by</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {!stockMovements.length && <TableRow><TableCell colSpan={7} className="h-32 text-center text-muted">No stock movements recorded.</TableCell></TableRow>}
            {stockMovements.map((movement) => (
              <TableRow key={movement.id}>
                <TableCell className="whitespace-nowrap text-xs">{formatPKTime(movement.timestamp)}</TableCell>
                <TableCell className="whitespace-nowrap font-mono text-xs">{movement.sku}</TableCell>
                <TableCell className={'text-right font-mono text-xs ' + (movement.change > 0 ? 'text-success' : 'text-danger')}>
                  {movement.change > 0 ? '+' : ''}{movement.change}
                </TableCell>
                <TableCell className="text-right font-mono text-xs">{movement.balance}</TableCell>
                <TableCell className="text-sm">{movement.reason}</TableCell>
                <TableCell className="text-xs text-muted">{movement.sourceDocument || '—'}</TableCell>
                <TableCell className="whitespace-nowrap text-xs">{movement.user}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {((editor?.kind === 'discontinue' && selectedProduct) || (editor?.kind === 'remove-alias' && selectedAlias)) && (
        <ModalDialog title={editor.kind === 'discontinue' ? 'Discontinue product' : 'Remove alias'} close={close}
          description={editor.kind === 'discontinue'
            ? 'Remove ' + selectedProduct?.sku + ' from new matches. Stock history and earlier orders will remain available.'
            : 'Remove “' + selectedAlias?.alias + '” from SKU matching.'}>
          <form onSubmit={confirmChange}>
            <DialogFormActions label={editor.kind === 'discontinue' ? 'Discontinue' : 'Remove alias'} busy={busy} error={actionError} danger />
          </form>
        </ModalDialog>
      )}
      {editor?.kind === 'import' && (
        <ProductSheetDialog user={user} close={close} onImport={(count) => {
          setParams({})
          saved(count === 1 ? '1 product imported' : count + ' products imported')
        }} />
      )}
      {editor?.kind === 'product' && (
        <ModalDialog title={selectedProduct ? 'Edit product' : 'Add product'}
          description={selectedProduct ? selectedProduct.sku + ' · Stock changes are recorded separately.' : 'Use a unique SKU for each product variant.'} close={close}>
          <ProductForm product={selectedProduct} user={user} onSave={() => {
            if (!selectedProduct) setParams({})
            saved(selectedProduct ? 'Product updated' : 'Product added')
          }} />
        </ModalDialog>
      )}
      {editor?.kind === 'stock' && selectedProduct && (
        <ModalDialog title="Adjust stock" description={selectedProduct.sku + ' · ' + selectedProduct.name} close={close}>
          <InventoryForm product={selectedProduct} user={user} onSave={() => saved('Stock movement recorded')} />
        </ModalDialog>
      )}
      {editor?.kind === 'alias' && (
        <ModalDialog title={selectedAlias ? 'Edit SKU alias' : 'Add SKU alias'} description="Map one customer phrase to a specific product SKU." close={close}>
          <AliasForm alias={selectedAlias} products={products} user={user} onSave={() => saved('Alias saved')} />
        </ModalDialog>
      )}
    </div>
  )
}
