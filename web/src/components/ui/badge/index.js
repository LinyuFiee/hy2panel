import { cva } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-[5px] border px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        destructive: 'border-destructive/45 bg-destructive/8 text-destructive',
        outline: 'border-border bg-transparent text-muted-foreground',
        success: 'border-success/45 bg-[var(--seal-wash)] text-success',
        warning: 'border-warning/45 bg-warning/10 text-warning'
      }
    },
    defaultVariants: { variant: 'default' }
  }
)
