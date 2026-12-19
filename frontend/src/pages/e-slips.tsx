import { useState } from 'react'
import { Search } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { SlipReview } from '@/components/slip-review'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/context/AuthContext'
import { useDemoState } from '@/services/demoStore'
import { effectiveSlipStatus, slipStatuses } from '@/lib/electronic-slip'
import { formatDate, moneyPKR, relativeTime } from '@/lib/utils'
import type { Slip } from '@/types'

const filters = ['all', 'draft', 'pending_approval', 'changes_requested', 'sent', 'accepted', 'expired', 'voided'] as const

export default function ESslipsPage() {
  const { employees, slips, conversations, orders, products } = useDemoState()
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const statusFilter = filters.find((filter) => filter === params.get('status')) ?? 'all'
  const ownOnly = params.get('scope') === 'mine'
  const assigned = new Set(conversations.filter((conversation) => conversation.assignedTo === user?.id).map((conversation) => conversation.id))

  function changeSlipParam(key: string, value?: string) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const selected = slips.find((slip) => slip.id === params.get('slip'))
  const selectedConversation = conversations.find((conversation) => conversation.id === selected?.conversationId)
  const linkedOrder = orders.find((order) => order.slipId === selected?.id)
  const query = search.trim().toLowerCase()

  function filterValue(slip: Slip) {
    const status = effectiveSlipStatus(slip)
    return status === 'converted' ? 'accepted' : status
  }

  const filtered = slips.filter((slip) =>
    (!ownOnly || assigned.has(slip.conversationId)) && (statusFilter === 'all' || statusFilter === filterValue(slip)) &&
    [slip.slipNo, slip.customer, ...slip.items.flatMap((item) => [item.sku, item.description])]
      .some((value) => value.toLowerCase().includes(query)),
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-text">Electronic Slips</h1>
        <p className="text-sm text-muted">Review drafts from customer inquiries and approve them for delivery.</p>
      </div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="relative min-w-60 max-w-md flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input aria-label="Search Electronic Slips" placeholder="Search slip number, customer or SKU…" value={search}
            onChange={(event) => setSearch(event.target.value)} className="pl-10" />
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filter slips by status">
          {filters.map((filter) => (
            <button type="button" key={filter} aria-pressed={statusFilter === filter} onClick={() => changeSlipParam('status', filter)}
              className={'rounded-full border px-3 py-1.5 text-xs ' + (statusFilter === filter
                ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-muted hover:bg-gray-100')}>
              {filter === 'all' ? 'All' : slipStatuses[filter].label}
            </button>
          ))}
        </div>
      </div>

      {ownOnly && <p className="text-xs text-muted">Your assigned conversations only · <button type="button"
        className="text-primary underline" onClick={() => changeSlipParam('scope')}>Show all</button></p>}

      <Table label="Electronic Slips">
        <TableHeader><TableRow>
          <TableHead>Slip no</TableHead><TableHead>Created</TableHead><TableHead>Customer</TableHead><TableHead>Items</TableHead>
          <TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead><TableHead>Valid until</TableHead>
          <TableHead>Channel</TableHead><TableHead>Approved by</TableHead><TableHead>Actions</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {!filtered.length && <TableRow><TableCell colSpan={10} className="h-48 text-center text-muted">No slips found.</TableCell></TableRow>}
          {filtered.map((slip) => {
            const status = filterValue(slip)
            const conversation = conversations.find((item) => item.id === slip.conversationId)
            return (
              <TableRow key={slip.id}>
                <TableCell className="whitespace-nowrap font-mono text-xs">{slip.slipNo}</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted">{relativeTime(slip.createdAt)}</TableCell>
                <TableCell className="text-sm">{slip.customer}</TableCell>
                <TableCell className="font-mono text-xs">{slip.items.length}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-mono text-xs">{moneyPKR(slip.total)}</TableCell>
                <TableCell><Badge variant={slipStatuses[status].variant} className="whitespace-nowrap">{slipStatuses[status].label}</Badge></TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted">{formatDate(slip.validUntil)}</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted">{conversation?.channel === 'whatsapp' ? 'WhatsApp' : conversation ? 'Website chat' : '—'}</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted">{employees.find((item) => item.id === slip.approvedBy)?.name ?? '—'}</TableCell>
                <TableCell><Button variant="ghost" size="sm" onClick={() => changeSlipParam('slip', slip.id)}>Review</Button></TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      {selected && <SlipReview key={selected.id} slip={selected} conversation={selectedConversation} order={linkedOrder}
        products={products} user={user} close={() => changeSlipParam('slip')} />}
    </div>
  )
}
