/**
 * System Design — Level 12: Applied Cryptography & Trust Systems.
 *
 * 18 bite-sized lessons across 5 modules (sd-l12-m1..m5), assembled from
 * `level12-part1.ts` (building blocks, key exchange/E2EE, verifiable data structures)
 * and `level12-part2.ts` (threshold/MPC, ZKPs, privacy tokens, TEEs, post-quantum agility).
 */
import type { DesignLevel } from "@/lib/tutorials/types"
import { level12ModulesPart1 } from "./level12-part1"
import { level12ModulesPart2 } from "./level12-part2"

export const systemDesignLevel12: DesignLevel = {
  id: 12,
  slug: "applied-cryptography",
  title: "Level 12: Applied Cryptography & Trust Systems",
  tagline:
    "AEAD, signatures, Signal Double Ratchet, MLS, Merkle transparency logs, threshold MPC, ZKPs, TEEs, and post-quantum crypto agility.",
  estimatedHours: 5,
  modules: [...level12ModulesPart1, ...level12ModulesPart2],
}
