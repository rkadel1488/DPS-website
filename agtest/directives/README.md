# Layer 1: Directives (Standard Operating Procedures)

Directives define **what to do**. They are written in Markdown as clear, reproducible Standard Operating Procedures (SOPs).

## SOP Principles
- **Clarity**: Write instructions as you would for a competent human operator.
- **Modularity**: Break complex goals into clear stages.
- **Living documents**: Update directives with learnings, rate limits, edge cases, and API adjustments as discovered during execution.

## Standard SOP Format
Each directive should contain:
1. **Goal**: High-level purpose and expected outcome.
2. **Inputs**: Required parameters, file locations, environment variables.
3. **Tools / Scripts**: Python scripts in `execution/` to invoke.
4. **Outputs / Deliverables**: Destination for deliverables (e.g. Google Sheets/Slides, cloud stores) and intermediate paths (`.tmp/`).
5. **Edge Cases & Failure Recovery**: Known constraints, retry behavior, rate limits.

See [template_sop.md](file:///Volumes/KINGSTON/agtest/directives/template_sop.md) for a starter template.
