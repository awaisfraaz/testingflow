import { useState } from 'react'
import { Search, ShieldCheck, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmployeeEditor, EmployeeStatusDialog } from '@/components/employee-form'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/context/AuthContext'
import { canApproveElectronicSlip } from '@/lib/staff-access'
import { formatPKTime } from '@/lib/utils'
import { useDemoState } from '@/services/demoStore'

type DialogMode = { kind: 'add' } | { kind: 'edit' | 'status'; id: string }

const statusVariant = { Active: 'exact', Suspended: 'secondary', Invited: 'fuzzy' } as const
const selectClass = 'h-10 rounded-input border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

export default function EmployeesPage() {
  const { employees, conversations } = useDemoState()
  const { user } = useAuth()
  const [dialog, setDialog] = useState<DialogMode | null>(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const selected = dialog && 'id' in dialog ? employees.find((employee) => employee.id === dialog.id) : undefined
  const query = search.trim().toLowerCase()

  const workload = new Map<string, number>()
  for (const conversation of conversations) {
    if (conversation.assignedTo && conversation.status !== 'resolved') {
      workload.set(conversation.assignedTo, (workload.get(conversation.assignedTo) ?? 0) + 1)
    }
  }
  const filtered = employees.filter((employee) =>
    [employee.name, employee.email].some((value) => value.toLowerCase().includes(query)) &&
    (roleFilter === 'All' || employee.role === roleFilter) &&
    (statusFilter === 'All' || employee.status === statusFilter),
  ).sort((first, second) => first.name.localeCompare(second.name))

  function saved(message: string) {
    setDialog(null)
    toast.success(message)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Employee Management</h1>
          <p className="text-sm text-muted">Manage staff accounts, conversation channels and Electronic Slip approval.</p>
        </div>
        <Button variant="primary" size="default" onClick={() => setDialog({ kind: 'add' })}>
          <UserPlus className="mr-2 h-4 w-4" /> Add employee
        </Button>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input aria-label="Search employees" placeholder="Search name or email…" value={search}
            onChange={(event) => setSearch(event.target.value)} className="pl-10" />
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Filter by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className={selectClass}>
            <option value="All">All roles</option><option>Admin</option><option>Salesperson</option>
          </select>
          <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={selectClass}>
            <option value="All">All statuses</option><option>Active</option><option>Suspended</option>
            {employees.some((employee) => employee.status === 'Invited') && <option>Invited</option>}
          </select>
        </div>
      </div>

      <Table label="Employees">
        <TableHeader><TableRow>
          <TableHead>Employee</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Channels</TableHead>
          <TableHead>Open conversations</TableHead><TableHead>Slip approval</TableHead><TableHead>Status</TableHead>
          <TableHead>Last signed in</TableHead><TableHead>Actions</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {!filtered.length && <TableRow><TableCell colSpan={9} className="h-36 text-center text-muted">No employees found.</TableCell></TableRow>}
          {filtered.map((employee) => (
            <TableRow key={employee.id}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-xs font-semibold">
                    {employee.name.charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <p className="whitespace-nowrap text-sm font-medium">{employee.name}</p>
                    {employee.id === user?.id && <p className="text-xs text-muted">Your account</p>}
                  </div>
                </div>
              </TableCell>
              <TableCell className="font-mono text-xs text-muted">{employee.email}</TableCell>
              <TableCell><Badge variant={employee.role === 'Admin' ? 'secondary' : 'info'}>{employee.role}</Badge></TableCell>
              <TableCell className="text-xs text-muted">{employee.role === 'Admin' || employee.channels.includes('Both') ? 'WhatsApp, Website' : employee.channels.join(', ') || '—'}</TableCell>
              <TableCell className="font-mono text-xs">{workload.get(employee.id) ?? 0}</TableCell>
              <TableCell className="text-xs">{canApproveElectronicSlip(employee) ? 'Allowed' : 'Unavailable'}</TableCell>
              <TableCell><Badge variant={statusVariant[employee.status]}>{employee.status}</Badge></TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted">{employee.lastActive ? formatPKTime(employee.lastActive) : '—'}</TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'edit', id: employee.id })}>Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => setDialog({ kind: 'status', id: employee.id })}>
                    {employee.status === 'Active' ? 'Suspend' : 'Activate'}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-primary" /> Staff access</CardTitle></CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div><p className="font-medium">Admin</p><p className="text-muted">Manages employees, catalog and inventory, and can approve Electronic Slips.</p></div>
          <div><p className="font-medium">Salesperson</p><p className="text-muted">Handles assigned channels and orders. Electronic Slip approval can be granted separately.</p></div>
          <p className="text-xs text-muted sm:col-span-2">Keep one active Admin. Suspensions retain earlier approvals and order records.</p>
        </CardContent>
      </Card>

      {(dialog?.kind === 'add' || (dialog?.kind === 'edit' && selected)) && (
        <EmployeeEditor employee={selected} user={user} close={() => setDialog(null)}
          saved={() => saved(selected ? 'Employee updated' : 'Employee added')} />
      )}
      {dialog?.kind === 'status' && selected && (
        <EmployeeStatusDialog employee={selected} user={user} close={() => setDialog(null)}
          saved={(active) => saved(active ? 'Employee activated' : 'Employee suspended')} />
      )}
    </div>
  )
}
