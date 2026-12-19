import * as React from 'react'
import { cn } from '@/lib/cn'

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: string
}

const variantClasses: Record<string, string> = {
  default: 'border-transparent bg-primary text-white',
  secondary: 'border-transparent bg-bg text-text',
  danger: 'border-transparent bg-danger/10 text-danger',
  success: 'border-transparent bg-success/10 text-success',
  warning: 'border-transparent bg-approval-soft text-approval',
  info: 'border-transparent bg-primary-soft text-info',
  exact: 'border-transparent bg-success/10 text-success',
  alias: 'border-transparent bg-primary-soft text-info',
  fuzzy: 'border-transparent bg-accent/30 text-approval',
  'ai-accent': 'border-transparent bg-primary-soft text-primary',
  primary: 'border-transparent bg-primary text-white',
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(({ className, variant = 'default', ...props }, ref) => (
  <span
    ref={ref}
    className={cn(
      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
      variantClasses[variant],
      className,
    )}
    {...props}
  />
))

Badge.displayName = 'Badge'
export { Badge }
