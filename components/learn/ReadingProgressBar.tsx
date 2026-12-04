"use client"

import { useEffect, useState } from "react"

/**
 * Subtle 2px reading-progress hairline along the top of public `/learn` lesson pages.
 * Client leaf so `PublicLessonArticle` remains a pure Server Component; degrades to hidden at 0%.
 */
export function ReadingProgressBar() {
  const [percent, setPercent] = useState(0)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight
      if (scrollHeight <= 0) {
        setPercent(0)
        return
      }
      const next = Math.min(100, Math.max(0, (window.scrollY / scrollHeight) * 100))
      setPercent(next)
    }
    const onScroll = () => {
      if (raf === 0) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [])

  if (percent <= 1) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 bg-transparent"
    >
      <div
        className="bg-accent h-full transition-[width] duration-150 motion-reduce:transition-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
