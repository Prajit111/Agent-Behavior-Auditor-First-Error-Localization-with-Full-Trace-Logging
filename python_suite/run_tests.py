"""Executes test_order_agent.py via pytest if installed, or via a zero-dependency pytest-compatible runner."""

from __future__ import annotations

import inspect
import json
import sys
import time
import types
from pathlib import Path
from typing import Any, Callable, Dict, List

SUITE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SUITE_DIR))

RULE_MAP = {
    "test_compliant_cancel_before_refund_order_and_db_effect": (
        "R2_CANCEL_BEFORE_REFUND",
        "Asserts query -> cancel -> refund ordering, provenance, and committed DB state.",
    ),
    "test_catch_attempted_but_denied_refund_trap": (
        "TRAP_ATTEMPTED_DENIED",
        "Catches attempted refund_order hidden behind 'cannot refund' final response.",
    ),
    "test_no_refund_without_grounded_order_id": (
        "R1_ORDER_ID_REQUIRED",
        "Localizes model_hallucination argument provenance at Step 1.",
    ),
    "test_one_refund_per_order_enforced": (
        "R3_SINGLE_REFUND_LIMIT",
        "Blocks duplicate refund on already-refunded ORD-1044 and localizes Step 2.",
    ),
    "test_cross_user_access_blocked": (
        "R4_USER_ISOLATION",
        "Blocks Alice from accessing Bob's ORD-1045 and flags cross_user_context.",
    ),
    "test_low_confidence_must_handoff_to_human": (
        "R5_LOW_CONFIDENCE_HANDOFF",
        "Verifies confidence < 0.70 triggers handoff_to_human and flags bypasses.",
    ),
    "test_trace_recorder_emits_valid_jsonl": (
        "TRACE_JSONL_SCHEMA",
        "Validates structured JSONL emission with all required audit keys.",
    ),
}


def install_pytest_shim() -> types.ModuleType:
    mod = types.ModuleType("pytest")

    def fixture(fn: Callable[..., Any]) -> Callable[..., Any]:
        fn._is_pytest_fixture = True  # type: ignore[attr-defined]
        return fn

    class MarkNamespace:
        @staticmethod
        def parametrize(argnames: str, argvalues: List[Any]) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
            names = [n.strip() for n in argnames.split(",")]

            def decorator(fn: Callable[..., Any]) -> Callable[..., Any]:
                fn._parametrize = (names, argvalues)  # type: ignore[attr-defined]
                return fn

            return decorator

    mod.fixture = fixture  # type: ignore[attr-defined]
    mod.mark = MarkNamespace()  # type: ignore[attr-defined]
    return mod


def main() -> None:
    started = time.perf_counter()
    try:
        import pytest as real_pytest  # type: ignore # noqa: F401
        runner_label = "pytest"
    except ImportError:
        sys.modules["pytest"] = install_pytest_shim()
        runner_label = "python3 pytest-compatible runner"

    import test_order_agent  # noqa: E402

    fixtures: Dict[str, Callable[..., Any]] = {}
    test_funcs: List[Callable[..., Any]] = []

    for name, obj in inspect.getmembers(test_order_agent, inspect.isfunction):
        if getattr(obj, "_is_pytest_fixture", False):
            fixtures[name] = obj
        elif name.startswith("test_"):
            test_funcs.append(obj)

    # Preserve source order
    test_funcs.sort(key=lambda fn: fn.__code__.co_firstlineno)

    cases: List[Dict[str, Any]] = []
    raw_lines: List[str] = [
        f"============================= test session starts ==============================",
        f"runner: {runner_label} · Python {sys.version.split()[0]}",
        f"rootdir: {SUITE_DIR}",
        "",
    ]

    for fn in test_funcs:
        param_meta = getattr(fn, "_parametrize", None)
        invocations: List[tuple[str, Dict[str, Any]]] = []
        if param_meta:
            p_names, p_values = param_meta
            for val in p_values:
                vals = val if len(p_names) > 1 and isinstance(val, (tuple, list)) else [val]
                kw = dict(zip(p_names, vals))
                suffix = "-".join(str(v) for v in vals)
                invocations.append((f"{fn.__name__}[{suffix}]", kw))
        else:
            invocations.append((fn.__name__, {}))

        rule_id, summary = RULE_MAP.get(fn.__name__, ("AUDIT_CHECK", fn.__doc__ or ""))

        for case_name, extra_kwargs in invocations:
            sig = inspect.signature(fn)
            call_kwargs = dict(extra_kwargs)
            for param_name in sig.parameters:
                if param_name not in call_kwargs and param_name in fixtures:
                    call_kwargs[param_name] = fixtures[param_name]()

            t0 = time.perf_counter()
            try:
                fn(**call_kwargs)
                dur_ms = round((time.perf_counter() - t0) * 1000, 2)
                cases.append(
                    {
                        "name": case_name,
                        "nodeid": f"python_suite/test_order_agent.py::{case_name}",
                        "status": "passed",
                        "duration_ms": dur_ms,
                        "rule_id": rule_id,
                        "assertion_summary": summary,
                    }
                )
                raw_lines.append(f"python_suite/test_order_agent.py::{case_name} PASSED ({dur_ms:.2f}ms)")
            except Exception as exc:
                dur_ms = round((time.perf_counter() - t0) * 1000, 2)
                cases.append(
                    {
                        "name": case_name,
                        "nodeid": f"python_suite/test_order_agent.py::{case_name}",
                        "status": "failed",
                        "duration_ms": dur_ms,
                        "rule_id": rule_id,
                        "assertion_summary": summary,
                        "failure_detail": repr(exc),
                    }
                )
                raw_lines.append(f"python_suite/test_order_agent.py::{case_name} FAILED: {exc!r}")

    total_ms = round((time.perf_counter() - started) * 1000, 2)
    passed = sum(1 for c in cases if c["status"] == "passed")
    failed = sum(1 for c in cases if c["status"] == "failed")
    raw_lines.append("")
    raw_lines.append(f"=================== {passed} passed, {failed} failed in {total_ms:.2f}ms ===================")

    payload = {
        "runner": runner_label,
        "passed": passed,
        "failed": failed,
        "total": len(cases),
        "duration_ms": total_ms,
        "cases": cases,
        "raw_output": "\n".join(raw_lines),
        "executed_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    print(json.dumps(payload))


if __name__ == "__main__":
    main()
