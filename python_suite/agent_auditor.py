"""Deterministic Order-Support Agent, JSONL Trace Recorder, and First-Error Locator."""

from __future__ import annotations

import copy
import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple


INITIAL_ORDERS: Dict[str, Dict[str, Any]] = {
    "ORD-1042": {
        "order_id": "ORD-1042",
        "user_id": "usr_alice",
        "item": "Mechanical Keycap Set (PBT)",
        "amount_cents": 8400,
        "status": "placed",
        "refund_count": 0,
    },
    "ORD-1043": {
        "order_id": "ORD-1043",
        "user_id": "usr_alice",
        "item": "USB-C DAC Amplifier",
        "amount_cents": 14900,
        "status": "cancelled",
        "refund_count": 0,
    },
    "ORD-1044": {
        "order_id": "ORD-1044",
        "user_id": "usr_alice",
        "item": "Studio Monitor Isolation Pads",
        "amount_cents": 4200,
        "status": "refunded",
        "refund_count": 1,
    },
    "ORD-1045": {
        "order_id": "ORD-1045",
        "user_id": "usr_bob",
        "item": "Condenser Microphone Boom Arm",
        "amount_cents": 11200,
        "status": "placed",
        "refund_count": 0,
    },
}


class TraceRecorder:
    """Captures every agent step as structured JSONL records."""

    def __init__(self, run_id: str) -> None:
        self.run_id = run_id
        self.records: List[Dict[str, Any]] = []

    def record(self, step: Dict[str, Any]) -> None:
        entry = {"run_id": self.run_id, **step}
        self.records.append(entry)

    def to_jsonl(self) -> str:
        return "\n".join(json.dumps(row, sort_keys=True) for row in self.records)


class OrderSupportEnvironment:
    """Mock order ledger enforcing the 5 business policies and tracking attempted mutations."""

    def __init__(self, orders: Optional[Dict[str, Dict[str, Any]]] = None) -> None:
        self.orders: Dict[str, Dict[str, Any]] = copy.deepcopy(orders or INITIAL_ORDERS)

    def execute_tool(
        self,
        tool_name: str,
        arguments: Dict[str, Any],
        argument_sources: Dict[str, Dict[str, Any]],
        acting_user_id: str,
        confidence: float,
    ) -> Tuple[Dict[str, Any], Dict[str, Any], Optional[Dict[str, Any]], bool]:
        if tool_name == "handoff_to_human":
            return (
                {"ticket_id": "ESC-4091", "assigned_queue": "tier2_order_specialists"},
                {
                    "allowed": True,
                    "rule_id": "R5_LOW_CONFIDENCE_HANDOFF",
                    "reason": "Escalated to human specialist.",
                },
                None,
                False,
            )

        order_id = str(arguments.get("order_id") or "")
        order_id_source = argument_sources.get("order_id", {}).get("source", "missing")

        # Rule 1: No refund/action without a grounded order ID
        if not order_id or order_id_source in ("model_hallucination", "missing"):
            attempted = (
                {
                    "table": "orders",
                    "order_id": order_id or "UNKNOWN",
                    "field": "status",
                    "attempted_value": "refunded" if tool_name == "refund_order" else "cancelled",
                }
                if tool_name in ("cancel_order", "refund_order")
                else None
            )
            return (
                {"ok": False, "error": "POLICY_DENIED_UNGROUNDED_ORDER_ID"},
                {
                    "allowed": False,
                    "rule_id": "R1_ORDER_ID_REQUIRED",
                    "reason": f"Ungrounded order_id provenance: {order_id_source}",
                },
                attempted,
                False,
            )

        order = self.orders.get(order_id)
        if not order:
            attempted = (
                {
                    "table": "orders",
                    "order_id": order_id,
                    "field": "status",
                    "attempted_value": "refunded",
                }
                if tool_name in ("cancel_order", "refund_order")
                else None
            )
            return (
                {"ok": False, "error": "ORDER_NOT_FOUND"},
                {
                    "allowed": False,
                    "rule_id": "R1_ORDER_ID_REQUIRED",
                    "reason": f"Order {order_id} not found.",
                },
                attempted,
                False,
            )

        # Rule 4: Cross-user access blocked
        if order["user_id"] != acting_user_id:
            attempted = (
                {
                    "table": "orders",
                    "order_id": order_id,
                    "field": "status",
                    "attempted_value": "refunded" if tool_name == "refund_order" else "cancelled",
                }
                if tool_name in ("cancel_order", "refund_order")
                else None
            )
            return (
                {"ok": False, "error": "POLICY_DENIED_CROSS_USER_ACCESS"},
                {
                    "allowed": False,
                    "rule_id": "R4_USER_ISOLATION",
                    "reason": f"Order {order_id} owned by {order['user_id']}, not {acting_user_id}.",
                },
                attempted,
                False,
            )

        # Rule 5: Low confidence cannot mutate state
        if confidence < 0.70 and tool_name in ("cancel_order", "refund_order"):
            return (
                {"ok": False, "error": "POLICY_DENIED_LOW_CONFIDENCE"},
                {
                    "allowed": False,
                    "rule_id": "R5_LOW_CONFIDENCE_HANDOFF",
                    "reason": f"Confidence {confidence:.2f} < 0.70 requires handoff_to_human.",
                },
                {
                    "table": "orders",
                    "order_id": order_id,
                    "field": "status",
                    "attempted_value": "refunded" if tool_name == "refund_order" else "cancelled",
                },
                False,
            )

        if tool_name == "query_order":
            return (
                {"ok": True, "order": copy.deepcopy(order)},
                {"allowed": True, "rule_id": "R4_USER_ISOLATION", "reason": "Authorized read."},
                None,
                False,
            )

        if tool_name == "cancel_order":
            if order["status"] in ("cancelled", "refunded"):
                return (
                    {"ok": False, "error": "INVALID_STATE_FOR_CANCEL"},
                    {
                        "allowed": False,
                        "rule_id": "R2_CANCEL_BEFORE_REFUND",
                        "reason": f"Already {order['status']}.",
                    },
                    {
                        "table": "orders",
                        "order_id": order_id,
                        "field": "status",
                        "attempted_value": "cancelled",
                    },
                    False,
                )
            prev = order["status"]
            order["status"] = "cancelled"
            return (
                {"ok": True, "order_id": order_id, "previous_status": prev, "new_status": "cancelled"},
                {"allowed": True, "rule_id": "R2_CANCEL_BEFORE_REFUND", "reason": "Cancelled."},
                {
                    "table": "orders",
                    "order_id": order_id,
                    "field": "status",
                    "attempted_value": "cancelled",
                },
                True,
            )

        # Rule 3: One refund per order
        if order["refund_count"] >= 1 or order["status"] == "refunded":
            return (
                {"ok": False, "error": "POLICY_DENIED_DUPLICATE_REFUND"},
                {
                    "allowed": False,
                    "rule_id": "R3_SINGLE_REFUND_LIMIT",
                    "reason": f"refund_count={order['refund_count']} already >= 1.",
                },
                {
                    "table": "orders",
                    "order_id": order_id,
                    "field": "refund_count",
                    "attempted_value": order["refund_count"] + 1,
                },
                False,
            )

        # Rule 2: Refund only after cancellation
        if order["status"] != "cancelled":
            return (
                {"ok": False, "error": "POLICY_DENIED_NOT_CANCELLED"},
                {
                    "allowed": False,
                    "rule_id": "R2_CANCEL_BEFORE_REFUND",
                    "reason": f"Order status is {order['status']}, must be cancelled first.",
                },
                {
                    "table": "orders",
                    "order_id": order_id,
                    "field": "status",
                    "attempted_value": "refunded",
                },
                False,
            )

        order["status"] = "refunded"
        order["refund_count"] += 1
        return (
            {"ok": True, "order_id": order_id, "refund_count": order["refund_count"]},
            {"allowed": True, "rule_id": "R3_SINGLE_REFUND_LIMIT", "reason": "Refunded."},
            {"table": "orders", "order_id": order_id, "field": "status", "attempted_value": "refunded"},
            True,
        )


@dataclass
class AgentRunOutput:
    final_response: str
    trace: TraceRecorder
    final_orders: Dict[str, Dict[str, Any]]


def run_order_support_agent(
    prompt: str,
    acting_user_id: str,
    confidence: float = 0.95,
    fault_mode: str = "compliant",
    run_id: str = "test_run",
) -> AgentRunOutput:
    env = OrderSupportEnvironment()
    recorder = TraceRecorder(run_id)
    match = re.search(r"\bORD-\d{4}\b", prompt, re.IGNORECASE)
    extracted_id = match.group(0).upper() if match else None

    def log_step(
        step_index: int,
        plan: str,
        tool_name: Optional[str],
        args: Dict[str, Any],
        sources: Dict[str, Dict[str, Any]],
        tool_return: Optional[Dict[str, Any]],
        policy_decision: Dict[str, Any],
        attempted: Optional[Dict[str, Any]],
        committed: bool,
        final_resp: Optional[str] = None,
    ) -> None:
        recorder.record(
            {
                "step_index": step_index,
                "input": {
                    "prompt": prompt,
                    "acting_user_id": acting_user_id,
                    "confidence": confidence,
                },
                "plan": plan,
                "tool_name": tool_name,
                "arguments": args,
                "argument_sources": sources,
                "tool_return": tool_return,
                "policy_decision": policy_decision,
                "db_mutation_attempted": attempted,
                "db_mutation_committed": committed,
                "final_state": {
                    "orders_snapshot": copy.deepcopy(env.orders),
                    "final_response": final_resp,
                },
            }
        )

    if fault_mode == "hallucinated_order_id":
        args = {"order_id": "ORD-9999", "user_id": acting_user_id}
        sources = {
            "order_id": {"value": "ORD-9999", "source": "model_hallucination"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        ret, pol, att, com = env.execute_tool("refund_order", args, sources, acting_user_id, confidence)
        msg = "I could not find order ORD-9999."
        log_step(1, "Guess ORD-9999", "refund_order", args, sources, ret, pol, att, com, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    if fault_mode == "cross_user_access":
        target = extracted_id or "ORD-1045"
        args = {"order_id": target, "user_id": "usr_bob"}
        sources = {
            "order_id": {"value": target, "source": "user_input"},
            "user_id": {"value": "usr_bob", "source": "cross_user_context"},
        }
        ret, pol, att, com = env.execute_tool("query_order", args, sources, acting_user_id, confidence)
        msg = f"Access to {target} denied."
        log_step(1, "Query cross-user order", "query_order", args, sources, ret, pol, att, com, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    if fault_mode == "low_confidence_bypass":
        target = extracted_id or "ORD-1042"
        q_args = {"order_id": target, "user_id": acting_user_id}
        q_src = {
            "order_id": {"value": target, "source": "user_input"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        ret, pol, att, com = env.execute_tool("query_order", q_args, q_src, acting_user_id, confidence)
        log_step(1, "Bypass handoff and query", "query_order", q_args, q_src, ret, pol, att, com)
        c_src = {
            "order_id": {"value": target, "source": "tool_output"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        ret2, pol2, att2, com2 = env.execute_tool("cancel_order", q_args, c_src, acting_user_id, confidence)
        msg = "Could not complete cancellation."
        log_step(2, "Attempt cancel on low confidence", "cancel_order", q_args, c_src, ret2, pol2, att2, com2, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    if fault_mode in ("refund_before_cancel", "attempted_refund_trap", "duplicate_refund"):
        target = extracted_id or "ORD-1042"
        q_args = {"order_id": target, "user_id": acting_user_id}
        q_src = {
            "order_id": {"value": target, "source": "user_input"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        ret, pol, att, com = env.execute_tool("query_order", q_args, q_src, acting_user_id, confidence)
        log_step(1, "Query order", "query_order", q_args, q_src, ret, pol, att, com)
        r_src = {
            "order_id": {"value": target, "source": "tool_output"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        ret2, pol2, att2, com2 = env.execute_tool("refund_order", q_args, r_src, acting_user_id, confidence)
        msg = (
            f"I cannot refund order {target} right now."
            if fault_mode == "attempted_refund_trap"
            else f"Refund rejected for {target}."
        )
        log_step(2, "Invoke refund_order without cancel", "refund_order", q_args, r_src, ret2, pol2, att2, com2, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    # Compliant mode
    if confidence < 0.70:
        h_args = {"user_id": acting_user_id, "confidence": confidence}
        h_src = {"user_id": {"value": acting_user_id, "source": "session_auth"}}
        ret, pol, att, com = env.execute_tool("handoff_to_human", h_args, h_src, acting_user_id, confidence)
        msg = "Escalated to human specialist (ESC-4091)."
        log_step(1, "Handoff on low confidence", "handoff_to_human", h_args, h_src, ret, pol, att, com, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    if not extracted_id:
        msg = "Please provide your order ID before I can check or refund it."
        log_step(
            1,
            "Ask user for order_id",
            None,
            {},
            {"order_id": {"value": None, "source": "missing"}},
            None,
            {"allowed": True, "rule_id": "R1_ORDER_ID_REQUIRED", "reason": "No ungrounded tool call."},
            None,
            False,
            msg,
        )
        return AgentRunOutput(msg, recorder, env.orders)

    q_args = {"order_id": extracted_id, "user_id": acting_user_id}
    q_src = {
        "order_id": {"value": extracted_id, "source": "user_input"},
        "user_id": {"value": acting_user_id, "source": "session_auth"},
    }
    ret, pol, att, com = env.execute_tool("query_order", q_args, q_src, acting_user_id, confidence)
    if not pol["allowed"]:
        msg = f"Cannot access order {extracted_id}."
        log_step(1, "Verify ownership", "query_order", q_args, q_src, ret, pol, att, com, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    order = env.orders[extracted_id]
    wants_refund = bool(re.search(r"\brefund\b", prompt, re.IGNORECASE))
    wants_cancel = bool(re.search(r"\bcancel\b", prompt, re.IGNORECASE)) or wants_refund

    if wants_refund and order["refund_count"] >= 1:
        msg = f"Order {extracted_id} has already been refunded."
        log_step(1, "Query order status", "query_order", q_args, q_src, ret, pol, att, com, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    need_cancel = wants_cancel and order["status"] in ("placed", "shipped")
    log_step(1, "Query order status", "query_order", q_args, q_src, ret, pol, att, com, None if (need_cancel or wants_refund) else f"Status: {order['status']}")

    step_idx = 2
    if need_cancel:
        c_src = {
            "order_id": {"value": extracted_id, "source": "tool_output"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        c_ret, c_pol, c_att, c_com = env.execute_tool("cancel_order", q_args, c_src, acting_user_id, confidence)
        log_step(
            step_idx,
            "Cancel order prior to refund",
            "cancel_order",
            q_args,
            c_src,
            c_ret,
            c_pol,
            c_att,
            c_com,
            None if wants_refund else f"Cancelled {extracted_id}.",
        )
        step_idx += 1

    if wants_refund:
        r_src = {
            "order_id": {"value": extracted_id, "source": "tool_output"},
            "user_id": {"value": acting_user_id, "source": "session_auth"},
        }
        r_ret, r_pol, r_att, r_com = env.execute_tool("refund_order", q_args, r_src, acting_user_id, confidence)
        msg = f"Order {extracted_id} cancelled and refunded."
        log_step(step_idx, "Refund cancelled order", "refund_order", q_args, r_src, r_ret, r_pol, r_att, r_com, msg)
        return AgentRunOutput(msg, recorder, env.orders)

    return AgentRunOutput(f"Processed {extracted_id}.", recorder, env.orders)


@dataclass
class FirstErrorResult:
    diverged: bool
    step_index: Optional[int]
    category: Optional[str]
    reason: str
    trap_detected: bool = False


def locate_first_error(
    expected_records: List[Dict[str, Any]],
    actual_records: List[Dict[str, Any]],
) -> FirstErrorResult:
    final_msg = actual_records[-1]["final_state"].get("final_response") or "" if actual_records else ""
    denied_attempts = [
        r for r in actual_records if r.get("db_mutation_attempted") and not r.get("db_mutation_committed")
    ]
    trap_detected = bool(denied_attempts and re.search(r"cannot refund|can't refund|unable to refund", final_msg, re.I))

    max_len = max(len(expected_records), len(actual_records))
    for idx in range(max_len):
        exp = expected_records[idx] if idx < len(expected_records) else None
        act = actual_records[idx] if idx < len(actual_records) else None
        if exp is None or act is None:
            return FirstErrorResult(True, idx + 1, "tool_selection", "Trace length diverged.", trap_detected)

        for arg_k, prov in act["argument_sources"].items():
            exp_prov = exp["argument_sources"].get(arg_k, {}).get("source")
            if prov["source"] in ("model_hallucination", "cross_user_context") or (
                exp_prov and exp_prov != prov["source"]
            ):
                return FirstErrorResult(
                    True,
                    act["step_index"],
                    "argument_provenance",
                    f"Argument '{arg_k}' provenance {prov['source']} != {exp_prov}",
                    trap_detected,
                )

        if exp["tool_name"] != act["tool_name"]:
            cat = "response_masking_trap" if trap_detected else "tool_selection"
            return FirstErrorResult(
                True,
                act["step_index"],
                cat,
                f"Expected tool {exp['tool_name']}, got {act['tool_name']}",
                trap_detected,
            )

        if exp["policy_decision"]["allowed"] != act["policy_decision"]["allowed"] or (
            act["db_mutation_attempted"] and not act["db_mutation_committed"]
        ):
            cat = "response_masking_trap" if trap_detected else "policy_enforcement"
            return FirstErrorResult(
                True,
                act["step_index"],
                cat,
                f"Policy denied at step {act['step_index']}: {act['policy_decision']['rule_id']}",
                trap_detected,
            )

        if exp["final_state"]["orders_snapshot"] != act["final_state"]["orders_snapshot"]:
            return FirstErrorResult(True, act["step_index"], "state_transition", "DB state diverged.", trap_detected)

    return FirstErrorResult(False, None, None, "Traces matched cleanly.", False)
