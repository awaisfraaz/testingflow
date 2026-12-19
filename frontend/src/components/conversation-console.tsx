import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { slipStatuses, effectiveSlipStatus } from '@/lib/electronic-slip'
import { availableStock } from '@/lib/catalog'
import { candidatesFor, inquiryStage, type WebInquiry } from '@/lib/web-inquiry'
import { moneyPKR, relativeTime } from '@/lib/utils'
import type { ConversationEvent } from '@/services/demoStore'
import type { AgentRun, Product, SkuAlias, Slip } from '@/types'

interface ConsoleProps {
  inquiry?: WebInquiry
  legacyRun?: AgentRun
  lastAssistantMessage?: string
  events: ConversationEvent[]
  products: Product[]
  aliases: SkuAlias[]
  slip?: Slip
  staffControlled: boolean
}

const fieldLabels: Record<string, string> = {
  brand: 'Brand', connector: 'Connector', length: 'Length', power: 'Power', model: 'Model', finish: 'Finish',
}
const matches = {
  exact: 'Exact match', alias: 'Alias match', specification: 'Specification match', selected: 'Customer selected',
} as const

function formatSpecification(field: string, value: string) {
  if (field === 'length') return value + ' m'
  if (field === 'power') return value + ' W'
  if (field === 'connector') return value === 'a-c' ? 'USB-A to USB-C' : 'USB-C to USB-C'
  return value
}

export function ConversationConsole({ inquiry, legacyRun, lastAssistantMessage, events, products, aliases, slip, staffControlled }: ConsoleProps) {
  const prompt = inquiry?.prompt
  const question = prompt ? prompt.message ?? lastAssistantMessage : undefined
  const stage = staffControlled ? 'Staff handling this conversation'
    : prompt ? inquiryStage[prompt.type]
    : slip?.status === 'pending_approval' ? 'Awaiting staff approval'
    : slip?.status === 'sent' ? 'Electronic Slip sent'
    : slip?.status === 'accepted' ? 'Electronic Slip accepted'
    : inquiry?.status === 'escalated' ? 'Waiting for staff follow-up'
    : inquiry?.status === 'closed' ? 'Inquiry closed'
    : slip?.status === 'voided' ? 'Electronic Slip voided'
    : undefined

  return (
    <aside id="agent-console" aria-label="Agent Console" tabIndex={-1}
      className="w-full min-w-0 scroll-mt-3 space-y-3 break-words xl:w-80 xl:shrink-0 xl:overflow-y-auto">
      {inquiry && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Agent Console</CardTitle>
            {stage && <p className="text-xs font-medium text-muted">{stage}</p>}
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {question && (
              <div className="rounded-input border border-border bg-bg p-3">
                <p className="mb-1 font-semibold">{staffControlled ? 'Paused clarification' : 'Current clarification'}</p>
                <p className="text-muted">{question}</p>
              </div>
            )}
            {inquiry.lines.length === 0 && <p className="text-muted">No products identified yet.</p>}
            {inquiry.lines.map((line, index) => {
              const product = products.find((item) => item.sku === line.sku)
              const candidateSkus = prompt?.line === index ? prompt.skus : undefined
              const candidates = line.sku || line.removed ? [] : candidateSkus
                ? products.filter((item) => candidateSkus.includes(item.sku) && item.status !== 'discontinued')
                : candidatesFor(line, { products, aliases })
              const slipItem = slip?.items.find((item) => item.sku === line.sku)
              const confirmed = line.confirmed ?? (slip && !line.removed ? line.requested : undefined)
              return (
                <section key={index} aria-label={product?.name ?? line.label} className="space-y-2 rounded-input border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <h3 className="font-semibold">{product?.name ?? line.label}</h3>
                    {line.removed ? <Badge variant="secondary">Removed</Badge>
                      : line.sku ? <Badge variant="exact">{line.matchType ? matches[line.matchType] : 'Matched SKU'}</Badge>
                      : <Badge variant="fuzzy">Needs clarification</Badge>}
                  </div>
                  {line.sku && <p className="font-mono text-muted">{line.sku}{product?.status === 'discontinued' ? ' · Discontinued' : ''}</p>}
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                    {Object.entries(line.criteria).map(([key, value]) => (
                      <div key={key} className="contents">
                        <dt className="text-muted">{fieldLabels[key] ?? key}</dt><dd className="break-words">{formatSpecification(key, value)}</dd>
                      </div>
                    ))}
                    <dt className="text-muted">Requested</dt><dd>{line.requested ? line.requested + ' ' + line.unit + 's' : 'Quantity needed'}</dd>
                    {confirmed !== undefined && <><dt className="text-muted">Confirmed</dt><dd>{confirmed} {line.unit}s</dd></>}
                    {!line.stockCheck && slipItem && <><dt className="text-muted">Slip unit price</dt><dd>{moneyPKR(slipItem.unitPrice)}</dd></>}
                    {line.stockCheck && (
                      <>
                        <dt className="text-muted">At last check</dt>
                        <dd>{line.stockCheck.available} {line.stockCheck.unit}s · {moneyPKR(line.stockCheck.unitPrice)} each</dd>
                      </>
                    )}
                  </dl>
                  {prompt?.type === 'stock' && prompt.line === index && (
                    <p className="font-medium text-approval">Waiting for consent to use {prompt.offered} {line.unit}s.</p>
                  )}
                  {candidates.length > 0 && (
                    <details>
                      <summary className="cursor-pointer text-primary">{candidates.length} candidate {candidates.length === 1 ? 'SKU' : 'SKUs'}</summary>
                      <ul className="mt-2 space-y-2">
                        {candidates.map((candidate) => (
                          <li key={candidate.id}>
                            <p className="font-medium">{candidate.name}</p>
                            <p className="font-mono text-muted">{candidate.sku} · {availableStock(candidate)} pieces in catalog</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </section>
              )
            })}
          </CardContent>
        </Card>
      )}

      {legacyRun && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Agent Console</CardTitle>
            <p className="text-xs text-muted">Recorded demo run · {legacyRun.id}</p>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              {Object.entries(legacyRun.extracted).map(([key, value]) => (
                <div key={key} className="contents"><dt className="text-muted">{key}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {legacyRun.missingInfo.length > 0 && <p className="text-danger">Missing {legacyRun.missingInfo.join(', ')}</p>}
            {legacyRun.clarificationsAsked.map((question) => <p key={question} className="text-muted">{question}</p>)}
            {legacyRun.matches.map((match) => (
              <div key={match.sku} className="space-y-1 border-t border-border pt-2">
                <p className="font-mono">{match.sku}</p>
                <p>{products.find((product) => product.sku === match.sku)?.name}</p>
                <Badge variant={match.matchType}>{match.matchType} · {match.confidence}%</Badge>
                <p className="text-muted">{match.stock} available at time of run · {moneyPKR(match.price)}</p>
              </div>
            ))}
            <details className="border-t border-border pt-2">
              <summary className="cursor-pointer font-medium text-primary">View recorded tool steps</summary>
              <ul className="mt-2 space-y-2">
                {legacyRun.steps.map((step, index) => (
                  <li key={step.tool + index}>{step.tool.replace(/_/g, ' ')} · {step.status} · {step.durationMs} ms</li>
                ))}
              </ul>
            </details>
          </CardContent>
        </Card>
      )}

      {slip && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Electronic Slip</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="font-mono">{slip.slipNo}</p>
            <p className="capitalize text-muted">{slipStatuses[effectiveSlipStatus(slip)].label} · {moneyPKR(slip.total)}</p>
            <Link to={'/e-slips?slip=' + slip.id} className="font-medium text-primary">Review Electronic Slip</Link>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Conversation activity</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-xs">
          {events.length ? (
            <details>
              <summary className="cursor-pointer font-medium text-primary">View activity ({events.length})</summary>
              <ol className="mt-3 space-y-3 border-l border-border pl-3">
                {[...events].reverse().map((event) => (
                  <li key={event.id} className="space-y-1">
                    <p className="font-medium">{event.label}</p>
                    <p className="text-muted">{event.actor} · {relativeTime(event.at)}</p>
                    {event.detail && <p className="text-muted">{event.detail}</p>}
                  </li>
                ))}
              </ol>
            </details>
          ) : <p className="text-muted">No new activity recorded.</p>}
        </CardContent>
      </Card>
    </aside>
  )
}
