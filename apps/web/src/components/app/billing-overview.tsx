"use client";

/**
 * Read-only organisation billing overview (P9-2 foundation UI).
 *
 * The API is admin-only and org-scoped. This panel never creates a plan,
 * changes a subscription, records usage or collects payment — it only renders
 * what `/api/billing/overview` returns, including explicit "not configured"
 * states for a null price or limits. No price, limit or plan is seeded here.
 */

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { BillingOverview } from "@/lib/billing/types";
import { Skeleton } from "@/components/ui/skeleton";

export function BillingOverviewPanel() {
  const [data, setData] = useState<BillingOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<BillingOverview>("/api/billing/overview")
      .then((overview) => {
        if (!cancelled) setData(overview);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) {
    return (
      <section aria-labelledby="billing-overview-heading" className="vy-hairline-card space-y-2 p-5">
        <h2 id="billing-overview-heading" className="vy-serif text-lg">
          Billing overview
        </h2>
        <p className="text-sm text-muted-foreground">Billing overview is unavailable right now.</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section
        aria-labelledby="billing-overview-heading"
        aria-busy="true"
        className="vy-hairline-card space-y-4 p-5"
      >
        <div>
          <h2 id="billing-overview-heading" className="vy-serif text-lg">
            Billing overview
          </h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Read-only organisation billing state. No payment is taken in this interface.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-2.5 w-28" />
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-3 w-32" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  const { subscription, plan } = data;
  const limitEntries = plan?.limits ? Object.entries(plan.limits) : [];

  return (
    <section aria-labelledby="billing-overview-heading" className="vy-hairline-card space-y-4 p-5">
      <div>
        <h2 id="billing-overview-heading" className="vy-serif text-lg">
          Billing overview
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Read-only organisation billing state. No payment is taken in this interface. Payment collection:{" "}
          <strong>{data.paymentCollection.enabled ? "enabled" : "disabled"}</strong> (provider:{" "}
          {data.paymentCollection.provider || "none"}).
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="vy-eyebrow">Subscription</h3>
          {subscription ? (
            <dl className="mt-3 space-y-2 text-sm">
              <MetaRow label="Status" value={subscription.status} />
              <MetaRow label="Plan code" value={subscription.planCode} />
              <MetaRow label="Provider" value={subscription.provider || "none"} />
              <MetaRow label="Current period ends" value={subscription.currentPeriodEnd ? when(subscription.currentPeriodEnd) : "not recorded"} />
              <MetaRow label="Cancel at period end" value={subscription.cancelAtPeriodEnd ? "yes" : "no"} />
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No subscription is configured for this organisation.</p>
          )}
        </div>

        <div>
          <h3 className="vy-eyebrow">Plan</h3>
          {plan ? (
            <dl className="mt-3 space-y-2 text-sm">
              <MetaRow label="Name" value={plan.name || "not recorded"} />
              <MetaRow label="Code" value={plan.code} />
              <MetaRow
                label="Price"
                value={plan.priceMinor === null ? "not configured" : formatMinor(plan.priceMinor, plan.currency)}
              />
              <MetaRow label="Billing interval" value={plan.billingInterval || "not recorded"} />
              <MetaRow label="Active" value={plan.active ? "yes" : "no"} />
              {plan.limits === null ? (
                <MetaRow label="Limits" value="not configured" />
              ) : limitEntries.length === 0 ? (
                <MetaRow label="Limits" value="none recorded" />
              ) : (
                <div>
                  <dt>Limits</dt>
                  <dd>
                    <ul className="mt-1 space-y-1 text-muted-foreground">
                      {limitEntries.map(([feature, limit]) => (
                        <li key={feature}>
                          {feature}: {limit}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No plan is attached to the current subscription.</p>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="vy-eyebrow">Usage totals</h3>
          {data.usage.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No usage recorded.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {data.usage.map((u) => (
                <li key={u.metric} className="flex items-center justify-between gap-3">
                  <span>{u.metric}</span>
                  <span className="vy-numeral text-muted-foreground">{u.total}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="vy-eyebrow">Recent invoices</h3>
          {data.invoices.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No invoices recorded.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {data.invoices.map((invoice) => (
                <li key={invoice.id} className="border-b pb-2 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono">{invoice.number}</span>
                    <span className="vy-numeral text-muted-foreground">
                      {formatMinor(invoice.amountMinor, invoice.currency)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {invoice.status} · issued {invoice.issuedAt ? when(invoice.issuedAt) : "not recorded"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div>
        <h3 className="vy-eyebrow">Support cases</h3>
        {data.supportCases.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No support cases recorded.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {data.supportCases.map((supportCase) => (
              <li key={supportCase.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0 last:pb-0">
                <span>{supportCase.subject}</span>
                <span className="text-xs text-muted-foreground">
                  {supportCase.category} · {supportCase.priority} · {supportCase.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function formatMinor(amountMinor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amountMinor / 100);
  } catch {
    return `${currency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
