import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { SimulationResult } from '../types/auditor';

interface JsonlTraceViewProps {
  simulation: SimulationResult;
}

export const JsonlTraceView: React.FC<JsonlTraceViewProps> = ({ simulation }) => {
  const [copied, setCopied] = useState(false);
  const [prettyStep, setPrettyStep] = useState<number>(1);

  const rawJsonl = simulation.jsonl_lines.join('\n');

  const handleCopy = async () => {
    await navigator.clipboard.writeText(rawJsonl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([rawJsonl + '\n'], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${simulation.run_id}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedRecord =
    simulation.actual_trace.find((s) => s.step_index === prettyStep) ??
    simulation.actual_trace[0];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Structured JSONL Trace Recorder
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              One JSON object per line capturing input, plan, tool name, argument provenance, tool return, policy decision, and final state.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied JSONL' : 'Copy JSONL'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download .jsonl</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-3">
          <div className="text-xs font-medium text-slate-700">
            Raw JSONL Stream ({simulation.jsonl_lines.length} lines)
          </div>
          <div className="border border-slate-200 rounded-md bg-slate-950 text-slate-100 p-4 overflow-x-auto space-y-2">
            {simulation.jsonl_lines.map((line, i) => (
              <div key={i} className="font-mono text-[11px] leading-relaxed whitespace-pre">
                <span className="text-slate-500 select-none mr-3">{i + 1}</span>
                {line}
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="text-xs font-medium text-slate-700">
              Parsed JSONL Line Inspector
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md">
              {simulation.actual_trace.map((step) => (
                <button
                  key={step.step_index}
                  type="button"
                  onClick={() => setPrettyStep(step.step_index)}
                  className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                    prettyStep === step.step_index
                      ? 'bg-white text-slate-900 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Line {step.step_index}
                </button>
              ))}
            </div>
          </div>

          {selectedRecord && (
            <pre className="border border-slate-200 rounded-md bg-slate-50 p-4 font-mono text-xs text-slate-800 overflow-x-auto">
              {JSON.stringify(selectedRecord, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
