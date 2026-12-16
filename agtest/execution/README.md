# Layer 3: Execution (Deterministic Tools)

This directory contains deterministic Python scripts that carry out the actual work:
- API interactions
- File processing & data extraction
- Cloud service updates (Google Sheets, Slides, etc.)
- Database or external service calls

## Guidelines for Execution Scripts
1. **Deterministic & Testable**: Avoid stochastic logic where precision is required. Code must produce predictable outcomes.
2. **Configuration & Secrets**: Load credentials and configuration from environment variables or `.env` using `python-dotenv`. Never hardcode secrets.
3. **Command Line Interface**: Accept arguments via `argparse` or `click` so the Orchestrator can execute scripts cleanly.
4. **Intermediate Files**: Write temporary outputs into `.tmp/`. Never commit intermediate files.
5. **Self-Annealing Support**: Return clear exit codes and helpful error messages with actionable stack traces so the Orchestrator can diagnose and heal errors.
