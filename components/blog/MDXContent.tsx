"use client"

import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

interface MDXContentProps {
  content: string
}

export function MDXContent({ content }: MDXContentProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // Custom rendering for code blocks
        code({ className, children, ...props }) {
          const isInline = !className
          if (isInline) {
            return (
              <code
                className="bg-secondary text-accent-strong border-border rounded border px-1.5 py-0.5 text-sm"
                {...props}
              >
                {children}
              </code>
            )
          }
          return (
            <code className={className} {...props}>
              {children}
            </code>
          )
        },
        // Custom table styling
        table({ children }) {
          return (
            <div className="my-6 overflow-x-auto">
              <table className="w-full border-collapse text-sm">{children}</table>
            </div>
          )
        },
        th({ children }) {
          return (
            <th className="border-border text-muted-foreground border-b px-4 py-3 text-left text-sm font-medium">
              {children}
            </th>
          )
        },
        td({ children }) {
          return (
            <td className="border-border text-muted-foreground border-b px-4 py-3">{children}</td>
          )
        },
        // Styled links
        a({ href, children }) {
          const isInternal = href?.startsWith("/")
          return (
            <a
              href={href}
              className="text-accent-strong hover:underline"
              {...(!isInternal && { target: "_blank", rel: "noopener noreferrer" })}
            >
              {children}
            </a>
          )
        },
        // Headings
        h2({ children }) {
          return <h2 className="text-foreground mt-12 mb-4 text-2xl font-bold">{children}</h2>
        },
        h3({ children }) {
          return <h3 className="text-foreground mt-8 mb-3 text-xl font-semibold">{children}</h3>
        },
        // Paragraphs
        p({ children }) {
          return <p className="text-muted-foreground mb-6 leading-relaxed">{children}</p>
        },
        // Strong text
        strong({ children }) {
          return <strong className="text-foreground font-semibold">{children}</strong>
        },
        // Lists
        ul({ children }) {
          return (
            <ul className="text-muted-foreground mb-6 ml-6 list-outside list-disc space-y-2">
              {children}
            </ul>
          )
        },
        ol({ children }) {
          return (
            <ol className="text-muted-foreground mb-6 ml-6 list-outside list-decimal space-y-2">
              {children}
            </ol>
          )
        },
        // List items
        li({ children }) {
          return <li className="leading-relaxed">{children}</li>
        },
        // Blockquote
        blockquote({ children }) {
          return (
            <blockquote className="border-accent text-muted-foreground my-6 border-l-4 pl-6 italic">
              {children}
            </blockquote>
          )
        },
        // Pre/code blocks
        pre({ children }) {
          return (
            <pre className="bg-card text-foreground border-border my-6 overflow-x-auto rounded-xl border p-5 text-sm">
              {children}
            </pre>
          )
        },
        // Horizontal rule
        hr() {
          return <hr className="border-border my-8" />
        },
      }}
    >
      {content}
    </ReactMarkdown>
  )
}
