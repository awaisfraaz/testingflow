import { slipItemPack } from '@/lib/electronic-slip'
import { formatDate, moneyPKR } from '@/lib/utils'
import type { Conversation, Slip } from '@/types'
import { ScrollableTable } from './ui/table'
import { ProjectLogo } from './project-logo'

export function SlipDocument({ slip, channel, phone, publicView = false }: {
  slip: Slip
  channel?: Conversation['channel']
  phone?: string
  publicView?: boolean
}) {
  const Heading = publicView ? 'h1' : 'h2'
  return (
    <article aria-label="Electronic Slip document" className="min-w-0 rounded-card border border-border bg-surface p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center gap-2">
        <ProjectLogo className="w-11" />
        <div>
          <div className="text-xs font-bold text-text">TijaratFlow Wholesale</div>
          <div className="text-xs text-muted">Mobile accessories wholesale</div>
        </div>
      </div>
      <div className="mb-5 text-center">
        <Heading className="text-xs font-semibold uppercase tracking-wider text-muted">Electronic Slip</Heading>
        <p className="break-words font-mono text-lg font-bold">{slip.slipNo}</p>
        <p className="mt-1 text-xs text-muted">Issued {formatDate(slip.createdAt)} · Valid until {formatDate(slip.validUntil)}</p>
      </div>
      <dl className="mb-5 grid grid-cols-2 gap-3 text-sm">
        <div className="min-w-0 break-words"><dt className="text-xs text-muted">Bill to</dt><dd className="font-medium">{slip.customer}</dd>
          {phone && <dd className="text-xs text-muted">{phone}</dd>}</div>
        <div className="text-right"><dt className="text-xs text-muted">Channel</dt>
          <dd className="font-medium">{channel === 'whatsapp' ? 'WhatsApp' : channel === 'webchat' ? 'Website chat' : '—'}</dd></div>
      </dl>
      <ScrollableTable label="Electronic Slip line items" className="overflow-hidden rounded-input border border-border">
        <table className="w-full text-sm" aria-label="Electronic Slip line items">
          <thead className="bg-bg text-xs text-muted">
            <tr>
              <th scope="col" className="px-2 py-2 text-left">SKU / Product</th>
              <th scope="col" className="px-2 py-2 text-right">Qty</th>
              <th scope="col" className="px-2 py-2 text-right">Unit price</th>
              <th scope="col" className="px-2 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {slip.items.map((item, index) => {
              const unit = slipItemPack(item).unit
              return (
                <tr key={item.sku + index} className="border-t border-border align-top">
                  <td className="min-w-28 px-2 py-2">
                    <p className="font-medium">{item.description}</p>
                    <p className="break-all font-mono text-xs text-muted">{item.sku}</p>
                    {item.compatibility && <p className="text-xs text-muted">{item.compatibility}</p>}
                  </td>
                  <td className="px-2 py-2 text-right"><p className="font-mono">{item.qty}</p><p className="text-xs text-muted">{unit}{item.qty === 1 ? '' : 's'}</p></td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-xs sm:text-sm">{moneyPKR(item.unitPrice)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-xs sm:text-sm">{moneyPKR(item.amount)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollableTable>
      <dl className="ml-auto mt-4 max-w-xs space-y-1.5 text-sm">
        <div className="flex justify-between gap-2"><dt>Subtotal</dt><dd className="font-mono">{moneyPKR(slip.subtotal)}</dd></div>
        {slip.discount > 0 && <div className="flex justify-between gap-2"><dt>Discount</dt><dd className="font-mono">−{moneyPKR(slip.discount)}</dd></div>}
        {slip.taxAmount > 0 && <div className="flex justify-between gap-2"><dt>Tax ({slip.taxPct}%)</dt><dd className="font-mono">{moneyPKR(slip.taxAmount)}</dd></div>}
        {slip.shipping > 0 && <div className="flex justify-between gap-2"><dt>Shipping</dt><dd className="font-mono">{moneyPKR(slip.shipping)}</dd></div>}
        <div className="flex justify-between gap-2 border-t border-border pt-2 font-bold">
          <dt>Total payable</dt><dd className="font-mono text-primary">{moneyPKR(slip.total)}</dd>
        </div>
      </dl>
    </article>
  )
}
