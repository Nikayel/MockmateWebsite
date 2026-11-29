import { fn, k, num, p, type CodeLine } from "@/components/tutorials/CodeWindow"

/**
 * Content for the homepage screening-round strip: short solved problems an LLM clears in seconds.
 */

/** The collapsed screening-round strip's carousel — code the AI clears in seconds. */
export interface ScreeningSlide {
  filename: string
  lines: CodeLine[]
}

export const SCREENING_SLIDES: ScreeningSlide[] = [
  {
    filename: "two-sum.py",
    lines: [
      [k("def "), fn("two_sum"), p("(nums, target):")],
      [p("    seen = {}")],
      [k("    for "), p("i, n "), k("in "), fn("enumerate"), p("(nums):")],
      [k("        if "), p("target - n "), k("in "), p("seen:")],
      [k("            return "), p("[seen[target - n], i]")],
      [p("        seen[n] = i")],
    ],
  },
  {
    filename: "invert-tree.py",
    lines: [
      [k("def "), fn("invert_tree"), p("(root):")],
      [k("    if not "), p("root:")],
      [k("        return "), k("None")],
      [
        p("    root.left, root.right = "),
        fn("invert_tree"),
        p("(root.right), "),
        fn("invert_tree"),
        p("(root.left)"),
      ],
      [k("    return "), p("root")],
    ],
  },
  {
    filename: "window-max.py",
    lines: [
      [k("from "), p("collections "), k("import "), p("deque")],
      [k("def "), fn("window_max"), p("(nums, k):")],
      [p("    dq, out = "), fn("deque"), p("(), []")],
      [k("    for "), p("i, n "), k("in "), fn("enumerate"), p("(nums):")],
      [k("        while "), p("dq "), k("and "), p("nums[dq[-1]] <= n:")],
      [p("            dq.pop()")],
      [p("        dq.append(i)")],
      [k("        if "), p("dq[0] <= i - k:")],
      [p("            dq.popleft()")],
      [k("        if "), p("i >= k - "), num("1"), p(":")],
      [p("            out.append(nums[dq[0]])")],
      [k("    return "), p("out")],
    ],
  },
]
