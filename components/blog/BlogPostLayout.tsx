"use client"

import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { MDXContent } from "@/components/blog/MDXContent"
import { Calendar, Clock, ArrowLeft, ArrowRight, User } from "lucide-react"
import Link from "next/link"
import { categoryLabels, type BlogPost } from "@/lib/blog-types"
import "@/app/blog/blog.css"

export function BlogPostLayout({ post }: { post: BlogPost }) {
  return (
    <div className="blog-container">
      <Header />

      <article className="bg-background pt-24 pb-16">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-3xl">
            {/* Navigation */}
            <div className="mb-8">
              <Link
                href="/blog"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Blog
              </Link>
            </div>

            {/* Category Badge */}
            <span className="bg-accent/10 text-accent-strong mb-6 inline-block rounded-full px-3 py-1 text-xs font-medium">
              {categoryLabels[post.category]}
            </span>

            {/* Title */}
            <h1 className="text-foreground mb-6 text-4xl leading-tight font-bold tracking-tight md:text-5xl">
              {post.title}
            </h1>

            {/* Meta Info */}
            <div className="border-border text-muted-foreground mb-8 flex flex-wrap items-center gap-4 border-b pb-8 text-sm">
              <span className="flex items-center gap-2">
                <User className="h-4 w-4" />
                {post.author}
              </span>
              <span className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {new Date(post.date).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4" />
                {post.readTime}
              </span>
            </div>

            {/* Content */}
            <div className="blog-content">
              <MDXContent content={post.content} />
            </div>

            {/* Tags */}
            <div className="border-border mt-12 border-t pt-8">
              <h4 className="text-muted-foreground mb-3 text-sm">Tags</h4>
              <div className="flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <span
                    key={tag}
                    className="bg-secondary text-muted-foreground rounded-full px-3 py-1 text-sm"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* CTA Section */}
      <section className="border-border from-secondary to-background border-t bg-gradient-to-b py-20">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-foreground mb-4 text-3xl font-bold">Ready to Practice?</h2>
          <p className="text-muted-foreground mx-auto mb-8 max-w-md">
            Apply these concepts with AI-powered mock interviews.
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
