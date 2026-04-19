# AGENTS.md

This project is an M&A workflow tool for screening RIA acquisition targets for SAX Wealth Partners.

Rules:
- Be conservative. Never fabricate missing fields.
- Prefer “unclear” over false certainty.
- Optimize for banker workflow, not generic consumer UX.
- Outputs should be concise, structured, and copy-ready.
- Highlight evidence snippets for every important conclusion.
- Prioritize detection of:
  - fee-only vs fee-based vs hybrid
  - broker-dealer affiliation
  - insurance / commission revenue
  - custodians, especially Schwab and Fidelity
  - retirement-plan business
  - AUM
- Flag likely poor-fit businesses when evidence suggests:
  - heavy commissions
  - broker-dealer-driven model
  - insurance-heavy revenue mix
- Keep the code modular so the analysis engine can later be switched from rules-only to rules + LLM.
- Default stack: TypeScript, Manifest V3, minimal dependencies.
