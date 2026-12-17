@AGENTS.md

## Model choice
- Pick the AI model per thread by complexity, and say why in the thread.
- Use the stronger, most capable model (Claude: Opus) for a new design or redesign (big overhaul), and for complex bugs or features (hard-to-diagnose bugs, cross-cutting changes).
- Use the faster, cheaper model (Claude: Sonnet) for contained bugs and features.
- If a different company's models are used, apply the same split with their strongest and their faster/cheaper tiers.

## Project phase
- The project is in its prototype phase, so pushing straight to main is the default (no feature branches or PRs).

## Design mockups
Publish HTML designs and mockups as an artifact (a published page the requester can open and annotate), not as a bare HTML file or attachment.

## Design mockups
- Send HTML designs and mockups as an artifact, not just as a raw HTML file, so the requester can annotate them.
