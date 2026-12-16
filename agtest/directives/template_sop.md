# SOP: [Directive Title]

## 1. Goal
Describe the objective and desired outcome of this workflow.

## 2. Inputs
- Parameters, arguments, or environment variables needed:
  - `INPUT_PARAM_1`: Description
  - `INPUT_PARAM_2`: Description
- Required credentials or API keys (from `.env` or OAuth tokens).

## 3. Tools & Execution Scripts
List the deterministic scripts from `execution/` to run in sequence:
1. `python execution/[script_name].py --arg1 <val>`
2. Next step / script...

## 4. Outputs & Deliverables
- **Intermediates**: Stored under `.tmp/` (e.g. `.tmp/extracted_data.json`)
- **Deliverables**: Final user deliverables (e.g. Google Sheets link, Google Slides link, cloud storage)

## 5. Edge Cases & Constraints
- Rate limits or pagination constraints.
- Error handling notes and recovery steps.
- Self-annealing notes (update here when new constraints are uncovered).
