import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[10px] border border-transparent text-[15px] font-semibold whitespace-nowrap transition-colors select-none disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[var(--color-accent-hover)]",
        outline: "border-input hover:bg-muted",
        secondary: "bg-secondary text-secondary-foreground hover:bg-[var(--color-selected)]",
        ghost: "hover:bg-muted aria-expanded:bg-muted disabled:bg-transparent",
        destructive: "bg-[var(--color-danger-soft)] text-destructive hover:bg-[color-mix(in_srgb,var(--color-danger-soft),var(--color-danger)_12%)]",
        "ghost-destructive": "text-destructive hover:bg-[var(--color-danger-soft)]",
      },
      size: {
        default: "h-9 px-4 max-[959px]:h-11",
        sm: "h-9 px-3 max-[959px]:h-11",
        xs: "h-7 gap-1 rounded-md px-2.5 text-[13px] font-medium max-[959px]:h-9",
        xl: "h-11 px-5",
        icon: "size-11 text-muted-foreground hover:text-foreground",
        "icon-xs": "size-6 rounded-md text-muted-foreground hover:text-foreground [&_svg]:size-3.5",
        "icon-sm": "size-9 text-muted-foreground hover:text-foreground max-[959px]:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
