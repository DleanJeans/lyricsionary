@AGENTS.md

## Model choice
- Pick the AI model per thread by complexity. The coordinator must explain in its reply why it chose Sonnet or Opus for every thread it starts (one short sentence).
- Use the stronger, most capable model (Claude: Opus) for a new design or redesign (big overhaul), and for complex bugs or features (hard-to-diagnose bugs, cross-cutting changes). Opus also for research and planning of big features.
- Use the faster, cheaper model (Claude: Sonnet) for contained bugs and features, doc edits and minor tweaks (not Opus for those).
- If a different company's models are used, apply the same split with their strongest and their faster/cheaper tiers.

## Project phase
- The project is in its prototype phase, so pushing straight to main is the default (no feature branches or PRs).

## Design mockups
Show HTML designs and mockups as an artifact first, so the requester can give feedback. Upload them to GitHub Pages only after the requester says "build it" or "go ahead" ([docs/plane-workflow.md](docs/plane-workflow.md), Screenshots and mockups). Never a bare HTML file or attachment.
- During a mockup round, feedback means update the mockup. Upload and build only after the requester says "build it" or "go ahead".
