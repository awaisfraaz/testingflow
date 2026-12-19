import { useState, type FormEvent } from 'react'
import { DialogClose } from '@radix-ui/react-dialog'
import { ModalDialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { productSheetCategories, productSheetTemplate, readProductSheet, type ProductSheetRow } from '@/lib/product-sheet'
import { importProducts } from '@/services/demoStore'
import type { User } from '@/types'

export function ProductSheetDialog({ user, close, onImport }: {
  user: User | null
  close: () => void
  onImport: (count: number) => void
}) {
  const [preview, setPreview] = useState<{ filename: string; rows: ProductSheetRow[] } | null>(null)
  const [reading, setReading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function selectFile(file: File | undefined) {
    setPreview(null)
    setError(null)
    if (!file) return
    setReading(true)
    try {
      setPreview({ filename: file.name, rows: await readProductSheet(file) })
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The sheet could not be read.')
    } finally {
      setReading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preview || reading || importing) return
    setImporting(true)
    setError(null)
    let failure: string | null
    try {
      failure = await importProducts(preview.rows, preview.filename, user)
    } catch {
      failure = 'The products could not be imported. Try again.'
    } finally {
      setImporting(false)
    }
    if (failure) setError(failure)
    else onImport(preview.rows.length)
  }

  return (
    <ModalDialog title="Upload product sheet" close={() => { if (!importing) close() }}
      description="Import new products from a CSV file or the first sheet of an Excel (.xlsx) file. Existing SKUs are kept as they are.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2 rounded-input bg-bg p-3 text-xs text-muted">
          <a href={'data:text/csv;charset=utf-8,' + encodeURIComponent(productSheetTemplate)}
            download="tijaratflow-products-template.csv" className="inline-block text-sm font-medium text-primary underline underline-offset-2">
            Download CSV template
          </a>
          <p>Required columns are SKU, Product name, Brand, Category and Wholesale price in PKR.</p>
          <p>Categories include {productSheetCategories.join(', ')}.</p>
          <p>Opening stock and reorder point are in pieces. For cartons, include Pieces per carton and enter the price per carton.</p>
        </div>

        <label className="block space-y-2 text-sm font-medium">
          <span>Product sheet</span>
          <Input type="file" accept=".csv,.xlsx" disabled={reading || importing}
            className="file:mr-2 file:text-primary"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              void selectFile(file)
            }} />
        </label>

        {reading && <p role="status" className="text-sm text-muted">Reading sheet…</p>}
        {preview && (
          <section className="space-y-2 text-sm" aria-label="Import preview">
            <p role="status" className="break-words">
              <strong>{preview.rows.length} {preview.rows.length === 1 ? 'product' : 'products'}</strong> ready from {preview.filename}
            </p>
            <ul className="divide-y divide-border rounded-input border border-border px-3">
              {preview.rows.slice(0, 5).map(({ details }) => (
                <li key={details.sku} className="break-words py-2">
                  <span className="font-mono text-xs text-muted">{details.sku}</span> · {details.name}
                </li>
              ))}
            </ul>
            {preview.rows.length > 5 && <p className="text-xs text-muted">And {preview.rows.length - 5} more</p>}
          </section>
        )}
        {error && <p role="alert" className="break-words rounded-input border border-approval-border bg-approval-soft p-3 text-sm text-approval">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <DialogClose asChild><Button type="button" variant="outline" disabled={importing}>Cancel</Button></DialogClose>
          <Button type="submit" disabled={!preview || reading || importing}>{importing ? 'Importing…' : 'Import products'}</Button>
        </div>
      </form>
    </ModalDialog>
  )
}
