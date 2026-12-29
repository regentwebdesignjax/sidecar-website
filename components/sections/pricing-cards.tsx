"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { AppStoreBadge } from "@/components/site/app-store-badge";
import { plans, grandfatherNote } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export function PricingCards() {
  const [annual, setAnnual] = useState(false);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex justify-center">
        <div
          role="group"
          aria-label="Billing period"
          className="inline-flex rounded-full bg-[#e9e3ca] p-1 shadow-[inset_0_1px_2px_rgb(10_37_35/0.12)]"
        >
          {(["monthly", "annual"] as const).map((period) => {
            const isAnnual = period === "annual";
            const active = annual === isAnnual;
            return (
              <button
                key={period}
                type="button"
                aria-pressed={active}
                onClick={() => setAnnual(isAnnual)}
                className={cn(
                  "min-h-11 cursor-pointer rounded-full px-6 text-sm font-semibold capitalize transition-colors",
                  active ? "bg-card text-teal shadow-[0_1px_3px_rgb(10_37_35/0.2)]" : "text-dim hover:text-ink",
                )}
              >
                {period}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        {plans.map((plan) => {
          const price = plan.price
            ? annual
              ? plan.price.annual
              : plan.price.monthly
            : null;
          const isFree = plan.id === "free";

          return (
            <div
              key={plan.id}
              className={cn(
                "flex flex-col rounded-xl p-7 sm:p-10",
                isFree
                  ? "bg-card shadow-(--shadow-paper)"
                  : "border border-[#cfc9ab]",
              )}
            >
              <div className="flex items-start justify-between gap-4">
                <h2 className="font-serif text-3xl">{plan.name}</h2>
                {plan.badge && (
                  <span className="rounded-full bg-sun px-3 py-1.5 text-sm font-semibold text-teal">
                    {plan.badge}
                  </span>
                )}
              </div>

              <p className="mt-3 text-dim">{plan.tagline}</p>

              <p className="mt-8 flex items-baseline gap-2">
                <span className="figure text-6xl">{price}</span>
                {!isFree && (
                  <span className="text-dim">
                    {annual ? "per year" : "per month"}
                  </span>
                )}
              </p>
              {!isFree && annual && plan.annualNote && (
                <p className="mt-2 text-sm text-pos">{plan.annualNote}</p>
              )}
              {isFree && (
                <p className="mt-2 text-sm text-dim">
                  Forever. No trial, no card.
                </p>
              )}

              <ul className="mt-9 space-y-3.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-3">
                    <Check
                      className={cn(
                        "mt-0.5 size-5 shrink-0",
                        isFree ? "text-pos" : "text-faint",
                      )}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span
                      className={cn("text-sm", isFree ? "text-ink" : "text-dim")}
                    >
                      {feature}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-10 pt-2">
                {isFree ? (
                  <AppStoreBadge />
                ) : (
                  <p className="rounded-lg border border-line bg-card/50 p-4 text-sm leading-relaxed text-dim">
                    {grandfatherNote}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
