/**
 * System Design curriculum tree — thirteen levels L0–L12. The registry
 * (`lib/tutorials/system-design/registry.ts`) reads from `SYSTEM_DESIGN_LEVELS`.
 */
import type { DesignLevel } from "@/lib/tutorials/types"
import { systemDesignLevel0 } from "./level0"
import { systemDesignLevel1 } from "./level1"
import { systemDesignLevel2 } from "./level2"
import { systemDesignLevel3 } from "./level3"
import { systemDesignLevel4 } from "./level4"
import { systemDesignLevel5 } from "./level5"
import { systemDesignLevel6 } from "./level6"
import { systemDesignLevel7 } from "./level7"
import { systemDesignLevel8 } from "./level8"
import { systemDesignLevel9 } from "./level9"
import { systemDesignLevel10 } from "./level10"
import { systemDesignLevel11 } from "./level11"
import { systemDesignLevel12 } from "./level12"

export const SYSTEM_DESIGN_LEVELS: DesignLevel[] = [
  systemDesignLevel0,
  systemDesignLevel1,
  systemDesignLevel2,
  systemDesignLevel3,
  systemDesignLevel4,
  systemDesignLevel5,
  systemDesignLevel6,
  systemDesignLevel7,
  systemDesignLevel8,
  systemDesignLevel9,
  systemDesignLevel10,
  systemDesignLevel11,
  systemDesignLevel12,
]
