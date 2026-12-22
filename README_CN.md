<div align="center">

# EvalPrism

**面向 AI 产品经理与开发者的本地轻量级 Agent & RAG 评测与四层 Bad Case 归因工作台**  
*零 Docker · 零后端部署 · 开箱即用 A/B 对比 · 100% 本地隐私安全*

[**🚀 在线立即试玩（无需 API Key）**](https://jaychouya.github.io/EvalPrism/) · [English](./README.md) · [简体中文](./README_CN.md) · [面试 60 秒现场演示脚本](./INTERVIEW_DEMO_SCRIPT.md)

<br />

![EvalPrism 工作台预览](./assets/preview.png)

</div>

---

## 为什么做 EvalPrism？

做大模型、RAG 和 AI Agent 产品迭代时，团队往往卡在两个极端里：
- **企业级平台太重**（如 Langfuse）：需要 Docker + PostgreSQL + ClickHouse + 代码埋点，产品经理无法自己快速验证；
- **命令行工具偏工程**（如 Promptfoo）：纯 YAML 配置和 CLI 输出，做 Bad Case 复盘和业务评审不够直观；
- **回归 Excel 手工看**：效率极低，既难算 P90 延迟和 Token 成本，也难系统化追踪版本退化（Regressions）。

**EvalPrism** 从第一性原理出发，将工业级 **Eval-Driven Development（评测驱动迭代）** 压缩进一个**双击即用的本地 Web 工作台**：无需后端、无需安装依赖、支持零 Key 秒级演示与 BYOK 真实模型实跑，让 AI 产品经理在几分钟内完成「导入评测集 → A/B 跑测 → 四层 Bad Case 归因 → 导出复盘报告」完整闭环。

---

## 核心特性（对标 Promptfoo / DeepEval / Langfuse 第一性原理升级）

1. **Agent 工具轨迹评估与死循环检测（Trajectory Eval）**：不只看最终回复文本，直观展示每一步 Tool Call 耗时与链路，自动标记缺失必要工具（`expected_tools`）及危险重复调用循环（`≥ 3 次`）。
2. **生产稳定性指标 `pass@k` vs `pass^k`**：支持 `k=3` 多轮采样，精准区分“偶尔能答对（`pass@3` 能力上限）”与“连续次次都稳（`pass^3` 生产一致性）”，自动标红波动不稳定（Flaky）用例。
3. **内置 OWASP LLM 红队安全攻防包**：开箱即用 3 套黄金评测集——**政务/信访 RAG 合规**、**MemoryAgent 跨会话认知记忆**与 **OWASP AI Agent 红队安全攻防**（Prompt 注入、间接 RAG 投毒、越权删库工具拦截、角色扮演越狱）。
4. **确定性断言优先 + 人机对齐校准（Human-Judge Alignment）**：零成本规则断言（`must_include` / `must_not_include`）前置硬拦截，同时支持 PM 一键人工改判 Pass/Fail，实时统计 **LLM-as-a-Judge 人机对齐率**。
5. **上线门禁决策引擎（Release Gate）+ 一键复盘报告**：自动输出 `SHIP` / `CONDITIONAL` / `BLOCK` 结论，一键预览/复制 Markdown 复盘报告或导出防 Excel 乱码的 Bad Cases CSV。

---

## 30 秒快速上手

```bash
git clone https://github.com/jaychouya/EvalPrism.git
cd EvalPrism
# 无需任何安装，直接双击 index.html 在浏览器打开即可使用！
```

也可以直接开启仓库的 **GitHub Pages**，零成本生成在线体验链接。

---

## 关联开源生态

- **[jaychouya/MemoryAgent](https://github.com/jaychouya/MemoryAgent)** — 具备四类型认知记忆架构与跨会话记忆共享的 AI Agent（支持 15+ 大模型）。EvalPrism 已内置 MemoryAgent 专属评测集，直观展示有记忆与无状态模型的真实差异。

## 开源协议

MIT License
