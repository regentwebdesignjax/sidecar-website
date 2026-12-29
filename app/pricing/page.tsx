import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";

import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import { PageHero } from "@/components/site/page-hero";
import { PricingCards } from "@/components/sections/pricing-cards";
import { comparison, faqs } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Sidecar is free. Every feature works today with no trial and no card. Sidecar Plus is planned at $3.99 a month, and what you already use stays free.",
};

export default function PricingPage() {
  return (
    <>
      <PageHero photo="smiling" title="Free. Actually free.">
        <p>
          No trial period, no card, no feature held hostage. Sidecar makes money from nothing
          today, and when it does, you&apos;ll know exactly how.
        </p>
      </PageHero>

      <section className="wrap py-14 sm:py-20">
        <PricingCards />
      </section>

      {/* Comparison */}
      <section data-ground="dark" className="panel green">
        <div className="wrap">
          <h2 className="display h-section">
            What you give up. <br />
            What you get back.
          </h2>
          <p className="mt-6 max-w-xl text-band-dim">
            Sidecar asks you to type in your spending. Here is what that buys
            you, and where it costs you.
          </p>

          <table role="table" className="compare">
              <caption className="sr-only">
                Sidecar compared with bank-linked budgeting apps
              </caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">
                    <span className="sr-only">Feature</span>
                  </th>
                  {comparison.columns.map((col) => (
                    <th
                      key={col}
                      role="columnheader"
                      scope="col"
                      className="font-semibold text-band-ink"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {comparison.rows.map((row) => (
                  <tr key={row.label} role="row">
                    <th role="rowheader" scope="row">
                      {row.label}
                    </th>
                    <td role="cell" data-col={comparison.columns[0]}>
                      <span className="flex items-start gap-2.5">
                        {row.sidecarGood ? (
                          <Check
                            className="mt-0.5 size-4 shrink-0 text-sun"
                            aria-hidden="true"
                          />
                        ) : (
                          <Minus
                            className="mt-0.5 size-4 shrink-0 text-band-dim"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-band-ink">{row.sidecar}</span>
                      </span>
                    </td>
                    <td role="cell" data-col={comparison.columns[1]} className="text-band-dim">
                      {row.others}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
        </div>
      </section>

      {/* FAQ */}
      <section className="wrap py-20 sm:py-32">
        <div className="mx-auto max-w-3xl">
          <SplitHeadline className="display h-section">
            Reasonable questions.
          </SplitHeadline>

          <Reveal stagger className="mt-14 divide-y divide-line border-y border-line">
            {faqs.map((faq) => (
              <details key={faq.q} className="group py-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-serif text-[1.4rem] leading-snug">
                  {faq.q}
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-2xl text-faint transition-transform duration-300 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-4 max-w-2xl leading-relaxed text-dim">
                  {faq.a}
                </p>
              </details>
            ))}
          </Reveal>
        </div>
      </section>
    </>
  );
}
