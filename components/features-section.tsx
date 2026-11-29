"use client"

import { motion } from "framer-motion"
import { FormatShowcase } from "@/components/landing/FormatShowcase"

/**
 * The formats section: every interview track and free course, each shown as a real capture of
 * the product. It replaced an orbit diagram and a tab list that described six formats, two of
 * which (system design rounds and full loops) are not interview rounds today.
 */
export function FeaturesSection() {
  return (
    <section id="features" className="bg-background relative px-4 py-20 sm:px-6 lg:px-12 lg:py-28">
      <div className="mx-auto w-full max-w-6xl">
        <motion.div
          className="mb-10 max-w-2xl lg:mb-14"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <p className="text-muted-foreground text-xs font-semibold tracking-[0.14em] uppercase">
            What&apos;s inside
          </p>
          <h2 className="font-heading text-foreground mt-3 text-[clamp(2rem,4vw,3rem)] leading-[1.1] font-bold tracking-[-0.03em] text-balance">
            Two interview tracks and three free courses
          </h2>
          <p className="text-muted-foreground mt-4 text-[clamp(0.95rem,1.4vw,1.05rem)] leading-relaxed">
            Every screen here is the product as it is today. Pick one, then open it.
          </p>
        </motion.div>
        <FormatShowcase />
      </div>
    </section>
  )
}
