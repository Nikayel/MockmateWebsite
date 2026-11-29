"use client"

import { motion, AnimatePresence } from "framer-motion"
import { Building2, HelpCircle, Lightbulb, Target, TrendingUp, X, Zap } from "lucide-react"
import { PersonalizedRoadmap } from "@/lib/data/company-questions/types"

type RAGEnhancements = NonNullable<PersonalizedRoadmap["ragEnhancements"]>

interface RAGExplanationModalProps {
  isOpen: boolean
  onClose: () => void
  ragEnhancements: RAGEnhancements
  companyName?: string
}

export function RAGExplanationModal({
  isOpen,
  onClose,
  ragEnhancements,
  companyName,
}: RAGExplanationModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-card border-border max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border shadow-xl"
          >
            {/* Modal Header */}
            <div className="border-border bg-accent/5 flex items-center justify-between border-b p-4">
              <div className="flex items-center gap-2">
                <div className="bg-primary/10 flex h-8 w-8 items-center justify-center rounded-lg">
                  <Lightbulb className="text-primary h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-foreground font-semibold">AI-Powered Selection</h3>
                  <p className="text-muted-foreground text-xs">
                    Why these questions were chosen for you
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="hover:bg-muted rounded-md p-1.5 transition-colors"
              >
                <X className="text-muted-foreground h-4 w-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="space-y-4 p-4">
              {/* Company-Specific Tips */}
              {(ragEnhancements.companyTips?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <div className="text-foreground flex items-center gap-2 text-sm font-medium">
                    <Building2 className="h-4 w-4 text-blue-500" />
                    {companyName ? `${companyName} Interview Tips` : "Company Interview Tips"}
                  </div>
                  <ul className="space-y-1.5 pl-6">
                    {(ragEnhancements.companyTips?.slice(0, 4) || []).map((tip, i) => (
                      <li key={i} className="text-muted-foreground list-disc text-sm">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Pattern Insights */}
              {(ragEnhancements.patternInsights?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <div className="text-foreground flex items-center gap-2 text-sm font-medium">
                    <TrendingUp className="text-success h-4 w-4" />
                    Pattern Focus for Today
                  </div>
                  <div className="space-y-2">
                    {(ragEnhancements.patternInsights?.slice(0, 3) || []).map((insight, i) => (
                      <div key={i} className="bg-muted/50 rounded-lg p-3">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-foreground text-sm font-medium capitalize">
                            {insight.pattern.replace(/-/g, " ")}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {insight.companyFrequency}% frequency
                          </span>
                        </div>
                        {insight.suggestedApproach && (
                          <p className="text-muted-foreground text-xs">
                            {insight.suggestedApproach}
                          </p>
                        )}
                        {insight.tips.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5">
                            {insight.tips.slice(0, 2).map((tip, j) => (
                              <li
                                key={j}
                                className="text-muted-foreground flex items-start gap-1.5 text-xs"
                              >
                                <span className="text-primary mt-1">•</span>
                                {tip}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Personalized Advice */}
              {(ragEnhancements.personalizedAdvice?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <div className="text-foreground flex items-center gap-2 text-sm font-medium">
                    <Zap className="text-warning h-4 w-4" />
                    Personalized for You
                  </div>
                  <ul className="space-y-1.5 pl-6">
                    {(ragEnhancements.personalizedAdvice?.slice(0, 3) || []).map((advice, i) => (
                      <li key={i} className="text-muted-foreground list-disc text-sm">
                        {advice}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Study Strategies */}
              {(ragEnhancements.studyStrategies?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <div className="text-foreground flex items-center gap-2 text-sm font-medium">
                    <Target className="h-4 w-4 text-purple-500" />
                    Recommended Strategies
                  </div>
                  <div className="space-y-2">
                    {(ragEnhancements.studyStrategies?.slice(0, 2) || []).map((strategy, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-3"
                      >
                        <p className="text-foreground text-sm font-medium">{strategy.name}</p>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {strategy.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Adaptive Adjustments */}
              {(ragEnhancements.adaptiveAdjustments?.length ?? 0) > 0 && (
                <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3">
                  <p className="mb-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                    Adaptive Adjustments Made
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {ragEnhancements.adaptiveAdjustments?.[0]?.description}
                    {ragEnhancements.adaptiveAdjustments?.[0]?.reason && (
                      <span className="italic">
                        {" "}
                        — {ragEnhancements.adaptiveAdjustments[0]?.reason}
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-border bg-muted/30 border-t p-4">
              <p className="text-muted-foreground text-center text-xs">
                Questions are selected using our AI-powered RAG system based on your target company,
                experience level, and progress.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
