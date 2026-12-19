import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toaster'
import { advanceFulfillment, updateShipmentDetails } from '@/services/demoStore'
import { canManageOrder, shipmentError } from '@/lib/order-workflow'
import { formatPKTime } from '@/lib/utils'
import type { Order, ShipmentDetails, User } from '@/types'

export function OrderFulfillment({ order, user }: { order: Order; user: User | null }) {
  const [editing, setEditing] = useState<'dispatch' | 'update' | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canManage = canManageOrder(user, order)
  const paid = order.paymentStatus === 'paid'
  const shipped = order.fulfillment === 'dispatched' || order.fulfillment === 'delivered'

  async function saveStatus(shipment?: ShipmentDetails) {
    const expected = order.fulfillment
    if (!canManage || !paid || saving) return
    setSaving(true)
    setError(null)
    try {
      const result = editing === 'update' && shipment
        ? await updateShipmentDetails(order.id, shipment, user)
        : await advanceFulfillment(order.id, expected, user, shipment) ? null : 'The order could not be updated. Check the current fulfillment status and stock.'
      if (result) setError(result)
      else {
        setEditing(null)
        toast.success(editing === 'update' ? 'Shipment details updated'
          : expected === 'pending' ? 'Order marked packed' : expected === 'packed' ? 'Order dispatched' : 'Order marked delivered')
      }
    } catch {
      setError('The fulfillment update could not be saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  function saveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const details = { courier: String(fields.get('courier') ?? ''), trackingNo: String(fields.get('tracking') ?? '') }
    const validation = shipmentError(details)
    if (validation) setError(validation)
    else void saveStatus(details)
  }

  async function copyTrackingLink() {
    try {
      await navigator.clipboard.writeText(new URL('/track/' + order.trackingToken, window.location.origin).href)
      toast.success('Tracking link copied')
    } catch {
      toast.error('Open the tracking page to copy its address.')
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Shipment and tracking</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {order.fulfillment === 'cancelled' ? <p className="text-muted">This order was cancelled.</p> : (
          <>
            {shipped && (
              <dl className="space-y-1.5">
                <div><dt className="text-xs text-muted">Courier</dt><dd>{order.courier ?? 'Not yet recorded'}</dd></div>
                <div><dt className="text-xs text-muted">Tracking number</dt><dd className="break-all font-mono">{order.trackingNo ?? 'Not yet recorded'}</dd></div>
                {order.shipmentUpdatedAt && <div><dt className="text-xs text-muted">Shipment details updated</dt><dd>{formatPKTime(order.shipmentUpdatedAt)}</dd></div>}
              </dl>
            )}
            {!paid && <p className="text-xs text-muted">Packing starts after the test payment is confirmed.</p>}
            {paid && (
              <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                <Link to={'/track/' + order.trackingToken} className="text-xs font-medium text-primary underline">View customer tracking</Link>
                <Button type="button" size="sm" variant="ghost" onClick={copyTrackingLink}>Copy tracking link</Button>
              </div>
            )}
            {error && <p role="alert" className="rounded-input bg-approval-soft p-2 text-xs text-approval">{error}</p>}
            {paid && canManage && (editing ? (
              <form className="space-y-3" key={editing} onSubmit={saveForm}>
                <label className="block space-y-1 text-xs font-medium">
                  Courier
                  <Input name="courier" defaultValue={order.courier ?? ''} maxLength={80} placeholder="Courier name (optional)" />
                </label>
                <label className="block space-y-1 text-xs font-medium">
                  Tracking number
                  <Input name="tracking" defaultValue={order.trackingNo ?? ''} maxLength={80} placeholder="Tracking number (optional)" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="primary" size="sm" disabled={saving}>
                    {saving ? 'Saving…' : editing === 'dispatch' ? 'Confirm dispatch' : 'Save shipment details'}
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={saving}
                    onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                {order.fulfillment === 'pending' && <Button variant="outline" size="sm" disabled={saving} onClick={() => saveStatus()}>Mark packed</Button>}
                {order.fulfillment === 'packed' && <Button variant="outline" size="sm" onClick={() => { setEditing('dispatch'); setError(null) }}>Dispatch</Button>}
                {order.fulfillment === 'dispatched' && <Button variant="outline" size="sm" disabled={saving} onClick={() => saveStatus()}>Mark delivered</Button>}
                {shipped && <Button variant="ghost" size="sm" onClick={() => { setEditing('update'); setError(null) }}>Edit shipment details</Button>}
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  )
}
