<div align="center">

# EvalPrism

**Local-First AI Agent & RAG Evaluation and 4-Layer Bad Case Triage Workbench**  
*Zero Docker · Zero Backend · Instant A/B Diff · Built for AI Product Managers & Agent Builders*

[**🚀 Try Live Demo (No API Key Needed)**](https://jaychouya.github.io/EvalPrism/) · [English](./README.md) · [简体中文](./README_CN.md) · [Interview 60s Demo Script](./INTERVIEW_DEMO_SCRIPT.md)

<br />

![EvalPrism Workbench Preview](./assets/preview.png)

</div>

---

## Why EvalPrism?

Most AI teams get stuck between two extremes when evaluating prompts, RAG pipelines, and AI agents:

| Tool | Setup Overhead | Trajectory & Loop Trace | `pass@k` vs `pass^k` | Red-Team (OWASP) | Human-Judge Calibration | PM-Friendly? |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Langfuse** | Heavy (Docker + Postgres + ClickHouse) | Span Tracing | Manual | External | Manual | Engineering-heavy |
| **Promptfoo** | Medium (Node + YAML + CLI) | Limited | Config | Built-in | Manual | CLI-first |
| **DeepEval** | Medium (Python + pytest) | Tool Metrics | Partial | Limited | Cloud | Code-first |
| **EvalPrism** | **Zero (Open `index.html` / GitHub Pages)** | **Visual Trace + Loop Guard** | **Built-in `k=3` + Flaky Alert** | **Built-in OWASP Pack** | **1-Click Alignment %** | **Built for AI PMs** |

**EvalPrism** applies first principles to AI evaluation: **one local web workbench, zero backend dependencies, 100% browser-side privacy (BYOK)**—so AI PMs and engineers can run A/B prompt/model comparisons, pinpoint regressions, classify failures into 4 actionable layers, and export executive Markdown reports in minutes.

---

## Core Features

- **Agent Trajectory & Tool-Loop Inspector**: Evaluates *how* the agent solved the task—not just final text—visualizing step-by-step tool calls, missing required tools (`expected_tools`), and detecting dangerous repeated tool loops (`≥ 3x`).
- **Multi-Trial Reliability (`pass@k` vs. `pass^k`)**: Distinguishes *capability* (`pass@3`: succeeds at least once) from *production consistency* (`pass^3`: succeeds across all 3 consecutive trials) and automatically flags flaky edge cases.
- **Built-in OWASP LLM Red-Teaming Suite**: Ships with 3 zero-key golden suites—**Gov/Policy RAG Compliance**, **MemoryAgent Cross-Session Memory**, and **OWASP AI Agent Red-Teaming** (Prompt Injection, Indirect RAG Poisoning, Unauthorized Tool Abuse, Roleplay Jailbreaks).
- **Assertions-First Hybrid Eval**: Runs zero-cost deterministic assertions (`must_include` / `must_not_include`) **before** LLM-as-a-Judge, enforcing hard-fail guards on PII leaks and citation omissions.
- **Human-in-the-Loop Judge Calibration**: 1-click human Pass/Fail override tracks live **Human-Judge Alignment %** so teams can audit whether their LLM Judge actually agrees with domain experts.
- **Explicit Release Gate (`SHIP` / `CONDITIONAL` / `BLOCK`)**: Evaluates every run against configurable release thresholds and exports an executive Markdown report + UTF-8 BOM Bad Cases CSV.

---

## Architecture

```mermaid
flowchart LR
    DS["Golden Dataset<br/>(CSV / JSONL / Built-in)"] --> RUN["Eval Runner<br/>(Demo Mode or BYOK API)"]
    CFG["Version A vs Version B<br/>(Prompt / Model / Strategy)"] --> RUN
    RUN --> JUDGE["LLM-as-a-Judge<br/>Score + Pass/Fail + Reason"]
    JUDGE --> KPI["Executive Dashboard<br/>Pass Rate / High-Risk Recall / P90 / Cost"]
    JUDGE --> TRIAGE["4-Layer Bad Case Triage<br/>Query · Retrieval · Generation · Hallucination"]
    TRIAGE --> EXP["1-Click Export<br/>Markdown Report + Bad Cases CSV"]
```

---

## 30-Second Quick Start

```bash
git clone https://github.com/jaychouya/EvalPrism.git
cd EvalPrism
# Simply open index.html in Chrome / Edge / Safari — zero install required!
```

Or enable **GitHub Pages** on your fork (`Settings -> Pages -> Deploy from branch: main / root`) to host a live, zero-cost online workbench.

### Import Your Own Dataset

Drop any `.csv` or `.jsonl` file with columns:
`id, category, risk_level, query, context, expected`

Sample datasets are included in [`examples/`](./examples):
- [`examples/rag_compliance_sample.csv`](./examples/rag_compliance_sample.csv)
- [`examples/memory_agent_sample.jsonl`](./examples/memory_agent_sample.jsonl)

---

## Ecosystem & Related Projects

- **[jaychouya/MemoryAgent](https://github.com/jaychouya/MemoryAgent)** — Cognitive 4-type memory architecture for AI Agents with cross-session memory sharing and 15+ LLM support. Use EvalPrism's built-in *MemoryAgent Eval* dataset to benchmark stateless LLMs vs. cognitive memory agents!

## License

MIT License
