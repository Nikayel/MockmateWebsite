import Image from "next/image"
import type { ReactNode } from "react"
import { Lock } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * A browser window around a real capture of the product. The URL is the page the capture came
 * from, so a visitor can open the same screen. Elevation comes from --shadow-product, which each
 * theme defines.
 */
export function ProductFrame({
  url,
  children,
  className,
}: {
  url: string
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "bg-card relative overflow-hidden rounded-xl [box-shadow:var(--shadow-product)]",
        className
      )}
    >
      <div className="border-border bg-muted/70 flex h-9 items-center gap-3 border-b px-3">
        <div className="flex shrink-0 gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="bg-border size-2.5 rounded-full" />
          ))}
        </div>
        <div className="border-border bg-background text-muted-foreground mx-auto flex h-6 max-w-md min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border px-2.5 font-mono text-[11px]">
          <Lock className="size-3 shrink-0 opacity-60" aria-hidden />
          <span className="truncate">{url}</span>
        </div>
        <div className="w-[42px] shrink-0" aria-hidden />
      </div>
      <div className="relative aspect-[16/10] overflow-hidden">{children}</div>
    </div>
  )
}

/**
 * One capture in both themes. The hidden one is display:none, and lazy images that are not
 * displayed are never fetched, so a visitor downloads only their theme's file.
 */
export function ThemedShot({
  name,
  alt,
  sizes,
  className,
}: {
  /** File stem in public/landing/product, without the -light/-dark suffix. */
  name: string
  alt: string
  sizes: string
  className?: string
}) {
  return (
    <>
      <Image
        src={`/landing/product/${name}-light.jpg`}
        alt={alt}
        fill
        sizes={sizes}
        className={cn("object-cover object-top dark:hidden", className)}
      />
      <Image
        src={`/landing/product/${name}-dark.jpg`}
        alt={alt}
        fill
        sizes={sizes}
        className={cn("hidden object-cover object-top dark:block", className)}
      />
    </>
  )
}
