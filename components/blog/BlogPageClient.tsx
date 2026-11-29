"use client"

import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { Calendar, Clock, ArrowRight, BookOpen } from "lucide-react"
import Link from "next/link"
import { categoryLabels, type BlogPostMeta } from "@/lib/blog-types"
import "@/app/blog/blog.css"

function BlogCard({ post }: { post: BlogPostMeta }) {
  return (
    <Link href={`/blog/${post.slug}`}>
      <article className="group blog-card h-full">
        <div className="mb-4 flex items-center gap-2">
          <span className="bg-accent/10 text-accent-strong rounded-full px-3 py-1 text-xs font-medium">
            {categoryLabels[post.category]}
          </span>
          {post.featured && (
            <span className="bg-secondary text-muted-foreground rounded-full px-3 py-1 text-xs font-medium">
              Featured
            </span>
          )}
        </div>

        <h2 className="text-foreground group-hover:text-accent-strong mb-3 line-clamp-2 text-xl font-semibold transition-colors">
          {post.title}
        </h2>

        <p className="text-muted-foreground mb-4 line-clamp-3 text-sm leading-relaxed">
          {post.description}
        </p>

        <div className="text-muted-foreground mb-4 flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" />
            {new Date(post.date).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            {post.readTime}
          </span>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {post.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="blog-tag text-xs">
              {tag}
            </span>
          ))}
        </div>

        <div className="text-accent-strong flex items-center gap-1.5 text-sm font-medium transition-all group-hover:gap-2.5">
          Read article
          <ArrowRight className="h-4 w-4" />
        </div>
      </article>
    </Link>
  )
}

export function BlogPageClient({
  allPosts,
  featuredPosts,
}: {
  allPosts: BlogPostMeta[]
  featuredPosts: BlogPostMeta[]
}) {
  // Limit featured to 3 and exclude them from "All Articles" to avoid duplication
  const displayedFeatured = featuredPosts.slice(0, 3)
  const featuredSlugs = new Set(displayedFeatured.map((p) => p.slug))
  const regularPosts = allPosts.filter((post) => !featuredSlugs.has(post.slug))

  return (
    <div className="blog-container">
      <Header />

      {/* Hero Section */}
      <section className="from-secondary to-background bg-gradient-to-b pt-28 pb-16">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-3xl text-center">
            <div className="bg-accent/10 text-accent-strong mb-6 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium">
              <BookOpen className="h-4 w-4" />
              CodeSparring Blog
            </div>

            <h1 className="text-foreground mb-6 text-4xl font-bold tracking-tight md:text-6xl">
              Master Coding Interviews
            </h1>
            <p className="text-muted-foreground mx-auto max-w-2xl text-xl leading-relaxed">
              Deep dives into DSA patterns, interview strategies, and the science of effective
              practice.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Posts - Limited to 3 */}
      {displayedFeatured.length > 0 && (
        <section className="bg-background py-16">
          <div className="container mx-auto px-4">
            <h2 className="text-foreground mb-8 text-2xl font-semibold">Featured Articles</h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {displayedFeatured.map((post) => (
                <BlogCard key={post.slug} post={post} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* All Posts - Excludes featured posts */}
      <section className="border-border bg-secondary border-t py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-foreground mb-8 text-2xl font-semibold">More Articles</h2>
          {regularPosts.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {regularPosts.map((post) => (
                <BlogCard key={post.slug} post={post} />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground py-12 text-center">More articles coming soon!</p>
          )}
        </div>
      </section>

      {/* CTA Section */}
      <section className="border-border bg-background border-t py-20">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-foreground mb-4 text-3xl font-semibold">Ready to Practice?</h2>
          <p className="text-muted-foreground mx-auto mb-8 max-w-md">
            Apply these patterns with AI-powered mock interviews.
          </p>
          <Link
            href="/interview"
            className="bg-primary text-primary-foreground inline-flex items-center gap-2 rounded-full px-8 py-4 font-semibold transition-all hover:opacity-90"
          >
            Start Free
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  )
}
