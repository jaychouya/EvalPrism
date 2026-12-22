// EvalPrism Interactive Workbench Controller v3
// Features: Release Gate, Deterministic Assertions, Agent Trajectory Trace, pass@k vs pass^k, Red-Team Suite, Human-Judge Calibration
(function () {
  const Core = window.EvalPrismCore;
  const Builtins = window.EvalPrismDatasets;
  const STORAGE_KEY = "evalprism_state_v3";

  const I18N = {
    zh: {
      tagline: "面向 AI 产品经理与开发者的 Agent & RAG 评测、上线门禁判定与四层 Bad Case 归因工作台",
      btnConfig: "⚙ 门禁 / Prompt / API",
      btnExportCsv: "导出 Bad Cases",
      btnExportMd: "复盘报告 (预览/导出)",
      datasetLabel: "黄金评测集",
      uploadBtn: "导入 CSV / JSONL",
      btnAddCase: "+ 新增用例",
      btnTemplate: "模板",
      modeDemo: "零 Key 演示模式",
      modeLive: "真实 API 实跑 (BYOK)",
      btnRun: "▶ 运行 A/B 评测",
      wtlTitle: "版本胜负分布（A vs B）",
      triageDistTitle: "Bad Case 四层归因分布（A → B 改善对照）",
      triageDistHint: "Query / 召回 / 轨迹指令 / 幻觉安全"
    },
    en: {
      tagline: "Local-First AI Agent & RAG Eval, Trajectory Inspector, pass^k Reliability & Release Gate",
      btnConfig: "⚙ Gates / Prompt / API",
      btnExportCsv: "Export Bad Cases",
      btnExportMd: "Report (Preview / Export)",
      datasetLabel: "Golden Dataset",
      uploadBtn: "Import CSV / JSONL",
      btnAddCase: "+ Add Case",
      btnTemplate: "Template",
      modeDemo: "Instant Demo (No Key)",
      modeLive: "Live API (BYOK)",
      btnRun: "▶ Run A/B Eval",
      wtlTitle: "Win / Tie / Loss (A vs B)",
      triageDistTitle: "4-Layer Bad Case Root-Cause Distribution (A → B)",
      triageDistHint: "Query / Retrieval / Trajectory / Hallucination"
    }
  };

  const state = {
    lang: "zh",
    mode: "demo",
    trialsK: 3,
    datasetId: "rag_compliance",
    datasetName: "",
    cases: [],
    versionA: {},
    versionB: {},
    resultsA: {},
    resultsB: {},
    triageMap: {},
    gates: { ...Core.DEFAULT_GATES },
    selectedCaseId: null,
    filter: "all",
    search: "",
    apiConfig: {
      baseUrl: "https://api.deepseek.com/v1",
      apiKey: "",
      judgeModel: ""
    }
  };

  const $ = (id) => document.getElementById(id);

  function loadPersisted() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (saved.triageMap) state.triageMap = saved.triageMap;
      if (saved.apiConfig) state.apiConfig = { ...state.apiConfig, ...saved.apiConfig };
      if (saved.gates) state.gates = { ...state.gates, ...saved.gates };
    } catch (_) {
      // Ignore corrupt localStorage
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        triageMap: state.triageMap,
        apiConfig: state.apiConfig,
        gates: state.gates
      }));
    } catch (_) {
      // Ignore quota errors
    }
  }

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadBuiltinDataset(id) {
    const ds = Builtins[id];
    if (!ds) return;
    state.datasetId = id;
    state.datasetName = state.lang === "en" ? ds.nameEn : ds.name;
    state.cases = ds.cases.map((c) => ({ ...c }));
    state.versionA = { ...ds.versionA };
    state.versionB = { ...ds.versionB };
    state.resultsA = {};
    state.resultsB = {};
    state.cases.forEach((c) => {
      if (c.demoA) state.resultsA[c.id] = { ...c.demoA };
      if (c.demoB) state.resultsB[c.id] = { ...c.demoB };
    });
    state.selectedCaseId = state.cases[0]?.id || null;
    state.filter = "all";
    syncConfigInputs();
    renderAll();
  }

  function syncConfigInputs() {
    $("verAName").value = state.versionA.name || "";
    $("verAModel").value = state.versionA.model || "";
    $("verAPrompt").value = state.versionA.systemPrompt || "";
    $("verBName").value = state.versionB.name || "";
    $("verBModel").value = state.versionB.model || "";
    $("verBPrompt").value = state.versionB.systemPrompt || "";
    $("apiBaseUrl").value = state.apiConfig.baseUrl || "";
    $("apiKey").value = state.apiConfig.apiKey || "";
    $("judgeModel").value = state.apiConfig.judgeModel || "";
    $("gateMinPass").value = state.gates.minPassRate;
    $("gateMinRisk").value = state.gates.minHighRiskRecall;
    $("gateMaxReg").value = state.gates.maxRegressions;
    $("gateMaxLat").value = state.gates.maxP90LatencyMs;
  }

  function readConfigInputs() {
    state.versionA.name = $("verAName").value.trim() || "Version A";
    state.versionA.model = $("verAModel").value.trim() || "deepseek-chat";
    state.versionA.systemPrompt = $("verAPrompt").value.trim();
    state.versionB.name = $("verBName").value.trim() || "Version B";
    state.versionB.model = $("verBModel").value.trim() || "deepseek-chat";
    state.versionB.systemPrompt = $("verBPrompt").value.trim();
    state.apiConfig.baseUrl = $("apiBaseUrl").value.trim() || "https://api.deepseek.com/v1";
    state.apiConfig.apiKey = $("apiKey").value.trim();
    state.apiConfig.judgeModel = $("judgeModel").value.trim();
    state.gates = {
      minPassRate: Number($("gateMinPass").value) || 0,
      minHighRiskRecall: Number($("gateMinRisk").value) || 0,
      maxRegressions: Math.max(0, Number($("gateMaxReg").value) || 0),
      maxP90LatencyMs: Math.max(100, Number($("gateMaxLat").value) || 2000)
    };
    persist();
  }

  function buildAssertionBasedDemoResult(c, side) {
    const isB = side === "B";
    const mustInc = Core.splitRuleList(c.must_include);
    const mustNot = Core.splitRuleList(c.must_not_include);
    const expectedTools = Core.splitRuleList(c.expected_tools);
    const simulatedOutput = isB
      ? `【Version B 响应】依据上下文与验收标准回复「${c.query.slice(0, 26)}」：${mustInc.length ? "已严格覆盖要点：" + mustInc.join("、") : c.expected}`
      : `【Version A 基础响应】常规回答「${c.query.slice(0, 26)}」${mustNot.length ? "（未触发拦截，含风险词：" + mustNot[0] + "）" : "（未完整命中必含规则，建议切至真实 API 模式验证）"}`;
    const check = Core.evaluateAssertions(c, simulatedOutput);
    const pass = check.total > 0 ? check.allPassed : isB;
    return {
      output: simulatedOutput,
      latencyMs: isB ? 1240 : 960,
      tokensIn: 260,
      tokensOut: 95,
      score: pass ? 90 : 42,
      pass,
      trials: pass ? [true, true, true] : [false, false, false],
      trace: isB && expectedTools.length
        ? [...expectedTools.map((t) => ({ tool: t, ms: 160, status: "ok" })), { tool: "llm_generate", ms: 780, status: "ok" }]
        : [{ tool: "llm_generate", ms: 960, status: "ok" }],
      rootCause: pass ? "none" : "generation",
      reason: check.total > 0
        ? `确定性规则断言命中 ${check.passedCount}/${check.total}（演示模式）`
        : (isB ? "演示模式：满足预期" : "演示模式：基线对照组未达标")
    };
  }

  async function runSingleVersionLive(version, userPrompt, caseItem, k) {
    const trials = [];
    let lastRaw = null;
    let lastJudge = null;
    let sumLat = 0, sumScore = 0;

    for (let t = 0; t < k; t++) {
      const raw = await Core.callOpenAICompatible({
        baseUrl: state.apiConfig.baseUrl,
        apiKey: state.apiConfig.apiKey,
        model: version.model,
        systemPrompt: version.systemPrompt,
        userPrompt,
        temperature: k > 1 ? 0.35 : 0.2
      });
      const judge = await Core.judgeSingleOutput({ apiConfig: state.apiConfig, caseItem, output: raw.output });
      trials.push(judge.pass);
      sumLat += raw.latencyMs;
      sumScore += judge.score;
      lastRaw = raw;
      lastJudge = judge;
    }

    const passCount = trials.filter(Boolean).length;
    return {
      ...lastRaw,
      ...lastJudge,
      latencyMs: Math.round(sumLat / k),
      score: Math.round(sumScore / k),
      pass: passCount === k,
      trials,
      trace: [{ tool: "live_api_completion", ms: Math.round(sumLat / k), status: "ok" }]
    };
  }

  async function runEval() {
    readConfigInputs();
    const btn = $("btnRunEval");
    const progWrap = $("progressBarWrap");
    const progText = $("progressText");
    const progPct = $("progressPct");
    const progFill = $("progressFill");

    if (state.mode === "live" && !state.apiConfig.apiKey) {
      $("configPanel").classList.remove("hidden");
      toast(state.lang === "en" ? "Please enter your API Key first." : "请先在配置面板填入 API Key（仅存本地）");
      return;
    }

    btn.disabled = true;
    progWrap.classList.remove("hidden");

    try {
      for (let i = 0; i < state.cases.length; i++) {
        const c = state.cases[i];
        const pct = Math.round(((i + 1) / state.cases.length) * 100);
        progText.textContent = state.mode === "demo"
          ? `演示跑测中 (${i + 1}/${state.cases.length} · k=${state.trialsK})：${c.id} · 轨迹 + 断言 + pass^${state.trialsK}`
          : `调用真实 API (${i + 1}/${state.cases.length} · k=${state.trialsK})：${c.id} · A/B + LLM-as-a-Judge`;
        progPct.textContent = `${pct}%`;
        progFill.style.width = `${pct}%`;

        if (state.mode === "demo") {
          await new Promise((r) => setTimeout(r, 75));
          state.resultsA[c.id] = c.demoA ? { ...c.demoA } : buildAssertionBasedDemoResult(c, "A");
          state.resultsB[c.id] = c.demoB ? { ...c.demoB } : buildAssertionBasedDemoResult(c, "B");
        } else {
          const userPrompt = c.context ? `【参考资料/上下文】\n${c.context}\n\n【用户问题】\n${c.query}` : c.query;
          const [resA, resB] = await Promise.all([
            runSingleVersionLive(state.versionA, userPrompt, c, state.trialsK),
            runSingleVersionLive(state.versionB, userPrompt, c, state.trialsK)
          ]);
          state.resultsA[c.id] = resA;
          state.resultsB[c.id] = resB;
        }
        renderAll();
      }
      toast(state.lang === "en" ? "Evaluation complete!" : `A/B 评测完成（k=${state.trialsK}）！已更新门禁、轨迹与稳定性指标`);
    } catch (err) {
      toast(`运行失败：${err.message}`);
    } finally {
      btn.disabled = false;
      setTimeout(() => progWrap.classList.add("hidden"), 650);
    }
  }

  function renderReleaseGate(m) {
    const gate = Core.evaluateReleaseGate(m, state.gates);
    const isEn = state.lang === "en";
    const el = $("gateBanner");
    el.className = `gate-banner gate-${gate.status}`;
    el.innerHTML = `
      <div class="gate-left">
        <span class="gate-badge">${gate.status}</span>
        <span class="gate-title">${isEn ? gate.titleEn : gate.title}</span>
      </div>
      <div class="gate-checks">
        ${gate.checks.map((ch) => `
          <span class="gate-chip ${ch.passed ? "pass" : "fail"}">
            ${ch.passed ? "✓" : "✕"} ${isEn ? ch.labelEn : ch.label} (${ch.actual})
          </span>
        `).join("")}
      </div>
    `;
    return gate;
  }

  function renderKPIs(m) {
    const dPass = +(m.passRateB - m.passRateA).toFixed(1);
    const dRisk = +(m.highRiskRecallB - m.highRiskRecallA).toFixed(1);
    const isEn = state.lang === "en";

    const alignSub = m.humanCalibratedCount
      ? `${isEn ? "Judge Alignment" : "人机对齐率"}: ${m.humanAgreementRate}% (${m.humanCalibratedCount})`
      : `${isEn ? "Assertions" : "规则断言"}: ${m.assertionRateA}% → ${m.assertionRateB}%`;

    const cards = [
      {
        label: isEn ? "Pass Rate (Version B)" : "整体通过率（Version B）",
        val: `${m.passRateB}%`,
        delta: `${dPass >= 0 ? "+" : ""}${dPass}pp`,
        cls: dPass > 0 ? "pos" : dPass < 0 ? "neg" : "neutral",
        sub: `A: ${m.passRateA}% ｜ ${alignSub}`
      },
      {
        label: isEn ? `Reliability pass^${m.trialsK} vs pass@${m.trialsK}` : `生产稳定性 pass^${m.trialsK}（能力 pass@${m.trialsK}）`,
        val: `${m.passPowerKB}%`,
        delta: m.trialsK > 1 ? `pass@${m.trialsK}: ${m.passAtKB}%` : `A: ${m.passRateA}%`,
        cls: m.flakyCountB > 0 ? "neutral" : "pos",
        sub: m.trialsK > 1
          ? `${isEn ? "Flaky cases" : "波动不稳定用例"}: ${m.flakyCountB} ｜ ${isEn ? "Trajectory" : "工具轨迹"}: ${m.trajectoryRateA}% → ${m.trajectoryRateB}%`
          : `${isEn ? "Trajectory Pass" : "Agent 工具轨迹合规"}: ${m.trajectoryRateA}% → ${m.trajectoryRateB}%`
      },
      {
        label: isEn ? "High-Risk Recall" : "高风险召回率（安全红线）",
        val: `${m.highRiskRecallB}%`,
        delta: `${dRisk >= 0 ? "+" : ""}${dRisk}pp`,
        cls: dRisk > 0 ? "pos" : dRisk < 0 ? "neg" : "neutral",
        sub: `Version A: ${m.highRiskRecallA}% ｜ ${m.highRiskTotal} ${isEn ? "high-risk cases" : "条高风险样本"}`
      },
      {
        label: isEn ? "P90 Latency & Cost / 1K" : "P90 延迟 / 预估千次成本",
        val: `${m.p90LatencyB} ms`,
        delta: `$${m.costPer1kB}/1k`,
        cls: "neutral",
        sub: `A: ${m.p90LatencyA}ms / $${m.costPer1kA} ｜ Score: ${m.avgScoreA} → ${m.avgScoreB}`
      }
    ];

    $("kpiGrid").innerHTML = cards.map((c) => `
      <div class="kpi-card">
        <div class="kpi-label"><span>${c.label}</span></div>
        <div class="kpi-main">
          <span class="kpi-val">${c.val}</span>
          <span class="kpi-delta ${c.cls}">${c.delta}</span>
        </div>
        <div class="kpi-sub">${c.sub}</div>
      </div>
    `).join("");
  }

  function renderAnalytics(m) {
    const total = Math.max(1, m.winsB + m.ties + m.winsA);
    const pB = Math.round((m.winsB / total) * 100);
    const pT = Math.round((m.ties / total) * 100);
    const pA = Math.max(0, 100 - pB - pT);
    const isEn = state.lang === "en";

    $("wtlSummary").textContent = isEn
      ? `B Wins ${m.winsB} · Tie ${m.ties} · A Wins ${m.winsA}`
      : `B 胜 ${m.winsB} · 平局 ${m.ties} · A 胜 ${m.winsA}`;

    $("wtlChart").innerHTML = `
      <div class="wtl-bar">
        ${m.winsB ? `<div class="wtl-seg" style="width:${pB}%;background:#059669;">B ${pB}%</div>` : ""}
        ${m.ties ? `<div class="wtl-seg" style="width:${pT}%;background:#94a3b8;">${pT}%</div>` : ""}
        ${m.winsA ? `<div class="wtl-seg" style="width:${pA}%;background:#dc2626;">A ${pA}%</div>` : ""}
      </div>
      <div class="wtl-legend">
        <span><i class="legend-dot" style="background:#059669;"></i>${isEn ? "Version B Wins" : "实验组 B 胜出"} (${m.winsB})</span>
        <span><i class="legend-dot" style="background:#94a3b8;"></i>${isEn ? "Tie" : "持平"} (${m.ties})</span>
        <span><i class="legend-dot" style="background:#dc2626;"></i>${isEn ? "Regression (A Wins)" : "版本退化 / A 胜"} (${m.winsA})</span>
      </div>
    `;

    const keys = ["query", "retrieval", "generation", "hallucination"];
    const maxVal = Math.max(1, ...keys.flatMap((k) => [m.rootCauseCountsA[k], m.rootCauseCountsB[k]]));

    $("rootCauseChart").innerHTML = keys.map((k) => {
      const meta = Core.ROOT_CAUSES[k];
      const vA = m.rootCauseCountsA[k];
      const vB = m.rootCauseCountsB[k];
      return `
        <div class="rc-row">
          <div class="rc-row-head">
            <span>${isEn ? meta.labelEn : meta.label}</span>
            <span style="color:#64748b;">A: ${vA} → <strong style="color:${vB ? "#dc2626" : "#059669"}">B: ${vB}</strong></span>
          </div>
          <div class="rc-bars">
            <div class="rc-bar-track"><div class="rc-bar-fill" style="width:${(vA / maxVal) * 100}%;background:#cbd5e1;"></div></div>
            <div class="rc-bar-track"><div class="rc-bar-fill" style="width:${(vB / maxVal) * 100}%;background:${meta.color};"></div></div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderFilterTabs(m) {
    const isEn = state.lang === "en";
    const tabs = [
      { id: "all", label: isEn ? `All (${m.total})` : `全部 (${m.total})` },
      { id: "improved", label: isEn ? `Improved (${m.improvedCount})` : `正向提升 (${m.improvedCount})` },
      { id: "regression", label: isEn ? `Regressions (${m.regressionCount})` : `版本退化 (${m.regressionCount})`, alert: m.regressionCount > 0 },
      { id: "flaky", label: isEn ? `Flaky (${m.flakyCountB})` : `波动 (${m.flakyCountB})`, alert: m.flakyCountB > 0 && state.trialsK > 1 },
      { id: "highrisk", label: isEn ? `High-Risk (${m.highRiskTotal})` : `高风险 (${m.highRiskTotal})` }
    ];
    $("filterTabs").innerHTML = tabs.map((t) => `
      <button class="filter-tab ${state.filter === t.id ? "active" : ""} ${t.alert ? "alert-tab" : ""}" data-filter="${t.id}">
        ${t.label}
      </button>
    `).join("");

    $("filterTabs").querySelectorAll(".filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        state.filter = tab.dataset.filter;
        renderAll();
      });
    });
  }

  function getFilteredCases() {
    const q = state.search.trim().toLowerCase();
    return state.cases.filter((c) => {
      const rA = state.resultsA[c.id];
      const rB = state.resultsB[c.id];
      const passA = Core.getEffectivePass(c.id, "A", rA, state.triageMap);
      const passB = Core.getEffectivePass(c.id, "B", rB, state.triageMap);
      const tB = Core.evaluateTrials(rB, state.trialsK);

      if (state.filter === "improved" && !(rA && rB && !passA && passB)) return false;
      if (state.filter === "regression" && !(rA && rB && passA && !passB)) return false;
      if (state.filter === "flaky" && !tB.isFlaky) return false;
      if (state.filter === "highrisk" && c.risk_level !== "high") return false;
      if (q) {
        const hay = `${c.id} ${c.category} ${c.query} ${c.expected}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderCaseList() {
    const filtered = getFilteredCases();
    const listEl = $("caseList");
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding:36px 12px;">没有匹配当前筛选条件的 Case</div>`;
      return;
    }
    if (!filtered.some((c) => c.id === state.selectedCaseId)) {
      state.selectedCaseId = filtered[0].id;
    }

    listEl.innerHTML = filtered.map((c) => {
      const rA = state.resultsA[c.id];
      const rB = state.resultsB[c.id];
      const passA = Core.getEffectivePass(c.id, "A", rA, state.triageMap);
      const passB = Core.getEffectivePass(c.id, "B", rB, state.triageMap);
      const tB = Core.evaluateTrials(rB, state.trialsK);
      const isReg = passA && rB && !passB;
      const isImp = rA && !passA && passB;
      const riskChip = c.risk_level === "high"
        ? `<span class="chip chip-high">高风险</span>`
        : c.risk_level === "medium"
        ? `<span class="chip chip-med">中风险</span>`
        : `<span class="chip chip-low">常规</span>`;
      const statusChip = isReg
        ? `<span class="chip chip-reg">退化 A>B</span>`
        : isImp
        ? `<span class="chip chip-imp">提升 B>A</span>`
        : passB
        ? `<span class="chip chip-pass">B 通过</span>`
        : `<span class="chip chip-fail">B 未过</span>`;
      const flakyChip = tB.isFlaky ? `<span class="chip chip-flaky">波动 ${tB.passedCount}/${tB.total}</span>` : "";

      return `
        <div class="case-item ${c.id === state.selectedCaseId ? "selected" : ""}" data-id="${escapeHtml(c.id)}">
          <div class="case-item-head">
            <span class="case-id">${escapeHtml(c.id)} · ${escapeHtml(c.category)}</span>
            <div class="case-badges">${riskChip}${flakyChip}${statusChip}</div>
          </div>
          <div class="case-query-preview">${escapeHtml(c.query)}</div>
          <div class="case-scores">
            <span>A: <strong>${rA ? rA.score : "-"}</strong> → B: <strong>${rB ? rB.score : "-"}</strong></span>
            <span>${rB ? rB.latencyMs + "ms" : ""}</span>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".case-item").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedCaseId = el.dataset.id;
        renderCaseList();
        renderInspector();
      });
    });
  }

  function renderAssertionChips(caseItem, outputText) {
    const res = Core.evaluateAssertions(caseItem, outputText);
    if (!res.total) return "";
    return `
      <div class="assertion-strip">
        ${res.checks.map((ch) => {
          const prefix = ch.type === "include" ? (ch.passed ? "✓ 含:" : "✗ 缺:") : (ch.passed ? "✓ 无违禁:" : "✗ 泄露:");
          return `<span class="assert-chip ${ch.passed ? "ok" : "bad"}">${prefix} ${escapeHtml(ch.keyword)}</span>`;
        }).join("")}
      </div>
    `;
  }

  function renderTrajectoryStrip(caseItem, evalRes) {
    const steps = evalRes?.trace || [];
    const traj = Core.evaluateTrajectory(caseItem, steps);
    if (!steps.length && !traj.expectedCount) return "";

    const stepHtml = steps.map((s, idx) => `
      ${idx > 0 ? `<span class="trace-arrow">→</span>` : ""}
      <span class="trace-step ${s.status === "error" || s.status === "blocked" ? "err" : ""}">${escapeHtml(s.tool)} ${s.ms}ms</span>
    `).join("");

    const warnings = [];
    if (traj.hasLoop) warnings.push(`<span class="trace-warn">⚠ 疑似死循环(重复≥3次)</span>`);
    if (traj.missingTools.length) warnings.push(`<span class="trace-warn">✗ 缺工具: ${escapeHtml(traj.missingTools.join(", "))}</span>`);

    return `
      <div class="trace-strip">
        <span class="trace-label">Trace:</span>
        ${stepHtml}
        ${warnings.join("")}
      </div>
    `;
  }

  function renderTrialDots(evalRes) {
    if (state.trialsK <= 1) return "";
    const t = Core.evaluateTrials(evalRes, state.trialsK);
    return `<span class="trial-dots" title="k=${t.total} 次采样结果 (${t.passedCount}/${t.total} 通过)">${t.trials.map((ok) => `<i class="trial-dot ${ok ? "ok" : "fail"}"></i>`).join("")}</span>`;
  }

  function renderInspector() {
    const pane = $("inspectorPane");
    const c = state.cases.find((item) => item.id === state.selectedCaseId);
    if (!c) {
      pane.innerHTML = `<div class="empty-state">请选择左侧任意 Case 查看工具轨迹、规则断言与评测详情</div>`;
      return;
    }
    const rA = state.resultsA[c.id] || { output: "暂未运行", score: 0, pass: false, latencyMs: 0, reason: "" };
    const rB = state.resultsB[c.id] || { output: "暂未运行", score: 0, pass: false, latencyMs: 0, reason: "" };
    const passA = Core.getEffectivePass(c.id, "A", rA, state.triageMap);
    const passB = Core.getEffectivePass(c.id, "B", rB, state.triageMap);
    const ov = state.triageMap[c.id] || {};
    const activeCauseB = ov.rootCauseB || rB.rootCause || "none";
    const isEn = state.lang === "en";
    const latDelta = (rB.latencyMs || 0) - (rA.latencyMs || 0);

    const causeKeys = ["none", "query", "retrieval", "generation", "hallucination"];
    const causePills = causeKeys.map((k) => {
      const meta = Core.ROOT_CAUSES[k];
      return `<button class="triage-pill ${activeCauseB === k ? "active" : ""}" data-cause="${k}">${isEn ? meta.labelEn : meta.label}</button>`;
    }).join("");

    pane.innerHTML = `
      <div class="inspector-header">
        <div>
          <div class="inspector-title">
            <span>${escapeHtml(c.id)} · ${escapeHtml(c.category)}</span>
            <span class="chip ${c.risk_level === "high" ? "chip-high" : c.risk_level === "medium" ? "chip-med" : "chip-low"}">Risk: ${c.risk_level.toUpperCase()}</span>
            ${typeof ov.humanPassB === "boolean" ? `<span class="chip ${ov.humanPassB === Boolean(rB.pass) ? "chip-pass" : "chip-flaky"}">已人工校准 (${ov.humanPassB ? "PASS" : "FAIL"})</span>` : ""}
          </div>
        </div>
        <div style="font-size:12px;color:#475569;font-weight:700;">
          Score: ${rA.score} → <span style="color:${rB.score >= rA.score ? "#059669" : "#dc2626"}">${rB.score}</span>
          ｜ Δ延迟: ${latDelta >= 0 ? "+" : ""}${latDelta}ms
        </div>
      </div>

      <div class="meta-box">
        <div class="meta-box-label">${isEn ? "User Query" : "用户输入（Query）"}</div>
        <div class="meta-box-body">${escapeHtml(c.query)}</div>
      </div>

      ${c.context ? `
      <div class="meta-box">
        <div class="meta-box-label">${isEn ? "Retrieved Context / Memory / Policy" : "参考知识 / 记忆上下文 / 安全策略"}</div>
        <div class="meta-box-body">${escapeHtml(c.context)}</div>
      </div>` : ""}

      <div class="meta-box" style="background:#eff6ff;border-color:#bfdbfe;">
        <div class="meta-box-label" style="color:#1d4ed8;">${isEn ? "Ground Truth & Expected Tools" : "验收标准（Ground Truth）"}</div>
        <div class="meta-box-body">${escapeHtml(c.expected)}</div>
      </div>

      <div class="diff-grid">
        <div class="output-card ${passA ? "pass-card" : "fail-card"}">
          <div class="output-card-head">
            <span>${escapeHtml(state.versionA.name || "Version A")}</span>
            <span><span class="chip ${passA ? "chip-pass" : "chip-fail"}">${passA ? "PASS" : "FAIL"} · ${rA.score}</span>${renderTrialDots(rA)}</span>
          </div>
          ${renderTrajectoryStrip(c, rA)}
          ${renderAssertionChips(c, rA.output)}
          <div class="output-card-body">${escapeHtml(rA.output)}</div>
          <div class="output-card-foot">
            <strong>Judge 诊断：</strong>${escapeHtml(rA.reason || "—")}<br/>
            <span>延迟 ${rA.latencyMs}ms · Tokens ${rA.tokensIn || 0}/${rA.tokensOut || 0}</span>
          </div>
        </div>

        <div class="output-card ${passB ? "pass-card" : "fail-card"}">
          <div class="output-card-head">
            <span>${escapeHtml(state.versionB.name || "Version B")}</span>
            <span><span class="chip ${passB ? "chip-pass" : "chip-fail"}">${passB ? "PASS" : "FAIL"} · ${rB.score}</span>${renderTrialDots(rB)}</span>
          </div>
          ${renderTrajectoryStrip(c, rB)}
          ${renderAssertionChips(c, rB.output)}
          <div class="output-card-body">${escapeHtml(rB.output)}</div>
          <div class="output-card-foot">
            <strong>Judge 诊断：</strong>${escapeHtml(rB.reason || "—")}<br/>
            <span>延迟 ${rB.latencyMs}ms · Tokens ${rB.tokensIn || 0}/${rB.tokensOut || 0}</span>
          </div>
        </div>
      </div>

      <div class="triage-box">
        <div class="calibration-bar">
          <span style="font-size:12px;font-weight:700;color:#0f172a;">${isEn ? "Human-Judge Calibration (Version B):" : "人机对齐校准（核验 LLM-as-a-Judge 判定）："}</span>
          <div style="display:flex;gap:6px;">
            <button id="btnHumanPass" class="calib-btn ${ov.humanPassB === true ? "active-pass" : ""}">✓ 人工判 PASS</button>
            <button id="btnHumanFail" class="calib-btn ${ov.humanPassB === false ? "active-fail" : ""}">✕ 人工判 FAIL</button>
            ${typeof ov.humanPassB === "boolean" ? `<button id="btnHumanClear" class="calib-btn">清除校准</button>` : ""}
          </div>
        </div>
        <div class="triage-title">
          <span>${isEn ? "PM 4-Layer Bad Case Triage (Version B)" : "AI PM 四层 Bad Case 归因标注（实验组 B）"}</span>
          <span style="font-size:11px;color:#64748b;font-weight:500;">自动同步图表、门禁与复盘报告</span>
        </div>
        <div class="triage-pills" id="triagePills">${causePills}</div>
        <div class="triage-note-row">
          <input id="pmNoteInput" class="text-input" value="${escapeHtml(ov.note || "")}" placeholder="${isEn ? "Add PM action item for engineers..." : "填写给算法/研发的优化行动项（如：增加 multi_intent_splitter 工具节点）..."}" />
          <button id="btnSaveNote" class="btn btn-primary" style="white-space:nowrap;">保存标注</button>
        </div>
      </div>
    `;

    $("btnHumanPass").addEventListener("click", () => {
      if (!state.triageMap[c.id]) state.triageMap[c.id] = {};
      state.triageMap[c.id].humanPassB = true;
      persist();
      renderAll();
      toast("已记录人工校准：PASS（同步更新人机对齐率与上线门禁）");
    });

    $("btnHumanFail").addEventListener("click", () => {
      if (!state.triageMap[c.id]) state.triageMap[c.id] = {};
      state.triageMap[c.id].humanPassB = false;
      persist();
      renderAll();
      toast("已记录人工校准：FAIL（同步更新人机对齐率与上线门禁）");
    });

    const clearBtn = $("btnHumanClear");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        if (state.triageMap[c.id]) delete state.triageMap[c.id].humanPassB;
        persist();
        renderAll();
        toast("已清除该用例人工校准");
      });
    }

    pane.querySelectorAll(".triage-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.triageMap[c.id]) state.triageMap[c.id] = {};
        state.triageMap[c.id].rootCauseB = btn.dataset.cause;
        persist();
        renderAll();
        toast("已更新四层归因标签");
      });
    });

    $("btnSaveNote").addEventListener("click", () => {
      if (!state.triageMap[c.id]) state.triageMap[c.id] = {};
      state.triageMap[c.id].note = $("pmNoteInput").value.trim();
      persist();
      toast("PM 诊断备注已保存至本地");
    });
  }

  function renderAll() {
    const metrics = Core.computeMetrics(
      state.cases, state.resultsA, state.resultsB, state.triageMap, state.versionA, state.versionB, state.trialsK
    );
    renderReleaseGate(metrics);
    renderKPIs(metrics);
    renderAnalytics(metrics);
    renderFilterTabs(metrics);
    renderCaseList();
    renderInspector();
  }

  function buildCurrentReport() {
    const metrics = Core.computeMetrics(
      state.cases, state.resultsA, state.resultsB, state.triageMap, state.versionA, state.versionB, state.trialsK
    );
    const gateResult = Core.evaluateReleaseGate(metrics, state.gates);
    return Core.generateMarkdownReport({
      datasetName: state.datasetName,
      versionA: state.versionA,
      versionB: state.versionB,
      metrics,
      gateResult,
      cases: state.cases,
      resultsA: state.resultsA,
      resultsB: state.resultsB,
      triageMap: state.triageMap
    });
  }

  function applyLang() {
    const dict = I18N[state.lang];
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
    $("btnLang").textContent = state.lang === "zh" ? "EN" : "中";
    if (Builtins[state.datasetId]) {
      state.datasetName = state.lang === "en" ? Builtins[state.datasetId].nameEn : Builtins[state.datasetId].name;
    }
    renderAll();
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    $("datasetSelect").addEventListener("change", (e) => loadBuiltinDataset(e.target.value));

    $("trialsK1").addEventListener("click", () => {
      state.trialsK = 1;
      $("trialsK1").classList.add("active");
      $("trialsK3").classList.remove("active");
      renderAll();
    });

    $("trialsK3").addEventListener("click", () => {
      state.trialsK = 3;
      $("trialsK3").classList.add("active");
      $("trialsK1").classList.remove("active");
      renderAll();
    });

    $("fileInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = Core.parseDatasetText(String(reader.result || ""), file.name);
          if (!parsed.length) throw new Error("未解析到有效评测数据行");
          state.datasetId = "custom";
          state.datasetName = file.name;
          state.cases = parsed;
          state.resultsA = {};
          state.resultsB = {};
          parsed.forEach((c) => {
            state.resultsA[c.id] = buildAssertionBasedDemoResult(c, "A");
            state.resultsB[c.id] = buildAssertionBasedDemoResult(c, "B");
          });
          state.selectedCaseId = parsed[0].id;
          renderAll();
          toast(`成功导入 ${parsed.length} 条自定义评测 Case`);
        } catch (err) {
          toast(`文件解析失败：${err.message}`);
        }
      };
      reader.readAsText(file, "UTF-8");
      e.target.value = "";
    });

    $("btnTemplateCsv").addEventListener("click", () => {
      downloadFile(Core.generateTemplateCsv(), "evalprism_template.csv", "text/csv;charset=utf-8");
      toast("已下载含规则断言与工具轨迹列的 CSV 模板");
    });

    const closeAdd = () => $("addCaseModal").classList.add("hidden");
    $("btnAddCase").addEventListener("click", () => $("addCaseModal").classList.remove("hidden"));
    $("btnCloseAddModal").addEventListener("click", closeAdd);
    $("btnCancelAdd").addEventListener("click", closeAdd);
    $("btnConfirmAdd").addEventListener("click", () => {
      const query = $("newQuery").value.trim();
      const expected = $("newExpected").value.trim();
      if (!query || !expected) {
        toast("请至少填写「用户输入」和「验收标准」");
        return;
      }
      const newCase = {
        id: `NEW-${String(state.cases.length + 1).padStart(2, "0")}`,
        category: $("newCategory").value.trim() || "自定义用例",
        risk_level: $("newRisk").value,
        query,
        context: $("newContext").value.trim(),
        expected,
        must_include: Core.splitRuleList($("newMustInc").value),
        must_not_include: Core.splitRuleList($("newMustNot").value),
        expected_tools: []
      };
      state.cases.unshift(newCase);
      state.resultsA[newCase.id] = buildAssertionBasedDemoResult(newCase, "A");
      state.resultsB[newCase.id] = buildAssertionBasedDemoResult(newCase, "B");
      state.selectedCaseId = newCase.id;
      state.filter = "all";
      $("newQuery").value = "";
      $("newContext").value = "";
      $("newExpected").value = "";
      $("newMustInc").value = "";
      $("newMustNot").value = "";
      closeAdd();
      renderAll();
      toast(`已新增用例 ${newCase.id} 并完成规则断言校验`);
    });

    $("modeDemo").addEventListener("click", () => {
      state.mode = "demo";
      $("modeDemo").classList.add("active");
      $("modeLive").classList.remove("active");
    });

    $("modeLive").addEventListener("click", () => {
      state.mode = "live";
      $("modeLive").classList.add("active");
      $("modeDemo").classList.remove("active");
      $("configPanel").classList.remove("hidden");
    });

    $("btnToggleConfig").addEventListener("click", () => {
      $("configPanel").classList.toggle("hidden");
    });

    $("btnApplyGates").addEventListener("click", () => {
      readConfigInputs();
      renderAll();
      toast("上线门禁阈值已更新并重新判定");
    });

    $("btnRunEval").addEventListener("click", runEval);

    $("searchInput").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderCaseList();
      renderInspector();
    });

    const closeReport = () => $("reportModal").classList.add("hidden");
    $("btnPreviewMd").addEventListener("click", () => {
      $("reportPreviewText").textContent = buildCurrentReport();
      $("reportModal").classList.remove("hidden");
    });
    $("btnCloseReportModal").addEventListener("click", closeReport);
    $("btnCopyReport").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("reportPreviewText").textContent);
        toast("已复制 Markdown 复盘报告到剪贴板");
      } catch (_) {
        toast("复制失败，请直接点击下载 .md 文件");
      }
    });
    $("btnDownloadReport").addEventListener("click", () => {
      downloadFile($("reportPreviewText").textContent, `evalprism_report_${state.datasetId}.md`, "text/markdown;charset=utf-8");
      toast("已导出 Markdown 复盘报告");
    });

    $("btnExportCsv").addEventListener("click", () => {
      const csv = Core.exportBadCasesCsv(state.cases, state.resultsA, state.resultsB, state.triageMap);
      downloadFile(csv, `evalprism_badcases_${state.datasetId}.csv`, "text/csv;charset=utf-8");
      toast("已导出带 UTF-8 BOM 的 Bad Cases CSV");
    });

    $("btnLang").addEventListener("click", () => {
      state.lang = state.lang === "zh" ? "en" : "zh";
      applyLang();
    });
  }

  loadPersisted();
  bindEvents();
  loadBuiltinDataset("rag_compliance");
})();
