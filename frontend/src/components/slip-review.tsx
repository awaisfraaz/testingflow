import { useState, type FormEvent } from 'react'
import { ModalDialog } from '@/components/ui/dialog'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from '@/components/ui/toaster'
import { SlipDocument } from '@/components/slip-document'
import { checkSlipCatalog, effectiveSlipStatus, slipReviewHistory, slipStatuses } from '@/lib/electronic-slip'
import { approveSlip, canApproveSlip, canShareSlip, refreshSlipPricing, requestSlipChanges, useEmployees, voidSlip } from '@/services/demoStore'
import type { Conversation, Order, Product, Slip, SlipReviewEvent, User } from '@/types'

const actionLabels: Record<SlipReviewEvent['action'], string> = {
  generated: 'Prepared for approval', repriced: 'Catalog prices refreshed',
  changes_requested: 'Returned for correction', approved: 'Approved and shared', voided: 'Voided',
}
const reviewDate = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' })

export function SlipReview({ slip, conversation, order, products, user, close }: {
  slip: Slip
  conversation?: Conversation
  order?: Order
  products: Product[]
  user: User | null
  close: () => void
}) {
  const [mode, setMode] = useState<'changes' | 'void' | null>(null)
  const [reason, setReason] = useState('')
  const [customerNote, setCustomerNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const canReview = canApproveSlip(user)
  const status = effectiveSlipStatus(slip)
  const stillDraft = slip.status === 'draft' || slip.status === 'pending_approval'
  const canVoid = stillDraft || slip.status === 'changes_requested' || slip.status === 'sent'
  const issues = stillDraft ? checkSlipCatalog(slip, products) : []
  const priceOnly = issues.length > 0 && issues.every((issue) => issue.kind === 'price')
  const canRefresh = priceOnly && !slip.discount && !slip.taxPct && !slip.taxAmount && !slip.shipping
  const employees = useEmployees()
  const approver = employees.find((employee) => employee.id === slip.approvedBy)
  const customerLink = canShareSlip(slip) ? '/s/' + slip.publicToken : null
  const history = slipReviewHistory(slip, approver?.name)

  function choose(action: typeof mode) {
    setMode(action)
    setError(null)
    setReason('')
    setCustomerNote('')
  }

  async function approve() {
    setSaving(true)
    const approved = await approveSlip(slip.id, user)
    setSaving(false)
    if (approved) {
      setError(null)
      toast.success('Electronic Slip approved and posted to the demo conversation')
    } else setError('Approval could not be saved. Recheck the current draft.')
  }

  async function refreshPrices() {
    setSaving(true)
    const errorMessage = await refreshSlipPricing(slip.id, user)
    setSaving(false)
    setError(errorMessage)
    if (!errorMessage) toast.success('Draft prices refreshed. Review the updated total before approving.')
  }

  async function recordDecision(event: FormEvent) {
    event.preventDefault()
    if (!reason.trim() || !mode || saving) return
    setSaving(true)
    const errorMessage = mode === 'changes' ? await requestSlipChanges(slip.id, reason, user, customerNote)
      : await voidSlip(slip.id, user, reason) ? null : 'This Electronic Slip cannot be voided.'
    setSaving(false)
    if (errorMessage) setError(errorMessage)
    else {
      toast.success(mode === 'changes' ? 'Electronic Slip returned for correction' : 'Electronic Slip voided')
      choose(null)
    }
  }

  async function copyLink() {
    if (!customerLink) return
    try {
      await navigator.clipboard.writeText(new URL(customerLink, window.location.origin).href)
      toast.success('Link copied')
    } catch {
      toast.error('Copy the visible link from the field.')
    }
  }

  return (
    <ModalDialog wide title="Review Electronic Slip" close={close}
      description={slip.slipNo + ' · ' + slip.customer + ' · Revision ' + (slip.revision ?? 1)}>
      <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div><SlipDocument slip={slip} channel={conversation?.channel} phone={conversation?.customerPhone} /></div>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Review and approval</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <Badge variant={slipStatuses[status].variant}>{slipStatuses[status].label}</Badge>
              {approver && <p className="text-muted">Approved by {approver.name}{slip.sentAt && ' · ' + reviewDate.format(new Date(slip.sentAt))}</p>}
              {conversation && <Link to={'/conversations?conversation=' + conversation.id} className="block font-medium text-primary">Open source conversation</Link>}
              {stillDraft && (
                <>
                  <p className="font-medium">{issues.length ? 'Draft needs attention' : 'Quantities and prices match the current catalog.'}</p>
                  {!!issues.length && <ul className="space-y-2">
                    {issues.map((issue, index) => <li key={index} className="rounded-input border border-approval-border bg-approval-soft p-2 text-approval">
                      {issue.sku && <p className="font-mono font-semibold">{issue.sku}</p>}{issue.detail}
                    </li>)}
                  </ul>}
                  {status === 'expired' && <p className="text-muted">This draft expired. Return it for correction to prepare a new revision.</p>}
                  {!canReview && <p className="text-muted">An authorized employee must approve this Electronic Slip.</p>}
                </>
              )}
              {slip.status === 'changes_requested' && <p className="text-muted">Waiting for the inquiry to be reviewed again before a new revision is prepared.</p>}
            </CardContent>
          </Card>

          {customerLink && (
            <Card>
              <CardHeader><CardTitle className="text-sm">Customer link</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <input aria-label="Electronic Slip link" readOnly value={new URL(customerLink, window.location.origin).href}
                  className="w-full rounded-input border border-border p-2 text-xs" />
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={copyLink}>Copy link</Button>
                  <Link to={customerLink} className="text-xs font-medium text-primary">Open customer view</Link>
                </div>
              </CardContent>
            </Card>
          )}

          {error && <p role="alert" className="rounded-input border border-approval-border bg-approval-soft p-2 text-xs text-approval">{error}</p>}
          {mode ? (
            <form onSubmit={recordDecision} className="space-y-2 rounded-card border border-border p-3">
              <label htmlFor="review-reason" className="block text-sm font-medium">{mode === 'changes' ? 'Reason for returning' : 'Reason for voiding'}</label>
              <textarea id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={500}
                className="min-h-20 w-full rounded-input border border-border bg-surface p-2 text-sm" />
              <p className="text-xs text-muted">The reason is visible to staff in the review history.</p>
              {mode === 'changes' && (
                <>
                  <label htmlFor="customer-note" className="block text-sm font-medium">Message to customer (optional)</label>
                  <textarea id="customer-note" value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} maxLength={300}
                    className="min-h-16 w-full rounded-input border border-border bg-surface p-2 text-sm" />
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant={mode === 'void' ? 'danger' : 'primary'} size="sm" disabled={saving || !reason.trim()}>
                  {mode === 'changes' ? 'Return for correction' : 'Confirm void'}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => choose(null)}>Cancel</Button>
              </div>
            </form>
          ) : (
            <div className="space-y-2">
              {status === 'pending_approval' && !issues.length && (
                <Button variant="primary" size="default" className="w-full" disabled={saving || !canReview || !conversation} onClick={approve}>Approve &amp; send slip</Button>
              )}
              {canReview && status === 'pending_approval' && canRefresh && (
                <Button variant="primary" size="default" className="w-full" disabled={saving} onClick={refreshPrices}>Refresh draft prices</Button>
              )}
              {canReview && status === 'pending_approval' && priceOnly && !canRefresh && (
                <p className="text-xs text-muted">Return for correction to review the draft’s existing charges or discounts.</p>
              )}
              {canReview && stillDraft && (
                <Button variant="outline" size="sm" className="w-full" disabled={saving} onClick={() => choose('changes')}>Return for correction</Button>
              )}
              {canReview && canVoid && (
                <Button variant="outline" size="sm" className="w-full text-danger" disabled={saving} onClick={() => choose('void')}>Void Electronic Slip</Button>
              )}
              {order && <Link to={'/orders?order=' + order.id} className="block text-sm font-medium text-primary">View {order.orderNo}</Link>}
            </div>
          )}

          <Card>
            <CardHeader><CardTitle className="text-sm">Review history</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-3 text-xs">
                {[...history].reverse().map((event, index) => (
                  <li key={event.at + index}>
                    <p className="font-medium">{actionLabels[event.action]}</p>
                    <p className="text-muted">{event.actor} · {reviewDate.format(new Date(event.at))}</p>
                    {event.detail && <p className="mt-1 break-words">{event.detail}</p>}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </ModalDialog>
  )
}
