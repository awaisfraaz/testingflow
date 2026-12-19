import * as React from 'react'
import { cn } from '@/lib/cn'

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline'
  size?: 'default' | 'sm' | 'lg'
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'default', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center rounded-input text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
          variant === 'primary' &&
            'bg-primary text-white hover:bg-primary-hover active:bg-primary-hover',
          variant === 'secondary' &&
            'bg-surface border border-border text-text hover:bg-gray-100',
          variant === 'danger' &&
            'bg-danger text-white hover:bg-danger/90 active:bg-danger/90',
          variant === 'ghost' && 'hover:bg-gray-100 text-text',
          variant === 'outline' && 'border border-border text-text hover:bg-gray-100',
          size === 'default' && 'h-10 px-4 py-2',
          size === 'sm' && 'h-9 rounded-md px-3',
          size === 'lg' && 'h-11 rounded-md px-8',
          className,
        )}
        {...props}
      />
    )
  },
)

Button.displayName = 'Button'
export { Button }
