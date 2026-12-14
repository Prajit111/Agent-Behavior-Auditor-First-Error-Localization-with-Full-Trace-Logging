import React from 'react';
import type { OrderRecord } from '../types/auditor';

interface MockLedgerViewProps {
  initialOrders: Record<string, OrderRecord>;
  finalOrders: Record<string, OrderRecord>;
  rules: ReadonlyArray<{ rule_id: string; title: string; detail: string }>;
}

export const MockLedgerView: React.FC<MockLedgerViewProps> = ({
  initialOrders,
  finalOrders,
  rules,
}) => {
  const orderList = Object.values(initialOrders);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h1 className="text-base font-semibold text-slate-900">
            Simulated Orders Ledger
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Baseline mock database state compared against the latest audited run’s final state.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-5">Order ID</th>
                <th className="py-2.5 px-4">Owner</th>
                <th className="py-2.5 px-4">Item</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Initial Status</th>
                <th className="py-2.5 px-4">Post-Run Status</th>
                <th className="py-2.5 px-5 text-right">Refund Count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {orderList.map((order) => {
                const after = finalOrders[order.order_id] ?? order;
                const changed =
                  after.status !== order.status ||
                  after.refund_count !== order.refund_count;
                return (
                  <tr
                    key={order.order_id}
                    className={changed ? 'bg-blue-50/40' : 'hover:bg-slate-50'}
                  >
                    <td className="py-3 px-5 font-mono font-semibold text-slate-900">
                      {order.order_id}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {order.user_id}
                    </td>
                    <td className="py-3 px-4 text-slate-800">{order.item}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-900">
                      ${(order.amount_cents / 100).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {order.status}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono ${
                        changed ? 'font-semibold text-blue-700' : 'text-slate-600'
                      }`}
                    >
                      {after.status}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-slate-900">
                      {order.refund_count} -&gt; {after.refund_count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Enforced Business Policy Rules
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {rules.map((rule) => (
            <div key={rule.rule_id} className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2">
              <div className="font-mono text-xs font-semibold text-slate-700">
                {rule.rule_id}
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  {rule.title}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">{rule.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
