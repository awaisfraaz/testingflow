import { useState, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from '@radix-ui/react-dialog'
import { Button } from './button'

export function ModalDialog({ title, description, close, children, wide = false, headerAction }: {
  title: string
  description: string
  close: () => void
  children: ReactNode
  wide?: boolean
  headerAction?: ReactNode
}) {
  const [opener] = useState(() => document.activeElement)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
        <DialogContent onCloseAutoFocus={(event) => {
          if (opener instanceof HTMLElement && opener.isConnected) {
            event.preventDefault()
            opener.focus({ preventScroll: true })
          }
        }} className={'fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-lg ' +
          (wide ? 'max-w-5xl' : 'max-w-xl')}>
          <div className={'flex items-start justify-between gap-3 ' + (wide ? 'border-b border-border p-4' : 'px-5 pt-5 sm:px-6 sm:pt-6')}>
            <div className="min-w-0 break-words">
              <DialogTitle className={wide ? 'text-sm font-semibold' : 'text-base font-semibold'}>{title}</DialogTitle>
              <DialogDescription className={'mt-1 text-muted ' + (wide ? 'text-xs' : 'text-sm')}>{description}</DialogDescription>
              {headerAction}
            </div>
            {wide && <DialogClose asChild><Button type="button" variant="ghost" size="sm">Close</Button></DialogClose>}
          </div>
          <div className={'min-h-0 overflow-y-auto ' + (wide ? '' : 'p-5 pt-4 sm:p-6 sm:pt-4')}>{children}</div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  )
}
export function DialogFormActions({ label, busy, error, danger }: { label: string; busy: boolean; error?: string | null; danger?: boolean }) {
  return (
    <>
      {error && <p role="alert" className="rounded-input border border-approval-border bg-approval-soft p-3 text-sm text-approval">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <DialogClose asChild><Button type="button" variant="outline" size="default" disabled={busy}>Cancel</Button></DialogClose>
        <Button type="submit" variant={danger ? 'danger' : 'primary'} size="default" disabled={busy}>{busy ? 'Saving…' : label}</Button>
      </div>
    </>
  )
}
