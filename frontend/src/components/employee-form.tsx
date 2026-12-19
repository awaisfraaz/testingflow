import { useState, type FormEvent } from 'react'
import { DialogFormActions, ModalDialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { saveEmployee, setEmployeeStatus } from '@/services/demoStore'
import type { Role, User } from '@/types'

const salesChannels = ['WhatsApp', 'Website'] as const
const selectStyle = 'h-10 w-full rounded-input border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

export function EmployeeEditor({ employee, user, close, saved }: {
  employee?: User
  user: User | null
  close: () => void
  saved: () => void
}) {
  const [role, setRole] = useState<Role>(employee?.role ?? 'Salesperson')
  const [channels, setChannels] = useState<User['channels']>(() => employee?.channels ?? [...salesChannels])
  const [approval, setApproval] = useState(employee?.canApproveSlips === true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function changeChannel(channel: typeof salesChannels[number], checked: boolean) {
    setChannels((previous) => {
      const choices = previous.includes('Both') ? [...salesChannels] : previous
      return checked ? [...choices, channel] : choices.filter((value) => value !== channel)
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const issue = await saveEmployee(employee?.id ?? null, {
        name: String(data.get('name') ?? ''), email: String(data.get('email') ?? ''),
        role, channels, canApproveSlips: approval,
      }, String(data.get('password') ?? ''), user)
      if (issue) setError(issue)
      else saved()
    } catch {
      setError('The account could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalDialog title={employee ? 'Edit employee' : 'Add employee'}
      description={employee ? 'Update this account’s details and access.' : 'Create an account for the local staff demo.'} close={close}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1 text-sm font-medium">Full name
          <Input name="name" defaultValue={employee?.name} required maxLength={80} autoComplete="off" />
        </label>
        <label className="block space-y-1 text-sm font-medium">Work email
          <Input name="email" type="email" defaultValue={employee?.email} required maxLength={254} autoComplete="off" />
        </label>
        <label className="block space-y-1 text-sm font-medium">Role
          <select className={selectStyle} value={role} onChange={(event) => setRole(event.target.value as Role)}>
            <option value="Salesperson">Salesperson</option><option value="Admin">Admin</option>
          </select>
        </label>
        {role === 'Salesperson' ? (
          <div className="space-y-3 rounded-input border border-border p-3">
            <fieldset className="flex flex-wrap gap-3">
              <legend className="mb-2 text-sm font-medium">Conversation channels</legend>
              {salesChannels.map((channel) => (
                <label key={channel} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={channels.includes(channel) || channels.includes('Both')}
                    onChange={(event) => changeChannel(channel, event.target.checked)} /> {channel}
                </label>
              ))}
            </fieldset>
            <label className="flex items-center gap-2 border-t border-border pt-2 text-sm">
              <input type="checkbox" checked={approval} onChange={(event) => setApproval(event.target.checked)} />
              Approve Electronic Slips
            </label>
          </div>
        ) : <p className="rounded-input bg-bg p-3 text-sm text-muted">Admins can manage both channels and approve Electronic Slips.</p>}
        <label className="block space-y-1 text-sm font-medium">
          {employee ? 'New demo password (optional)' : 'Demo password'}
          <Input name="password" type="password" autoComplete="new-password" required={!employee} minLength={8} maxLength={128} />
        </label>
        <p className="text-xs text-muted">Use a password created for this demo. Changing it ends the employee’s current sessions.</p>
        <DialogFormActions label={employee ? 'Save employee' : 'Add employee'} busy={busy} error={error} />
      </form>
    </ModalDialog>
  )
}

export function EmployeeStatusDialog({ employee, user, close, saved }: {
  employee: User
  user: User | null
  close: () => void
  saved: (active: boolean) => void
}) {
  const suspend = employee.status === 'Active'
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const issue = await setEmployeeStatus(employee.id, suspend ? 'Suspended' : 'Active', user)
      if (issue) setError(issue)
      else saved(!suspend)
    } catch {
      setError('The account status could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalDialog title={suspend ? 'Suspend employee' : 'Activate employee'}
      description={suspend
        ? employee.name + ' will be signed out and their open conversation assignments will return to the queue.'
        : employee.name + ' can sign in again with their current demo password.'} close={close}>
      <form className="space-y-3" onSubmit={submit}>
        <DialogFormActions label={suspend ? 'Suspend employee' : 'Activate employee'} busy={busy} error={error} danger={suspend} />
      </form>
    </ModalDialog>
  )
}
