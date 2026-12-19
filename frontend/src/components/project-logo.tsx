import { cn } from '@/lib/cn'

export function ProjectLogo({ className, alt = '' }: { className?: string; alt?: string }) {
  return (
    <span className={cn('inline-flex aspect-square w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white', className)}>
      <img
        src={import.meta.env.BASE_URL + 'tijaratflow-logo.png'}
        alt={alt}
        width={1599}
        height={899}
        className="h-auto w-[166%] max-w-none shrink-0"
      />
    </span>
  )
}
