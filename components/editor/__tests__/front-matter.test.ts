import { describe, expect, it } from "vitest"
import { splitFrontMatter } from "../front-matter"

describe("splitFrontMatter", () => {
  it("separates key/value front-matter from the body", () => {
    const { fields, body } = splitFrontMatter(
      "---\nid: SHW-433\ntitle: Out of stock: everywhere\npriority: P1\n---\n\n# SHW-433\n"
    )
    expect(fields).toEqual([
      ["id", "SHW-433"],
      ["title", "Out of stock: everywhere"],
      ["priority", "P1"],
    ])
    expect(body).toBe("\n# SHW-433\n")
  })

  it("leaves documents without front-matter untouched", () => {
    const content = "# Title\n\n---\n\nA rule above is not front-matter."
    expect(splitFrontMatter(content)).toEqual({ fields: [], body: content })
  })

  it("leaves fences that do not hold key/value pairs untouched", () => {
    const content = "---\njust a line\n---\nbody"
    expect(splitFrontMatter(content)).toEqual({ fields: [], body: content })
  })
})
