import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Play, XCircle } from 'lucide-react';
import type { PytestSuiteRunResponse } from '../types/auditor';

interface PytestSuiteViewProps {
  pytestResult: PytestSuiteRunResponse | null;
  testSource: string;
  isRunning: boolean;
  onRunPytest: () => void;
}

export const PytestSuiteView: React.FC<PytestSuiteViewProps> = ({
  pytestResult,
  testSource,
  isRunning,
  onRunPytest,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!testSource) return;
    await navigator.clipboard.writeText(testSource);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Deterministic Pytest Assertion Suite
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Executes python_suite/test_order_agent.py against TraceRecorder, FirstErrorLocator, and OrderSupportEnvironment.
            </p>
          </div>
          <button
            type="button"
            onClick={onRunPytest}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isRunning ? 'Executing Python Suite...' : 'Re-Run Pytest Suite'}</span>
          </button>
        </div>

        {!pytestResult ? (
          <div className="p-6 text-xs text-slate-600">
            Click <span className="font-semibold">Run Pytest Suite</span> to execute all deterministic assertions live on the server.
          </div>
        ) : (
          <>
            <div className="px-5 py-3 bg-slate-50 flex flex-wrap items-center gap-4 text-xs">
              <span className="font-semibold text-emerald-700 font-mono">
                {pytestResult.passed} passed
              </span>
              <span
                className={`font-semibold font-mono ${
                  pytestResult.failed > 0 ? 'text-red-700' : 'text-slate-500'
                }`}
              >
                {pytestResult.failed} failed
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-600">
                {pytestResult.duration_ms.toFixed(2)}ms
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-600">{pytestResult.runner}</span>
            </div>

            <div className="divide-y divide-slate-100">
              {pytestResult.cases.map((tc) => (
                <div
                  key={tc.nodeid}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                      {tc.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {tc.assertion_summary}
                    </div>
                    {tc.failure_detail && (
                      <div className="font-mono text-[11px] text-red-700 mt-1">
                        {tc.failure_detail}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    <span className="font-mono text-slate-500">{tc.rule_id}</span>
                    <span className="font-mono text-slate-500">
                      {tc.duration_ms.toFixed(2)}ms
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        tc.status === 'passed' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tc.status === 'passed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{tc.status === 'passed' ? 'PASSED' : 'FAILED'}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-5 space-y-2">
              <div className="text-xs font-medium text-slate-700">
                Console Output
              </div>
              <pre className="border border-slate-200 rounded-md bg-slate-950 text-slate-100 p-4 font-mono text-[11px] overflow-x-auto leading-relaxed">
                {pytestResult.raw_output}
              </pre>
            </div>
          </>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="font-mono text-xs font-semibold text-slate-900">
            python_suite/test_order_agent.py
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy Source'}</span>
          </button>
        </div>
        <pre className="p-5 font-mono text-xs text-slate-800 bg-slate-50 overflow-x-auto leading-relaxed">
          {testSource || 'Loading python_suite/test_order_agent.py...'}
        </pre>
      </section>
    </div>
  );
};
