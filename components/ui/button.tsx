import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-control font-semibold whitespace-nowrap select-none transition-[scale,background-color,opacity] duration-150 active:scale-[0.97] active:duration-75 motion-reduce:active:scale-100 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-action text-primary-foreground hover:bg-action-hover disabled:bg-fill-strong disabled:text-soft",
        outline:
          "bg-fill text-ink hover:bg-fill-strong contrast-more:border contrast-more:border-ink aria-pressed:bg-action aria-pressed:text-primary-foreground aria-pressed:hover:bg-action-hover disabled:opacity-45",
        link: "text-ink hover:bg-fill contrast-more:underline disabled:opacity-45",
      },
      size: {
        default: "h-11 px-5 text-base",
        sm: "h-9 px-4 text-sm",
        text: "-mx-2.5 h-9 px-2.5 text-sm",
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
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
