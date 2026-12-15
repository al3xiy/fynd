---
description: Build the entire application from Blueprint.md end to end, autonomously
---

Your goal is to use the `Blueprint.md` file to build the application end to end. Read the blueprint in full before starting, then execute it completely.

Operating rules:

1. Do not stop building. Do not ask the user for anything.
2. If something is missing, ambiguous, or unspecified, choose the most logical and recommended action and log it in `decisions.md`. Append an entry for every such decision with the date, the decision, and a short rationale.
3. Build, then test, then tweak. Testing is critical: after each meaningful chunk of work, run the relevant tests, builds, and lints, and fix what fails before moving on.
4. After each testing phase, evaluate the current state against the blueprint: check off what is done, identify what remains, and continue with the next gap.
5. Keep iterating through build -> test -> evaluate -> fix cycles until everything stated in the blueprint is implemented and verified.
6. Only stop when the blueprint is fully achieved, or when genuinely blocked by something outside your control. If blocked, document the blocker and the attempted options in `decisions.md`.

If the user passed extra instructions, treat them as additional requirements: $ARGUMENTS
