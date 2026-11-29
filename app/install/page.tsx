"use client"

import { useState } from "react"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Code, Bell, CheckCircle, Sparkles, Zap, Globe, ArrowRight, Mail } from "lucide-react"
import Link from "next/link"
import { motion } from "framer-motion"
import { toast } from "sonner"

export default function InstallPage() {
  const [email, setEmail] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubscribed, setIsSubscribed] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return

    setIsSubmitting(true)

    // Simulate API call - replace with actual newsletter signup
    await new Promise((resolve) => setTimeout(resolve, 1000))

    setIsSubscribed(true)
    setIsSubmitting(false)
    toast.success("You're on the list! We'll notify you when the VS Code extension launches.")
  }

  const webFeatures = [
    "Full-featured code editor with syntax highlighting",
    "AI-powered interviewer with real-time feedback",
    "200+ interview scenarios across all difficulty levels",
    "Detailed performance analytics and progress tracking",
    "No installation required - works in any browser",
  ]

  const comingSoonFeatures = [
    "Practice interviews directly in your IDE",
    "Seamless integration with your existing workflow",
    "Offline mode for practice anywhere",
    "Custom workspace configurations",
    "Deep VS Code integration with keybindings",
  ]

  return (
    <main className="bg-background min-h-screen">
      <Header />

      {/* Hero Section */}
      <section className="from-background via-card to-background bg-gradient-to-br pt-24 pb-12">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-4xl text-center">
            <Badge className="bg-neural/20 text-neural border-neural/30 mb-6">
              <Bell className="mr-1 h-3 w-3" />
              Coming Soon
            </Badge>
            <h1 className="font-heading text-foreground mb-6 text-4xl font-bold md:text-6xl">
              VS Code Extension
              <span className="text-gradient mt-2 block">Coming Soon</span>
            </h1>
            <p className="text-muted-foreground mx-auto mb-8 max-w-2xl text-xl">
              We're building a native VS Code extension to bring CodeSparring directly into your
              development environment. Get notified when it launches!
            </p>

            {/* Email Signup Form */}
            {!isSubscribed ? (
              <motion.form
                onSubmit={handleSubmit}
                className="mx-auto mb-8 flex max-w-md flex-col justify-center gap-4 sm:flex-row"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                <div className="relative flex-1">
                  <Mail className="text-muted-foreground absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="bg-card border-border text-foreground placeholder:text-muted-foreground focus:border-neural focus:ring-neural w-full rounded-lg border py-3 pr-4 pl-10 focus:ring-1 focus:outline-none"
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-neural hover:bg-neural/80 text-foreground px-6 py-3 font-semibold"
                >
                  {isSubmitting ? (
                    <span className="flex items-center">
                      <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent" />
                      Subscribing...
                    </span>
                  ) : (
                    <>
                      Notify Me
                      <Bell className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </motion.form>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-neural mb-8 flex items-center justify-center gap-2"
              >
                <CheckCircle className="h-6 w-6" />
                <span className="text-lg font-medium">You're on the list!</span>
              </motion.div>
            )}

            {/* CTA to Web Version */}
            <div className="flex flex-col justify-center gap-4 sm:flex-row">
              <Link href="/interview">
                <Button
                  size="lg"
                  className="bg-accent hover:bg-accent/80 text-foreground px-8 py-4 text-lg font-semibold"
                >
                  <Globe className="mr-2 h-5 w-5" />
                  Try Web Version Now
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Why Web First Section */}
      <section className="from-card to-background bg-gradient-to-b py-16">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-4xl">
            <h2 className="font-heading text-foreground mb-4 text-center text-3xl font-bold">
              Why Start with the Web?
            </h2>
            <p className="text-muted-foreground mx-auto mb-12 max-w-2xl text-center">
              Our web platform gives you the full CodeSparring experience right now, with no
              installation required.
            </p>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              {/* Web Platform */}
              <Card className="from-accent/10 to-accent/5 border-accent/30 bg-gradient-to-br">
                <CardContent className="p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="bg-accent flex h-10 w-10 items-center justify-center rounded-lg">
                      <Globe className="text-foreground h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-foreground text-xl font-semibold">Web Platform</h3>
                      <Badge className="bg-accent/20 text-accent-strong border-accent/30 text-xs">
                        Available Now
                      </Badge>
                    </div>
                  </div>
                  <ul className="space-y-3">
                    {webFeatures.map((feature, index) => (
                      <li key={index} className="text-muted-foreground flex items-start gap-2">
                        <CheckCircle className="text-accent-strong mt-0.5 h-5 w-5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href="/interview" className="mt-6 block">
                    <Button className="bg-accent hover:bg-accent/80 text-foreground w-full font-semibold">
                      Start Practicing
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>

              {/* VS Code Extension */}
              <Card className="bg-card/50 border-border">
                <CardContent className="p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="bg-neural/20 flex h-10 w-10 items-center justify-center rounded-lg">
                      <Code className="text-neural h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-foreground text-xl font-semibold">VS Code Extension</h3>
                      <Badge className="bg-neural/20 text-neural border-neural/30 text-xs">
                        Coming Soon
                      </Badge>
                    </div>
                  </div>
                  <ul className="space-y-3">
                    {comingSoonFeatures.map((feature, index) => (
                      <li key={index} className="text-muted-foreground flex items-start gap-2">
                        <Sparkles className="text-neural mt-0.5 h-5 w-5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="bg-neural/5 border-neural/20 mt-6 rounded-lg border p-4">
                    <p className="text-muted-foreground text-center text-sm">
                      <Zap className="text-neural mr-1 inline h-4 w-4" />
                      Sign up above to get early access
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="bg-background py-16">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-3xl">
            <h2 className="font-heading text-foreground mb-12 text-center text-3xl font-bold">
              Frequently Asked Questions
            </h2>

            <div className="space-y-6">
              <Card className="bg-card/50 border-border">
                <CardContent className="p-6">
                  <h3 className="text-foreground mb-2 text-lg font-semibold">
                    When will the VS Code extension be available?
                  </h3>
                  <p className="text-muted-foreground">
                    We're targeting Q1 2025 for our initial release. Sign up for notifications to be
                    among the first to try it.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-card/50 border-border">
                <CardContent className="p-6">
                  <h3 className="text-foreground mb-2 text-lg font-semibold">
                    Will my progress sync between web and VS Code?
                  </h3>
                  <p className="text-muted-foreground">
                    Yes! Your account, session history, and progress will seamlessly sync across
                    both platforms.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-card/50 border-border">
                <CardContent className="p-6">
                  <h3 className="text-foreground mb-2 text-lg font-semibold">
                    Is the web version the same as the extension?
                  </h3>
                  <p className="text-muted-foreground">
                    The web version has all the core features including the AI interviewer, code
                    editor, and feedback system. The extension will add deeper IDE integration and
                    offline capabilities.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  )
}
