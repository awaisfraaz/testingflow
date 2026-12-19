import * as React from 'react'
import { cn } from '@/lib/cn'

export function ScrollableTable({ children, label, className }: {
  children: React.ReactNode
  label: string
  className?: string
}) {
  const viewport = React.useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = React.useState(false)
  const hint = React.useId()

  React.useEffect(() => {
    const panel = viewport.current
    const table = panel?.firstElementChild
    if (!panel || !table) return
    const update = () => setOverflow(panel.scrollWidth > panel.clientWidth + 1)
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    observer.observe(table)
    update()
    return () => observer.disconnect()
  }, [])

  return (
    <div className={cn('min-w-0', className)}>
      {overflow && <p id={hint} className="border-b border-border px-3 py-1.5 text-xs text-muted">Scroll to see more columns.</p>}
      <div ref={viewport} tabIndex={overflow ? 0 : undefined} role={overflow ? 'region' : undefined}
        aria-label={overflow ? label : undefined} aria-describedby={overflow ? hint : undefined}
        className="overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
        {children}
      </div>
    </div>
  )
}

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  label: string
}

const Table = React.forwardRef<HTMLTableElement, TableProps>(({ label, className, ...props }, ref) => (
  <ScrollableTable label={label} className="data-table">
    <table ref={ref} aria-label={label} className={cn('w-full text-sm caption-bottom', className)} {...props} />
  </ScrollableTable>
))
Table.displayName = 'Table'
export { Table }

export interface TableHeaderProps extends React.HTMLAttributes<HTMLTableSectionElement> {}
const TableHeader = React.forwardRef<HTMLTableSectionElement, TableHeaderProps>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn('[&_tr]:border-b', className)} {...props} />
))
TableHeader.displayName = 'TableHeader'
export { TableHeader }

export interface TableBodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {}
const TableBody = React.forwardRef<HTMLTableSectionElement, TableBodyProps>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn('[&_tr:last-child]:border-0', className)} {...props} />
))
TableBody.displayName = 'TableBody'
export { TableBody }

export interface TableFooterProps extends React.HTMLAttributes<HTMLTableSectionElement> {}
const TableFooter = React.forwardRef<HTMLTableSectionElement, TableFooterProps>(({ className, ...props }, ref) => (
  <tfoot ref={ref} className={cn('border-t bg-gray-50/50', className)} {...props} />
))
TableFooter.displayName = 'TableFooter'
export { TableFooter }

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {}
const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(({ className, ...props }, ref) => (
  <tr ref={ref} className={cn('border-b transition-colors hover:bg-gray-50/50', className)} {...props} />
))
TableRow.displayName = 'TableRow'
export { TableRow }

export interface TableCellProps extends React.HTMLAttributes<HTMLTableCellElement> {
  colSpan?: number
}
const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(({ className, colSpan, ...props }, ref) => (
  <td ref={ref} colSpan={colSpan} className={cn('p-2.5 align-middle sm:p-4', className)} {...props} />
))
TableCell.displayName = 'TableCell'
export { TableCell }

export interface TableHeadProps extends React.HTMLAttributes<HTMLTableCellElement> {}
const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(({ className, ...props }, ref) => (
  <th ref={ref} scope="col" className={cn('h-10 px-2.5 text-left text-xs font-semibold text-muted uppercase tracking-wider sm:px-4', className)} {...props} />
))
TableHead.displayName = 'TableHead'
export { TableHead }

export interface TableCaptionProps extends React.HTMLAttributes<HTMLTableCaptionElement> {}
const TableCaption = React.forwardRef<HTMLTableCaptionElement, TableCaptionProps>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn('mt-4 text-xs text-muted', className)} {...props} />
))
TableCaption.displayName = 'TableCaption'
export { TableCaption }
