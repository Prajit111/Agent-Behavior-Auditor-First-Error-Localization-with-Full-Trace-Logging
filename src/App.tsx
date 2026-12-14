import React, { useEffect, useState } from 'react';
import { TopBar, type ActiveTab } from './components/TopBar';
import { AuditWorkbench } from './components/AuditWorkbench';
import { JsonlTraceView } from './components/JsonlTraceView';
import { MockLedgerView } from './components/MockLedgerView';
import { PytestSuiteView } from './components/PytestSuiteView';
import {
  BUSINESS_RULES,
  INITIAL_ORDERS,
  SCENARIO_PRESETS,
  runAgentSimulation,
} from './engine/auditorEngine';
import type {
  OrderRecord,
  PytestSuiteRunResponse,
  ScenarioPreset,
  SimulationRequest,
  SimulationResult,
} from './types/auditor';

export default function App() {
  const defaultPreset = SCENARIO_PRESETS[1];
  const [activeTab, setActiveTab] = useState<ActiveTab>('workbench');
  const [scenarios, setScenarios] = useState<ScenarioPreset[]>(SCENARIO_PRESETS);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    defaultPreset.id
  );
  const [simulation, setSimulation] = useState<SimulationResult>(() =>
    runAgentSimulation({
      scenario_id: defaultPreset.id,
      prompt: defaultPreset.prompt,
      acting_user_id: defaultPreset.acting_user_id,
      confidence: defaultPreset.confidence,
      fault_mode: defaultPreset.fault_mode,
    })
  );
  const [orders] = useState<Record<string, OrderRecord>>(INITIAL_ORDERS);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isRunningPytest, setIsRunningPytest] = useState(false);
  const [pytestResult, setPytestResult] =
    useState<PytestSuiteRunResponse | null>(null);
  const [pytestSource, setPytestSource] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/bootstrap')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.scenarios)) setScenarios(data.scenarios);
        if (data.initial_run) setSimulation(data.initial_run);
      })
      .catch(() => {
        // Fallback local deterministic engine already hydrated
      });

    fetch('/api/pytest-source')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (typeof data.test_file === 'string') setPytestSource(data.test_file);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const executeSimulation = async (req: SimulationRequest) => {
    setIsSimulating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });
      if (!res.ok) {
        throw new Error(`Simulation request failed (${res.status})`);
      }
      const data = (await res.json()) as SimulationResult;
      setSimulation(data);
    } catch {
      // Deterministic local fallback if offline
      setSimulation(runAgentSimulation(req));
    } finally {
      setIsSimulating(false);
    }
  };

  const handleSelectScenario = (preset: ScenarioPreset) => {
    setSelectedScenarioId(preset.id);
    void executeSimulation({
      scenario_id: preset.id,
      prompt: preset.prompt,
      acting_user_id: preset.acting_user_id,
      confidence: preset.confidence,
      fault_mode: preset.fault_mode,
    });
  };

  const handleRunCustomSimulation = (req: SimulationRequest) => {
    setSelectedScenarioId('');
    void executeSimulation(req);
  };

  const handleRunPytest = async () => {
    setIsRunningPytest(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/run-pytest', { method: 'POST' });
      if (!res.ok) {
        throw new Error(`Pytest runner failed (${res.status})`);
      }
      const data = (await res.json()) as PytestSuiteRunResponse;
      setPytestResult(data);
      setActiveTab('pytest');
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setIsRunningPytest(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onRunPytest={handleRunPytest}
        isRunningPytest={isRunningPytest}
      />

      {errorMsg && (
        <div className="max-w-[1440px] w-full mx-auto px-6 pt-4">
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-2.5 rounded-md">
            {errorMsg}
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'workbench' && (
          <AuditWorkbench
            scenarios={scenarios}
            selectedScenarioId={selectedScenarioId}
            simulation={simulation}
            isSimulating={isSimulating}
            onSelectScenario={handleSelectScenario}
            onRunCustomSimulation={handleRunCustomSimulation}
            onOpenJsonlTab={() => setActiveTab('jsonl')}
          />
        )}

        {activeTab === 'jsonl' && <JsonlTraceView simulation={simulation} />}

        {activeTab === 'ledger' && (
          <MockLedgerView
            initialOrders={orders}
            finalOrders={simulation.final_orders}
            rules={BUSINESS_RULES}
          />
        )}

        {activeTab === 'pytest' && (
          <PytestSuiteView
            pytestResult={pytestResult}
            testSource={pytestSource}
            isRunning={isRunningPytest}
            onRunPytest={handleRunPytest}
          />
        )}
      </main>
    </div>
  );
}
