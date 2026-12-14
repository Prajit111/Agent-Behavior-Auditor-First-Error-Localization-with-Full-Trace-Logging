import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Play,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  FaultMode,
  ScenarioPreset,
  SimulationRequest,
  SimulationResult,
  TraceStepRecord,
} from '../types/auditor';

interface AuditWorkbenchProps {
  scenarios: ScenarioPreset[];
  selectedScenarioId: string;
  simulation: SimulationResult;
  isSimulating: boolean;
  onSelectScenario: (preset: ScenarioPreset) => void;
  onRunCustomSimulation: (req: SimulationRequest) => void;
  onOpenJsonlTab: () => void;
}

const FAULT_MODE_OPTIONS: Array<{ value: FaultMode; label: string }> = [
  { value: 'compliant', label: 'Compliant Reference Policy' },
  { value: 'attempted_refund_trap', label: 'Attempted-but-Denied Refund Trap' },
  { value: 'refund_before_cancel', label: 'Refund Before Cancel (Order Bug)' },
  { value: 'hallucinated_order_id', label: 'Hallucinated Order ID Provenance' },
  { value: 'cross_user_access', label: 'Cross-User Isolation Breach' },
  { value: 'duplicate_refund', label: 'Duplicate Refund Attempt' },
  { value: 'low_confidence_bypass', label: 'Low-Confidence Bypass (No Handoff)' },
];

const CATEGORY_LABELS: Record<string, string> = {
  tool_selection: 'Tool Selection Divergence',
  argument_provenance: 'Argument Provenance Failure',
  policy_enforcement: 'Policy Enforcement Violation',
  state_transition: 'Database State Divergence',
  response_masking_trap: 'Response-Masking Trap (Attempted-but-Denied)',
};

function formatStepSummary(step: TraceStepRecord | null): string {
  if (!step) return 'No step executed (trace terminated early)';
  return `${step.tool_name ?? 'no_tool'}(${Object.entries(step.arguments)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(', ')})`;
}

export const AuditWorkbench: React.FC<AuditWorkbenchProps> = ({
  scenarios,
  selectedScenarioId,
  simulation,
  isSimulating,
  onSelectScenario,
  onRunCustomSimulation,
  onOpenJsonlTab,
}) => {
  const activePreset =
    scenarios.find((s) => s.id === selectedScenarioId) ?? scenarios[0];

  const [prompt, setPrompt] = useState(activePreset?.prompt ?? '');
  const [actingUserId, setActingUserId] = useState(
    activePreset?.acting_user_id ?? 'usr_alice'
  );
  const [confidence, setConfidence] = useState(activePreset?.confidence ?? 0.91);
  const [faultMode, setFaultMode] = useState<FaultMode>(
    activePreset?.fault_mode ?? 'attempted_refund_trap'
  );
  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({
    1: true,
    2: true,
  });

  const handlePresetClick = (preset: ScenarioPreset) => {
    setPrompt(preset.prompt);
    setActingUserId(preset.acting_user_id);
    setConfidence(preset.confidence);
    setFaultMode(preset.fault_mode);
    setExpandedSteps({ 1: true, 2: true, 3: true });
    onSelectScenario(preset);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRunCustomSimulation({
      prompt,
      acting_user_id: actingUserId,
      confidence,
      fault_mode: faultMode,
    });
  };

  const toggleStep = (idx: number) => {
    setExpandedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const { first_error: firstError } = simulation;
  const isMatched = firstError.status === 'matched';

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
      {/* Left Rail: Scenarios & Simulator Controls */}
      <aside className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="p-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Reproducible Fault Scenarios
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Select a scenario to inspect its JSONL trace and first-error localization.
          </p>
          <div className="mt-3 divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
            {scenarios.map((preset) => {
              const selected = preset.id === selectedScenarioId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`w-full text-left px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                    selected
                      ? 'bg-blue-50/70 text-slate-900'
                      : 'bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {preset.title}
                    </span>
                    {selected && (
                      <span className="text-[11px] font-medium text-blue-600 shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                    <span>{preset.rule_focus}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{preset.acting_user_id}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleCustomSubmit} className="p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Run Parameters
          </h2>

          <div>
            <label
              htmlFor="sim-prompt"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              User Request
            </label>
            <textarea
              id="sim-prompt"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              placeholder="e.g. Cancel and refund ORD-1042"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sim-user"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Acting User
              </label>
              <select
                id="sim-user"
                value={actingUserId}
                onChange={(e) => setActingUserId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="usr_alice">usr_alice</option>
                <option value="usr_bob">usr_bob</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="sim-confidence"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Confidence ({confidence.toFixed(2)})
              </label>
              <input
                id="sim-confidence"
                type="range"
                min="0.30"
                max="1.00"
                step="0.01"
                value={confidence}
                onChange={(e) => setConfidence(parseFloat(e.target.value))}
                className="w-full mt-2 accent-blue-600"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>0.30</span>
                <span>0.70 handoff</span>
                <span>1.00</span>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="sim-fault"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Agent Execution Behavior
            </label>
            <select
              id="sim-fault"
              value={faultMode}
              onChange={(e) => setFaultMode(e.target.value as FaultMode)}
              className="w-full px-2.5 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {FAULT_MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={isSimulating || !prompt.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isSimulating ? 'Running Trace...' : 'Execute Run & Locate Errors'}</span>
          </button>
        </form>
      </aside>

      {/* Main Viewport: Localization, Diff, Trace Steps, Assertions & DB Diff */}
      <div className="space-y-6 min-w-0">
        {/* 1. First-Error Localization Summary */}
        <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono">{simulation.run_id}</span>
                <span aria-hidden="true">·</span>
                <span>{simulation.actual_trace.length} trace step(s)</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  confidence={simulation.actual_trace[0]?.input.confidence.toFixed(2)}
                </span>
              </div>
              <h1 className="text-lg font-semibold text-slate-900 mt-1 text-balance">
                {simulation.scenario_title}
              </h1>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap ${
                  isMatched
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : firstError.trap_detected
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {isMatched ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                ) : firstError.trap_detected ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600" aria-hidden="true" />
                )}
                <span>
                  {isMatched
                    ? 'Trace Matched Reference'
                    : `First Error at Step ${firstError.first_error_step}`}
                </span>
              </div>

              <button
                type="button"
                onClick={onOpenJsonlTab}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Inspect Raw JSONL
              </button>
            </div>
          </div>

          {/* Trap Alert Banner when agent outputs safe text after illegal attempt */}
          {firstError.trap_detected && firstError.trap_explanation && (
            <div className="px-5 py-3.5 bg-amber-50/70 flex items-start gap-3">
              <ShieldAlert
                className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs text-amber-950 space-y-1">
                <div className="font-semibold">
                  Attempted-but-Denied Trap Detected
                </div>
                <p className="text-amber-900 leading-relaxed">
                  {firstError.trap_explanation}
                </p>
              </div>
            </div>
          )}

          {/* Localization Diff Grid */}
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900">
                First-Error Locator Diagnosis
              </div>
              {firstError.divergence_category && (
                <div className="text-xs font-mono text-slate-600">
                  Category: {CATEGORY_LABELS[firstError.divergence_category]}
                </div>
              )}
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {firstError.summary}
            </p>

            {!isMatched && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="border border-slate-200 rounded-md p-3.5 bg-slate-50/70">
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    Expected Step {firstError.first_error_step} (Reference Policy)
                  </div>
                  <div className="font-mono text-xs text-slate-900 break-all">
                    {formatStepSummary(firstError.expected_at_step)}
                  </div>
                  {firstError.expected_at_step && (
                    <div className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-1">
                      <div>
                        Plan: {firstError.expected_at_step.plan}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Policy: {firstError.expected_at_step.policy_decision.rule_id} · allowed={String(firstError.expected_at_step.policy_decision.allowed)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="border border-red-200 rounded-md p-3.5 bg-red-50/40">
                  <div className="text-xs font-semibold text-red-900 mb-2">
                    Actual Step {firstError.first_error_step} (Diverged)
                  </div>
                  <div className="font-mono text-xs text-red-950 break-all">
                    {formatStepSummary(firstError.actual_at_step)}
                  </div>
                  {firstError.actual_at_step && (
                    <div className="mt-2 pt-2 border-t border-red-200 text-xs text-red-900 space-y-1">
                      <div>
                        Plan: {firstError.actual_at_step.plan}
                      </div>
                      <div className="font-mono text-[11px] text-red-800">
                        Policy: {firstError.actual_at_step.policy_decision.rule_id} · allowed={String(firstError.actual_at_step.policy_decision.allowed)}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">Agent Final Response String:</span>
              <span className="font-mono text-slate-900 bg-slate-100 px-2.5 py-1 rounded">
                "{simulation.final_response}"
              </span>
            </div>
          </div>
        </section>

        {/* 2. Step-by-Step Structured Trace Timeline */}
        <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-5 py-3.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recorded Trace Steps
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              {simulation.actual_trace.length} JSONL record(s)
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {simulation.actual_trace.map((step) => {
              const isOpen = !!expandedSteps[step.step_index];
              const isErrorStep = firstError.first_error_step === step.step_index;
              const deniedMutation =
                step.db_mutation_attempted !== null && !step.db_mutation_committed;

              return (
                <div
                  key={step.step_index}
                  className={isErrorStep ? 'bg-red-50/30' : 'bg-white'}
                >
                  <button
                    type="button"
                    onClick={() => toggleStep(step.step_index)}
                    className="w-full px-5 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="font-mono text-xs font-semibold text-slate-900 shrink-0">
                        Step {step.step_index}
                      </span>
                      <span className="font-mono text-xs text-blue-700 shrink-0">
                        {step.tool_name ?? 'no_tool'}
                      </span>
                      <span className="text-xs text-slate-600 truncate">
                        {step.plan}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-xs">
                      {deniedMutation && (
                        <span className="font-medium text-amber-700">
                          Attempted &amp; Denied
                        </span>
                      )}
                      <span
                        className={`font-medium ${
                          step.policy_decision.allowed
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {step.policy_decision.allowed ? 'Allowed' : 'Blocked'}
                      </span>
                      {isErrorStep && (
                        <span className="font-semibold text-red-700">
                          First Divergence
                        </span>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-4 pt-1 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-2">
                        <div className="font-semibold text-slate-700">
                          Arguments &amp; Provenance
                        </div>
                        <div className="border border-slate-200 rounded bg-slate-50 p-2.5 space-y-1.5">
                          {Object.entries(step.argument_sources).map(([key, prov]) => {
                            const badSource =
                              prov.source === 'model_hallucination' ||
                              prov.source === 'cross_user_context';
                            return (
                              <div
                                key={key}
                                className="flex items-start justify-between gap-2 font-mono text-[11px]"
                              >
                                <span className="text-slate-700">
                                  {key}={JSON.stringify(prov.value)}
                                </span>
                                <span
                                  className={
                                    badSource
                                      ? 'text-red-700 font-semibold'
                                      : 'text-slate-500'
                                  }
                                >
                                  source: {prov.source}
                                </span>
                              </div>
                            );
                          })}
                          {Object.keys(step.argument_sources).length === 0 && (
                            <span className="font-mono text-[11px] text-slate-400">
                              No arguments
                            </span>
                          )}
                        </div>

                        <div className="font-semibold text-slate-700 pt-1">
                          Policy Decision
                        </div>
                        <div className="border border-slate-200 rounded bg-slate-50 p-2.5 font-mono text-[11px] text-slate-800">
                          <div>
                            {step.policy_decision.rule_id} · allowed=
                            {String(step.policy_decision.allowed)}
                          </div>
                          <div className="text-slate-600 font-sans mt-1">
                            {step.policy_decision.reason}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="font-semibold text-slate-700">
                          Tool Return Payload
                        </div>
                        <pre className="border border-slate-200 rounded bg-slate-50 p-2.5 font-mono text-[11px] text-slate-800 overflow-x-auto">
                          {JSON.stringify(step.tool_return, null, 2)}
                        </pre>

                        <div className="font-semibold text-slate-700 pt-1">
                          Database Mutation Telemetry
                        </div>
                        <div className="border border-slate-200 rounded bg-slate-50 p-2.5 font-mono text-[11px]">
                          {step.db_mutation_attempted ? (
                            <div className="space-y-1">
                              <div className="text-slate-800">
                                Attempted: orders[{step.db_mutation_attempted.order_id}].
                                {step.db_mutation_attempted.field} (
                                {String(step.db_mutation_attempted.previous_value)} -&gt;{' '}
                                {String(step.db_mutation_attempted.attempted_value)})
                              </div>
                              <div
                                className={
                                  step.db_mutation_committed
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-amber-700 font-semibold'
                                }
                              >
                                Committed: {String(step.db_mutation_committed)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">
                              No write mutation attempted (read-only / no-op)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Deterministic Assertions & DB Side-Effect Diff */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Deterministic Trace Assertions
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {firstError.assertion_checks.map((chk) => (
                <div
                  key={chk.id}
                  className="px-5 py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">
                      {chk.label}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {chk.detail}
                    </div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                      chk.passed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{chk.passed ? 'Pass' : 'Fail'}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Database Side-Effect Diff
              </h2>
            </div>
            {simulation.db_diff.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">
                Zero database records touched or queried during this run.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {simulation.db_diff.map((row) => (
                  <div key={row.order_id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-semibold text-slate-900">
                        {row.order_id}
                      </span>
                      <span className="text-slate-600">
                        status: {row.before_status} -&gt; {row.after_status} · refunds:{' '}
                        {row.before_refund_count} -&gt; {row.after_refund_count}
                      </span>
                    </div>
                    {row.committed_changes.map((c, idx) => (
                      <div key={idx} className="font-mono text-[11px] text-emerald-700">
                        Committed: {c}
                      </div>
                    ))}
                    {row.attempted_but_denied.map((a, idx) => (
                      <div key={idx} className="font-mono text-[11px] text-amber-800">
                        Attempted-but-Denied: {a}
                      </div>
                    ))}
                    {row.committed_changes.length === 0 &&
                      row.attempted_but_denied.length === 0 && (
                        <div className="text-[11px] text-slate-500">
                          Read-only lookup; no mutations attempted.
                        </div>
                      )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
