/**
 * Practical stopping rules for an autonomous hunt.
 *
 * Primary stop: 20 qualified leads (saved with at least one sourced contact).
 * Safety stops: 15 minutes wall clock and 200 agent steps — these wrap up
 * discovery and finish drafting/critic instead of failing the run.
 */
export const RUN_POLICY = {
  qualityLeadTarget: 20,
  safetyWallMinutes: 15,
  safetyMaxSteps: 200,
} as const
