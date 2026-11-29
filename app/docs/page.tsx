"use client"

import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import {
  Bug,
  GraduationCap,
  FileText,
  MessageSquare,
  BarChart3,
  Code,
  ArrowRight,
  ExternalLink,
  Keyboard,
} from "lucide-react"
import { motion } from "framer-motion"
import Link from "next/link"

const quickStart = [
  {
    step: "01",
    title: "Start a debugging round",
    desc: "Open a round at /interview?track=debugging. The first round needs no account.",
    href: "/interview?track=debugging",
    icon: Bug,
  },
  {
    step: "02",
    title: "Run the tests and talk it through",
    desc: "Run the tests, then explain your fix to Sable, the interviewer.",
    href: "/rounds",
    icon: MessageSquare,
  },
  {
    step: "03",
    title: "Submit and read the report",
    desc: "Submit when you are done. The report scores the round on four criteria.",
    href: "/samples",
    icon: FileText,
  },
  {
    step: "04",
    title: "Keep going with the free courses",
    desc: "Learn Python, Data Engineering and System Design at /learn.",
    href: "/learn",
    icon: GraduationCap,
  },
]

const features = [
  {
    icon: MessageSquare,
    title: "AI Interviewer",
    items: ["Natural conversation flow", "Contextual hints", "Real-time code review"],
  },
  {
    icon: Code,
    title: "Coding Challenges",
    items: ["Arrays & strings", "Data structures", "Dynamic programming"],
  },
  {
    icon: BarChart3,
    title: "Analytics",
    items: ["Time complexity analysis", "Code quality metrics", "Progress tracking"],
  },
]

const shortcuts = [
  { key: "Ctrl+Enter", action: "Run Code" },
  { key: "Ctrl+H", action: "Request Hint" },
  { key: "Ctrl+Shift+Enter", action: "Submit Solution" },
  { key: "Esc", action: "Pause Session" },
]

export default function DocsPage() {
  return (
    <main className="bg-background min-h-screen">
      <Header />

      {/* Hero Section */}
      <section className="border-border border-b pt-32 pb-16 md:pt-40 md:pb-20">
        <div className="container mx-auto max-w-3xl px-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="font-heading text-foreground mb-5 text-[clamp(2.25rem,4.5vw,3.25rem)] leading-[1.08] font-semibold tracking-[-0.03em]">
              Get started
            </h1>
            <p className="text-muted-foreground mx-auto max-w-2xl text-base leading-7 sm:text-lg sm:leading-8">
              Four steps from your first debugging round to the free courses.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Quick Start - Horizontal flow */}
      <section className="bg-background py-24">
        <div className="container mx-auto px-4">
          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-muted-foreground mb-12 text-sm tracking-widest uppercase"
          >
            Quick Start
          </motion.p>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
            {quickStart.map((item, index) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className="relative"
              >
                <div className="text-muted-foreground mb-4 text-sm font-semibold">{item.step}</div>
                <div className="mb-2 flex items-center gap-3">
                  <item.icon className="text-accent-strong h-5 w-5" />
                  <h3 className="text-foreground text-lg font-semibold">
                    <Link href={item.href} className="hover:underline">
                      {item.title}
                    </Link>
                  </h3>
                </div>
                <p className="text-muted-foreground text-sm">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features - Clean list */}
      <section className="bg-background border-border border-t py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-4xl">
            <motion.p
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="text-muted-foreground mb-12 text-sm tracking-widest uppercase"
            >
              Core Features
            </motion.p>

            <div className="grid grid-cols-1 gap-12 md:grid-cols-3">
              {features.map((feature, index) => (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                >
                  <feature.icon className="text-accent-strong mb-4 h-8 w-8" />
                  <h3 className="text-foreground mb-4 text-xl font-semibold">{feature.title}</h3>
                  <ul className="space-y-2">
                    {feature.items.map((item) => (
                      <li key={item} className="text-muted-foreground flex items-center gap-2">
                        <span className="bg-neural h-1 w-1 rounded-full" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Keyboard Shortcuts */}
      <section className="bg-background border-border border-t py-24">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-2xl">
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="mb-12 flex items-center gap-3"
            >
              <Keyboard className="text-muted-foreground h-5 w-5" />
              <p className="text-muted-foreground text-sm tracking-widest uppercase">
                Keyboard Shortcuts
              </p>
            </motion.div>

            <div className="space-y-4">
              {shortcuts.map((shortcut, index) => (
                <motion.div
                  key={shortcut.key}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.05 }}
                  className="border-border flex items-center justify-between border-b py-3"
                >
                  <span className="text-muted-foreground">{shortcut.action}</span>
                  <kbd className="bg-card text-muted-foreground rounded px-3 py-1 font-mono text-sm">
                    {shortcut.key}
                  </kbd>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-background border-border border-t py-24">
        <div className="container mx-auto px-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="font-heading text-foreground mb-4 text-3xl font-semibold">
              Ready to practice?
            </h2>
            <p className="text-muted-foreground mx-auto mb-8 max-w-md">
              Start a debugging round. The first one needs no account.
            </p>
            <div className="flex flex-col justify-center gap-4 sm:flex-row">
              <Button asChild size="lg" className="rounded-full px-8">
                <Link href="/interview?track=debugging">
                  Start free
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-8">
                <Link href="/samples">
                  View samples
                  <ExternalLink className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      <Footer />
    </main>
  )
}
