"use client"

import { useEffect, useRef, useState } from "react"
import { Maximize2, X } from "lucide-react"

/**
 * Framed editorial illustration for `/learn` lessons. Renders a semantic `<figure>` +
 * `<figcaption>` server-side on a seamless warm parchment canvas (no `mix-blend-multiply`
 * seam in light mode; recessed warm vellum framing in dark mode) and upgrades to a
 * native `<dialog>` click-to-zoom lightbox on interaction.
 */
export function EditorialFigure({ src, alt }: { src: string; alt?: string }) {
  const [open, setOpen] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !open) return
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal()
      } else {
        dialog.setAttribute("open", "")
      }
    }
    const handleBackdropClick = (e: MouseEvent) => {
      if (e.target === dialog) {
        if (dialog.open && typeof dialog.close === "function") dialog.close()
        setOpen(false)
      }
    }
    dialog.addEventListener("click", handleBackdropClick)
    return () => dialog.removeEventListener("click", handleBackdropClick)
  }, [open])

  const close = () => {
    const dialog = dialogRef.current
    if (dialog?.open && typeof dialog.close === "function") {
      dialog.close()
    }
    setOpen(false)
  }

  return (
    <figure className="border-border/80 bg-card/60 my-5 overflow-hidden rounded-xl border shadow-xs">
      <div className="group relative">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Inspect full-size diagram"
          className="focus-visible:ring-accent/60 block w-full cursor-zoom-in text-left focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
        >
          <div className="bg-[#FAF7F2] dark:bg-[#E2DCD0] dark:ring-1 dark:ring-black/15 dark:brightness-[0.88] dark:contrast-[1.03] dark:ring-inset">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt ?? ""}
              loading="lazy"
              decoding="async"
              className="mx-auto block h-auto max-h-[380px] w-full object-contain sm:max-h-[440px]"
            />
          </div>
          <span
            aria-hidden="true"
            className="border-border/80 bg-card/90 text-foreground/85 pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium opacity-0 shadow-xs transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none"
          >
            <Maximize2 className="h-3 w-3" />
            Expand
          </span>
        </button>
      </div>
      {alt && (
        <figcaption className="border-border/60 bg-muted/25 text-muted-foreground border-t px-4 py-2 text-xs leading-relaxed">
          <span className="text-accent-strong/80 mr-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase">
            FIG.
          </span>
          {alt}
        </figcaption>
      )}

      {open && (
        <dialog
          ref={dialogRef}
          aria-label={alt ? `Full-size diagram: ${alt}` : "Full-size diagram"}
          onClose={() => setOpen(false)}
          className="border-border bg-card m-auto max-h-[94vh] max-w-[94vw] overflow-hidden rounded-xl border p-0 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-xs"
        >
          <div className="relative flex flex-col">
            <button
              type="button"
              onClick={close}
              aria-label="Close full-size diagram"
              className="border-border/80 bg-card/90 text-foreground hover:bg-muted focus-visible:ring-accent/60 absolute top-3 right-3 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="bg-[#FAF7F2] p-2 sm:p-4 dark:bg-[#E2DCD0] dark:ring-1 dark:ring-black/15 dark:brightness-[0.88] dark:contrast-[1.03] dark:ring-inset">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={alt ?? ""}
                className="mx-auto block max-h-[80vh] w-auto max-w-[90vw] object-contain"
              />
            </div>
            {alt && (
              <p className="border-border/60 bg-muted/25 text-muted-foreground border-t px-4 py-2.5 text-xs leading-relaxed">
                <span className="text-accent-strong/80 mr-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase">
                  FIG.
                </span>
                {alt}
              </p>
            )}
          </div>
        </dialog>
      )}
    </figure>
  )
}
