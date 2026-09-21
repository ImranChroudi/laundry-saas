import { cn } from "cn"
import type { LucideIcon } from "lucide-react"

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-4 py-14 text-center",
        className
      )}
    >
      <div className="animate-scale-in mb-2 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/10 to-info/10 ring-1 ring-primary/10">
        <Icon className="size-6 text-primary/70" />
      </div>
      <p className="font-heading text-base font-semibold">{title}</p>
      {description ? (
        <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  )
}

export { EmptyState }