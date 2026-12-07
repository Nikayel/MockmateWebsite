"use client"

import { Suspense, useState, useEffect } from "react"
import {
  Menu,
  X,
  User,
  LayoutDashboard,
  Clock,
  Bug,
  Cpu,
  LogOut,
  Map,
  Brain,
  GraduationCap,
  FlaskConical,
  ChevronDown,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut } from "@/lib/auth"
import { useAuth } from "@/lib/auth-context"
import { InterviewNavTrackSync } from "@/components/interview/InterviewNavTrackSync"
import { interviewTrackPath, type InterviewTrackId } from "@/components/interview/interview-tracks"
import { labsNavIsActive } from "@/components/labs/labs-tracks"
import { isLearnPath } from "@/components/learn/learn-tracks"
import { LearnTrackDialog } from "@/components/learn/LearnTrackPicker"
import { LEARN_HUB_PATH } from "@/lib/tutorials/lesson-routes"
import { NotificationBell } from "@/components/notification-bell"
import { Sparra } from "@/components/brand/Sparra"
import { ThemeToggle } from "@/components/ThemeToggle"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** What a nav entry needs beyond the pathname: the interview tabs differ only by `?track=`. */
type NavContext = { interviewTrack: InterviewTrackId | null }
type IsActive = (pathname: string, context: NavContext) => boolean

const debuggingIsActive: IsActive = (_, { interviewTrack }) => interviewTrack === "debugging"
const dsaIsActive: IsActive = (_, { interviewTrack }) => interviewTrack === "dsa"

type MarketingNavItem = {
  label: string
  href: string
  isActive: IsActive
}

// Which picker window a "picker" nav entry opens.
type AppNavPickerId = "learn"

// Two kinds of nav entry, told apart by `kind` so the render has one branch instead
// of a hand-written exception per hub. Interview and Learn are multi-track hubs
// rather than single destinations, so their entries open a picker window; every
// other entry is a plain link.
type AppNavItem =
  | {
      kind: "link"
      label: string
      href: string
      icon: LucideIcon
      isActive: IsActive
    }
  | {
      kind: "picker"
      label: string
      picker: AppNavPickerId
      icon: LucideIcon
      isActive: IsActive
    }

// Single source of truth for the logged-in product nav, links and pickers in one
// ordered list. Desktop renders these as a label-only segmented control (icons read
// as template-y noise at seven items), while mobile keeps the icons to aid vertical
// scanning — both map from this one list so the two menus, and their active states,
// can never drift apart.
const APP_NAV: AppNavItem[] = [
  {
    kind: "link",
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    isActive: (pathname) => pathname.startsWith("/dashboard"),
  },
  {
    // Debugging is the core round, so it gets its own tab and comes first. It used to share an
    // "Interview" picker with DSA, which put a choice in front of every visit.
    kind: "link",
    label: "Debugging",
    href: interviewTrackPath("debugging"),
    icon: Bug,
    isActive: debuggingIsActive,
  },
  {
    kind: "link",
    label: "DSA",
    href: interviewTrackPath("dsa"),
    icon: Cpu,
    isActive: dsaIsActive,
  },
  {
    // The public Labs chooser offers both paths with their commitment and access terms.
    kind: "link",
    label: "Labs",
    href: "/labs/choose",
    icon: FlaskConical,
    isActive: labsNavIsActive,
  },
  {
    kind: "link",
    label: "Sessions",
    href: "/sessions",
    icon: Clock,
    isActive: (pathname) => pathname.startsWith("/sessions"),
  },
  {
    kind: "link",
    label: "Roadmap",
    href: "/roadmap",
    icon: Map,
    isActive: (pathname) => pathname.startsWith("/roadmap"),
  },
  {
    kind: "link",
    label: "Knowledge",
    href: "/knowledge",
    icon: Brain,
    isActive: (pathname) => pathname.startsWith("/knowledge"),
  },
  {
    // Python + SQL + System Design, each with its own logo in the picker window. The
    // tracks live in the Learn registry so the header, the window, and /learn can
    // never drift apart. All tracks live under /learn/*, so one prefix covers the
    // active state.
    kind: "picker",
    label: "Learn",
    picker: "learn",
    icon: GraduationCap,
    isActive: isLearnPath,
  },
]

// Single source of truth for the marketing (logged-out) nav. Desktop and mobile
// both render from this list so the two menus can never drift apart, and every
// destination stays reachable on every viewport. Labels are concrete
// goal-oriented words (research: users scan for their task, not org-chart terms
// like "Platform").
// These exploration links opt out of speculative prefetch in both renderers;
// the homepage's primary practice CTAs and signed-in app nav retain defaults.
const MARKETING_NAV: MarketingNavItem[] = [
  {
    // The rounds are the product a visitor can use today, so they get the first slots, Debugging
    // first because it is the round nobody else practises well. Labs stays out of this list while
    // every lab is Coming soon; the footer still links the catalog.
    label: "Debugging",
    href: interviewTrackPath("debugging"),
    isActive: debuggingIsActive,
  },
  {
    label: "DSA",
    href: interviewTrackPath("dsa"),
    isActive: dsaIsActive,
  },
  {
    // The page argues for the method (the problem, the learning science, the research). It does not
    // walk through the product, so "How it works" promised something it did not deliver.
    label: "Why it works",
    href: "/why-codesparring",
    isActive: (pathname) => pathname.startsWith("/why-codesparring"),
  },
  {
    label: "Learn",
    // A real anchor, deliberately NOT the picker button the signed-in nav uses. The Learn hub is the
    // entry point to the whole public lesson corpus, and a crawler (or anyone middle-clicking) can
    // only follow an <a href>. `LEARN_HUB_PATH` comes from the pure route module, so importing it
    // here does not drag the multi-megabyte curriculum registries into the client bundle.
    href: LEARN_HUB_PATH,
    isActive: isLearnPath,
  },
  {
    label: "Pricing",
    href: "/pricing",
    isActive: (pathname) => pathname.startsWith("/pricing"),
  },
]

export function Header() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  // One picker window per hub drives both the desktop nav button and the mobile menu row.
  const [interviewTrack, setInterviewTrack] = useState<InterviewTrackId | null>(null)
  const navContext: NavContext = { interviewTrack }
  const [isLearnPickerOpen, setIsLearnPickerOpen] = useState(false)
  // False on the server and on the first client render, true only after mount. It
  // gates every auth-dependent branch so the first client render matches the server
  // HTML byte for byte, even when Firebase auth resolves mid-hydration.
  const [mounted, setMounted] = useState(false)
  const { user, initialized } = useAuth()
  const pathname = usePathname()
  const userDisplayName = user?.user_metadata?.full_name || user?.email || "Account"

  // Lets a picker nav entry reach its own window by id, so both menus stay a plain
  // map over APP_NAV instead of growing a branch per hub.
  const navPickers: Record<AppNavPickerId, { open: boolean; setOpen: (open: boolean) => void }> = {
    learn: { open: isLearnPickerOpen, setOpen: setIsLearnPickerOpen },
  }

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50)
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  // Apple-calm marketing links: sentence case, light weight, no tracking.
  // Active reads via weight + brightness (theme tokens, so it tracks light/dark).
  const marketingTabClass = (active: boolean) =>
    `focus-visible:ring-accent/50 cursor-pointer rounded-sm text-[13px] tracking-normal transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none ${
      active
        ? "text-foreground font-medium"
        : "text-muted-foreground hover:text-foreground font-normal"
    }`

  const handleSignOut = async () => {
    try {
      await signOut()
      window.location.href = "/"
    } catch (error) {
      console.error("Sign out error:", error)
    }
  }

  // The marketing nav, including the "Sign in" link, ships in the server HTML — the
  // only version a crawler ever reads. `showAppNav` waits on `mounted`, so a logged-in
  // visitor whose auth resolves mid-hydration cannot swap the marketing nav for the
  // product nav during the hydration render. That swap, and the earlier spinner that
  // turned into a "Sign in" text node, produced the React #418 hydration mismatch. The
  // nav now changes only after mount, so the first client render matches the server's.
  const showAppNav = mounted && initialized && user
  const authSlot = (mobile: boolean) => (
    <Link
      href="/login"
      prefetch={false}
      onClick={mobile ? () => setIsMobileMenuOpen(false) : undefined}
      className={
        mobile
          ? "border-accent/40 bg-accent/10 text-accent-strong hover:border-accent/60 hover:bg-accent/15 focus-visible:ring-accent/50 inline-flex h-9 w-fit items-center rounded-full border px-4 text-sm font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none"
          : "border-accent/40 bg-accent/10 text-accent-strong hover:border-accent/60 hover:bg-accent/15 focus-visible:ring-accent/50 inline-flex h-8 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none"
      }
    >
      Sign in
    </Link>
  )

  return (
    <header
      style={{ top: "var(--announcement-banner-height, 0px)" }}
      className="fixed inset-x-0 z-50 transition-colors duration-300"
    >
      {/* Edge-to-edge translucent bar — blends into the hero in both themes,
          then a hairline materializes on scroll. Apple-slim 56px row. */}
      <div
        className={`border-b backdrop-blur-xl transition-colors duration-300 ${
          isScrolled
            ? "border-border bg-background/85 shadow-lg shadow-black/10"
            : "bg-background/70 border-transparent"
        }`}
      >
        <div className={`mx-auto px-4 sm:px-6 ${showAppNav ? "max-w-7xl" : "max-w-6xl"}`}>
          <div className="flex h-14 items-center justify-between gap-4 font-[var(--font-geist)]">
            <Link
              href={showAppNav ? "/dashboard" : "/"}
              prefetch={showAppNav ? undefined : false}
              className="group flex items-center gap-2"
              onClick={() => {
                // For logged-out users already on the home route, scroll back to
                // the hero (Next.js won't re-navigate to the same path, and a
                // lingering in-page hash would otherwise keep us scrolled down).
                if (!user && pathname === "/") {
                  if (window.location.hash) {
                    history.replaceState(null, "", "/")
                  }
                  window.scrollTo({ top: 0, behavior: "smooth" })
                }
              }}
            >
              <Sparra size={26} className="sparra-blink" />
              <span className="text-foreground text-lg font-semibold tracking-[-0.02em] transition-colors">
                CodeSparring
              </span>
            </Link>

            {/* Desktop Navigation */}
            {/* The logged-out row gained a "Learn" link, so it tightens to gap-5 at the md
                breakpoint (where the bar is narrowest) and only opens back up to gap-8 at lg. */}
            <nav className={`hidden items-center md:flex ${user ? "space-x-5" : "gap-5 lg:gap-8"}`}>
              {showAppNav ? (
                <>
                  <div className="flex items-center gap-0.5">
                    {APP_NAV.map((item) => {
                      const active = item.isActive(pathname, navContext)
                      const activeClass = active
                        ? "bg-foreground/10 text-foreground"
                        : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"

                      if (item.kind === "picker") {
                        const picker = navPickers[item.picker]
                        return (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => picker.setOpen(true)}
                            aria-haspopup="dialog"
                            aria-expanded={picker.open}
                            aria-current={active ? "page" : undefined}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-200 ${activeClass}`}
                          >
                            {item.label}
                            <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                          </button>
                        )
                      }

                      return (
                        <Link
                          key={item.label}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-200 ${activeClass}`}
                        >
                          {item.label}
                        </Link>
                      )
                    })}
                  </div>
                  <div className="border-border flex items-center space-x-3 border-l pl-4">
                    <ThemeToggle />
                    <NotificationBell />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="hover:text-accent-strong text-foreground/90 hover:bg-foreground/10 max-w-[210px] gap-2 rounded-full px-3"
                        >
                          <User className="h-4 w-4" />
                          <span className="max-w-[140px] truncate">{userDisplayName}</span>
                          <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="border-border bg-popover text-popover-foreground w-56 shadow-xl shadow-black/20"
                      >
                        <DropdownMenuLabel className="font-normal">
                          <span className="text-muted-foreground block text-xs">Signed in as</span>
                          <span className="text-foreground/90 block truncate text-sm">
                            {userDisplayName}
                          </span>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-border" />
                        <DropdownMenuItem asChild className="focus:bg-foreground/10 cursor-pointer">
                          <Link href="/account" className="flex items-center gap-2">
                            <User className="h-4 w-4" />
                            Account
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={handleSignOut}
                          className="text-muted-foreground focus:bg-foreground/10 focus:text-foreground cursor-pointer gap-2"
                        >
                          <LogOut className="h-4 w-4" />
                          Sign Out
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </>
              ) : (
                <>
                  {MARKETING_NAV.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      className={marketingTabClass(item.isActive(pathname, navContext))}
                    >
                      {item.label}
                    </Link>
                  ))}
                  <ThemeToggle />
                  {/* Careers lives in the footer; the header is for finding the product. */}
                  {authSlot(false)}
                </>
              )}
            </nav>

            {/* Mobile Menu Button. Its only content is an icon, so without a label
                a screen reader announced the sole navigation control on small
                screens as an unnamed "button", and nothing conveyed whether the
                menu was open or what it controlled. */}
            <button
              type="button"
              className="text-foreground cursor-pointer md:hidden"
              aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            >
              {isMobileMenuOpen ? (
                <X aria-hidden className="h-6 w-6" />
              ) : (
                <Menu aria-hidden className="h-6 w-6" />
              )}
            </button>
          </div>

          {/* Mobile Navigation */}
          {isMobileMenuOpen && (
            <nav
              id="mobile-navigation"
              aria-label="Main"
              className="border-border mt-4 border-t pb-4 md:hidden"
            >
              <div className="flex flex-col space-y-4 pt-4">
                {showAppNav ? (
                  <>
                    {APP_NAV.map((item) => {
                      const Icon = item.icon
                      const active = item.isActive(pathname, navContext)
                      const activeClass = active
                        ? "text-accent-strong"
                        : "hover:text-accent-strong text-foreground/90"

                      if (item.kind === "picker") {
                        const picker = navPickers[item.picker]
                        return (
                          <button
                            key={item.label}
                            type="button"
                            aria-haspopup="dialog"
                            aria-expanded={picker.open}
                            aria-current={active ? "page" : undefined}
                            className={`flex cursor-pointer items-center space-x-2 transition-colors duration-300 ${activeClass}`}
                            onClick={() => {
                              // Close the sheet first: the picker is a modal dialog, and
                              // leaving the menu open behind it traps focus in two layers.
                              setIsMobileMenuOpen(false)
                              picker.setOpen(true)
                            }}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{item.label}</span>
                            <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                          </button>
                        )
                      }

                      return (
                        <Link
                          key={item.label}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center space-x-2 transition-colors duration-300 ${activeClass}`}
                          onClick={() => setIsMobileMenuOpen(false)}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </Link>
                      )
                    })}
                    <Link
                      href="/account"
                      className="hover:text-accent-strong text-foreground/90 flex items-center space-x-2 transition-colors duration-300"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <User className="h-4 w-4" />
                      <span>Account</span>
                    </Link>
                    <div className="border-border border-t pt-4">
                      <p className="text-muted-foreground mb-2 text-sm">{userDisplayName}</p>
                      <Button
                        onClick={() => {
                          handleSignOut()
                          setIsMobileMenuOpen(false)
                        }}
                        variant="outline"
                        className="border-accent/50 text-accent-strong hover:bg-accent-strong hover:text-accent-foreground w-fit bg-transparent transition-all duration-300"
                      >
                        <LogOut className="mr-2 h-4 w-4" />
                        Sign Out
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    {MARKETING_NAV.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        className={`focus-visible:ring-accent/50 cursor-pointer rounded-sm text-[15px] transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none ${
                          item.isActive(pathname, navContext)
                            ? "text-foreground font-medium"
                            : "text-muted-foreground hover:text-foreground font-normal"
                        }`}
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                        {item.label}
                      </Link>
                    ))}
                    <div className="flex items-center gap-3 py-1">
                      <span className="text-muted-foreground text-sm">Theme</span>
                      <ThemeToggle />
                    </div>
                    {authSlot(true)}
                  </>
                )}
              </div>
            </nav>
          )}
        </div>
      </div>

      <Suspense fallback={null}>
        <InterviewNavTrackSync onChange={setInterviewTrack} />
      </Suspense>
      <LearnTrackDialog open={isLearnPickerOpen} onOpenChange={setIsLearnPickerOpen} />
    </header>
  )
}
