import type { ComponentProps } from "react"
import type PracticeFeedback from "@/components/PracticeFeedback"

export type SampleFeedbackProps = ComponentProps<typeof PracticeFeedback>

/** Shown at the top of every sample page. */
export const SAMPLE_NOTE = "Example report. Illustrative, not a real session."

// Deliberately no userId, sessionId, onExport or onNewProblem: without a session id the
// report skips its view-analytics event and the next-practice request, so a signed-out
// sample page makes no writes or network calls.

export const twoSumExcellent: SampleFeedbackProps = {
  problemTitle: "Two Sum",
  problemType: "dsa",
  difficulty: "easy",
  elapsedTime: 8 * 60,
  language: "javascript",
  performanceScore: 97,
  technicalScore: 97,
  testsPassed: 6,
  testsTotal: 6,
  scoreBreakdown: {
    understandingScore: 95,
    problemSolvingScore: 98,
    codeQualityScore: 98,
    communicationScore: 92,
  },
  feedback:
    "Strong session. You went straight to the hash map approach, explained the time and space trade-off, and raised edge cases before being asked.",
  structuredFeedback: {
    tldr: "Strong session. You went straight to the hash map approach, explained the time and space trade-off, and raised edge cases before being asked.",
    whatWorked: [
      "Identified the optimal hash map approach immediately, and named the O(n^2) brute force it replaces.",
      "Explained time and space complexity accurately: O(n) time, O(n) space.",
      "Discussed edge cases proactively, including no valid pair.",
      "Clean, production-ready code structure.",
    ],
    fixNext: [
      "Mention the sorted-input variant (two pointers, O(1) space) when you discuss alternatives.",
    ],
    actionPlan: [
      "Try Three Sum next, which builds on the same complement idea with an added sorting step.",
    ],
  },
  alternativeApproaches: [
    {
      name: "Brute force",
      timeComplexity: "O(n^2)",
      spaceComplexity: "O(1)",
      tradeOff: "No extra memory, but too slow for large inputs.",
      isOptimalTime: false,
      isOptimalSpace: true,
    },
    {
      name: "Hash map (your approach)",
      timeComplexity: "O(n)",
      spaceComplexity: "O(n)",
      tradeOff: "Trades linear extra memory for a single pass.",
      isOptimalTime: true,
      isOptimalSpace: false,
    },
  ],
  code: `function twoSum(nums, target) {
  const map = new Map();

  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];

    if (map.has(complement)) {
      return [map.get(complement), i];
    }

    map.set(nums[i], i);
  }

  return [];
}`,
}

export const binaryTreeGood: SampleFeedbackProps = {
  problemTitle: "Binary Tree Inorder Traversal",
  problemType: "dsa",
  difficulty: "medium",
  elapsedTime: 25 * 60,
  language: "javascript",
  performanceScore: 82,
  technicalScore: 83,
  testsPassed: 5,
  testsTotal: 5,
  scoreBreakdown: {
    understandingScore: 85,
    problemSolvingScore: 84,
    codeQualityScore: 82,
    communicationScore: 78,
  },
  feedback:
    "Good session. Correct recursive solution with clean null handling. The gap was discussing the iterative and constant-space alternatives.",
  structuredFeedback: {
    tldr: "Good session. Correct recursive solution with clean null handling. The gap was discussing the iterative and constant-space alternatives.",
    whatWorked: [
      "Solid understanding of tree traversal concepts.",
      "Clean recursive implementation with a proper base case.",
      "Good explanation of the algorithm flow.",
      "Handled null nodes correctly.",
    ],
    fixNext: [
      "Discuss the iterative approach with an explicit stack.",
      "Make the space complexity analysis more detailed: the recursion stack is O(h).",
      "Mention Morris traversal for O(1) extra space.",
    ],
    actionPlan: [
      "Practice implementing iterative tree traversals using explicit stacks. It shows how recursive and iterative approaches relate.",
    ],
  },
  alternativeApproaches: [
    {
      name: "Recursive (your approach)",
      timeComplexity: "O(n)",
      spaceComplexity: "O(h)",
      tradeOff: "Simplest to write; depth is bounded by the call stack.",
      isOptimalTime: true,
      isOptimalSpace: false,
    },
    {
      name: "Iterative with a stack",
      timeComplexity: "O(n)",
      spaceComplexity: "O(h)",
      tradeOff: "Avoids recursion limits and shows control of the traversal.",
      isOptimalTime: true,
      isOptimalSpace: false,
    },
    {
      name: "Morris traversal",
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      tradeOff: "Constant extra space, but temporarily rewires the tree.",
      isOptimalTime: true,
      isOptimalSpace: true,
    },
  ],
  code: `function inorderTraversal(root) {
  const result = [];

  function traverse(node) {
    if (!node) return;
    traverse(node.left);
    result.push(node.val);
    traverse(node.right);
  }

  traverse(root);
  return result;
}`,
}

export const dynamicProgrammingNeedsWork: SampleFeedbackProps = {
  problemTitle: "Longest Increasing Subsequence",
  problemType: "dsa",
  difficulty: "hard",
  elapsedTime: 45 * 60,
  language: "javascript",
  performanceScore: 42,
  technicalScore: 38,
  testsPassed: 2,
  testsTotal: 6,
  scoreBreakdown: {
    understandingScore: 45,
    problemSolvingScore: 35,
    codeQualityScore: 50,
    communicationScore: 55,
  },
  feedback:
    "Needs work. The greedy approach gives wrong answers on many inputs, because it misses the optimal substructure that this problem is built on.",
  structuredFeedback: {
    tldr: "Needs work. The greedy approach gives wrong answers on many inputs, because it misses the optimal substructure that this problem is built on.",
    whatWorked: [
      "Stayed with the problem for the full session and kept talking through your thinking.",
      "Wrote readable code with sensible variable names.",
    ],
    fixNext: [
      "Used a greedy approach instead of dynamic programming. It produces incorrect results for many inputs.",
      "Missed the optimal substructure: the answer at each index builds on the answers at earlier, smaller elements.",
      "No consideration of overlapping subproblems.",
    ],
    actionPlan: [
      "Review dynamic programming fundamentals and practice spotting optimal substructure.",
      "Reference solution: dp[i] is the length of the longest increasing subsequence ending at index i. For each i, check every j < i with nums[j] < nums[i] and take dp[j] + 1. The answer is the maximum of dp. This runs in O(n^2).",
      "Then study the O(n log n) binary search solution.",
    ],
  },
  alternativeApproaches: [
    {
      name: "Dynamic programming",
      timeComplexity: "O(n^2)",
      spaceComplexity: "O(n)",
      tradeOff: "Straightforward and correct; the standard first solution.",
      isOptimalTime: false,
      isOptimalSpace: false,
    },
    {
      name: "Patience sorting with binary search",
      timeComplexity: "O(n log n)",
      spaceComplexity: "O(n)",
      tradeOff: "Fastest, but harder to derive and explain.",
      isOptimalTime: true,
      isOptimalSpace: false,
    },
  ],
  code: `function lengthOfLIS(nums) {
  let maxLength = 1;

  for (let i = 0; i < nums.length; i++) {
    let currentLength = 1;
    let lastNum = nums[i];

    for (let j = i + 1; j < nums.length; j++) {
      if (nums[j] > lastNum) {
        currentLength++;
        lastNum = nums[j];
      }
    }

    maxLength = Math.max(maxLength, currentLength);
  }

  return maxLength;
}`,
}
