import * as React from "react"
import { cn } from "cn"

// A filled field on surface-2: no border. Focus adds a gold outline.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-[14px] bg-surface-2 px-4 text-base text-ink transition-colors placeholder:text-ink-hint disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:outline-2 aria-invalid:outline-bad",
        className
      )}
      {...props}
    />
  )
}

export { Input }
