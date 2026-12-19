import { Check } from 'lucide-react'
import { orderTimeline } from '@/lib/order-workflow'
import { formatPKTime } from '@/lib/utils'
import type { Order } from '@/types'

export function OrderTimeline({ order }: { order: Order }) {
  if (order.fulfillment === 'cancelled') {
    return <p className="rounded-input border border-border bg-bg p-3 text-sm">This order was cancelled.</p>
  }

  return (
    <ol aria-label="Fulfillment progress" className="space-y-3">
      {orderTimeline(order).map((step, index) => (
        <li key={step.stage} aria-current={step.status === 'current' ? 'step' : undefined} className="flex items-start gap-3">
          <span aria-hidden className={'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ' +
            (step.status === 'current' ? 'border-primary bg-primary text-white'
              : step.status === 'done' ? 'border-primary/20 bg-primary/10 text-primary' : 'border-border bg-bg text-muted')}>
            {step.status === 'done' ? <Check className="h-4 w-4" /> : index + 1}
          </span>
          <div className="min-w-0">
            <p className={'text-sm font-medium ' + (step.status === 'upcoming' ? 'text-muted' : 'text-text')}>{step.label}</p>
            {step.at && <time className="block text-xs text-muted" dateTime={step.at}>{formatPKTime(step.at)}</time>}
          </div>
        </li>
      ))}
    </ol>
  )
}
