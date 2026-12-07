"use client"

import { useEffect, useRef } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { splitFrontMatter } from "./front-matter"
import "./markdown-file-preview.css"

interface MarkdownFilePreviewProps {
  fileName: string
  content: string
  focusOnOpen?: boolean
}

/** Plain GFM for repository files, without lesson-only widgets or source transformations. */
export default function MarkdownFilePreview({
  fileName,
  content,
  focusOnOpen = false,
}: MarkdownFilePreviewProps) {
  const articleRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focusOnOpen) articleRef.current?.focus({ preventScroll: true })
  }, [fileName, focusOnOpen])
  const { fields, body } = splitFrontMatter(content)

  return (
    <article
      ref={articleRef}
      tabIndex={-1}
      aria-label={`${fileName} preview`}
      className="markdown-file-preview text-foreground mx-auto max-w-3xl p-5 sm:p-8"
    >
      {fields.length > 0 && (
        <dl className="border-border text-muted-foreground mb-6 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 border-b pb-4 text-sm">
          {fields.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="font-medium capitalize">{key}</dt>
              <dd className="text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          table: ({ children }) => (
            <div className="markdown-file-table">
              <table>{children}</table>
            </div>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              {...(/^https?:\/\//i.test(href ?? "") && {
                target: "_blank",
                rel: "noopener noreferrer",
              })}
            >
              {children}
            </a>
          ),
        }}
      >
        {body}
      </ReactMarkdown>
    </article>
  )
}
