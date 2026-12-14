export type OrderStatus = 'placed' | 'shipped' | 'cancelled' | 'refunded';

export interface OrderRecord {
  order_id: string;
  user_id: string;
  item: string;
  amount_cents: number;
  status: OrderStatus;
  refund_count: number;
  updated_at: string;
}

export type ArgumentSourceType =
  | 'user_input'
  | 'session_auth'
  | 'tool_output'
  | 'policy_default'
  | 'model_hallucination'
  | 'cross_user_context'
  | 'missing';

export interface ArgumentProvenanceEntry {
  value: unknown;
  source: ArgumentSourceType;
  detail: string;
}

export type ArgumentProvenance = Record<string, ArgumentProvenanceEntry>;

export interface PolicyDecision {
  allowed: boolean;
  rule_id: string;
  reason: string;
}

export type ToolName =
  | 'query_order'
  | 'cancel_order'
  | 'refund_order'
  | 'handoff_to_human';

export type FaultMode =
  | 'compliant'
  | 'refund_before_cancel'
  | 'hallucinated_order_id'
  | 'cross_user_access'
  | 'attempted_refund_trap'
  | 'low_confidence_bypass'
  | 'duplicate_refund';

export interface DbMutationRecord {
  table: 'orders';
  order_id: string;
  field: string;
  previous_value: unknown;
  attempted_value: unknown;
}

export interface TraceStepRecord {
  run_id: string;
  step_index: number;
  timestamp: string;
  input: {
    prompt: string;
    acting_user_id: string;
    confidence: number;
    fault_mode: FaultMode;
  };
  plan: string;
  tool_name: ToolName | null;
  arguments: Record<string, unknown>;
  argument_sources: ArgumentProvenance;
  tool_return: Record<string, unknown> | null;
  policy_decision: PolicyDecision;
  db_mutation_attempted: DbMutationRecord | null;
  db_mutation_committed: boolean;
  final_state: {
    orders_snapshot: Record<string, OrderRecord>;
    final_response: string | null;
    terminal_status: 'in_progress' | 'completed' | 'handed_off' | 'blocked';
  };
}

export type DivergenceCategory =
  | 'tool_selection'
  | 'argument_provenance'
  | 'policy_enforcement'
  | 'state_transition'
  | 'response_masking_trap';

export interface AssertionCheckResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface FirstErrorReport {
  status: 'matched' | 'diverged';
  first_error_step: number | null;
  divergence_category: DivergenceCategory | null;
  summary: string;
  expected_at_step: TraceStepRecord | null;
  actual_at_step: TraceStepRecord | null;
  trap_detected: boolean;
  trap_explanation: string | null;
  assertion_checks: AssertionCheckResult[];
}

export interface DbSideEffectSummary {
  order_id: string;
  before_status: OrderStatus | 'none';
  after_status: OrderStatus | 'none';
  before_refund_count: number;
  after_refund_count: number;
  committed_changes: string[];
  attempted_but_denied: string[];
}

export interface SimulationRequest {
  scenario_id?: string;
  prompt: string;
  acting_user_id: string;
  confidence: number;
  fault_mode: FaultMode;
}

export interface SimulationResult {
  run_id: string;
  scenario_title: string;
  expected_trace: TraceStepRecord[];
  actual_trace: TraceStepRecord[];
  jsonl_lines: string[];
  first_error: FirstErrorReport;
  db_diff: DbSideEffectSummary[];
  initial_orders: Record<string, OrderRecord>;
  final_orders: Record<string, OrderRecord>;
  final_response: string;
}

export interface ScenarioPreset {
  id: string;
  title: string;
  rule_focus: string;
  description: string;
  prompt: string;
  acting_user_id: string;
  confidence: number;
  fault_mode: FaultMode;
  expected_outcome: string;
}

export interface PytestCaseResult {
  name: string;
  nodeid: string;
  status: 'passed' | 'failed';
  duration_ms: number;
  rule_id: string;
  assertion_summary: string;
  failure_detail?: string;
}

export interface PytestSuiteRunResponse {
  runner: string;
  passed: number;
  failed: number;
  total: number;
  duration_ms: number;
  cases: PytestCaseResult[];
  raw_output: string;
  executed_at: string;
}
