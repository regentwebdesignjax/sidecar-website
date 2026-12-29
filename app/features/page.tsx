/* eslint-disable @next/next/no-img-element -- static export: no image optimizer, assets are pre-sized */
import type { Metadata } from "next";
import type { CSSProperties } from "react";

import { PageHero } from "@/components/site/page-hero";
import { Pocket } from "@/components/site/pocket";
import { features, screenshots } from "@/lib/features";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Envelope budgeting, automatic paycheck splitting, scheduled bills, split purchases, shared budgets and CSV export. No bank connection, no ads, no tracking.",
};

const feature = (id: string) => features.find((f) => f.id === id)!;

/** A feature beside the part of its screen that shows it. `from` is how far down the crop starts. */
function ScreenCard({ id, from }: { id: string; from: number }) {
  const { title, blurb } = feature(id);
  const shot = screenshots.find((s) => s.id === id)!;
  return (
    <article className="card">
      <div className="card-copy">
        <h3 className="display h-card">{title}</h3>
        <p>{blurb}</p>
      </div>
      <div className="crop">
        <div style={{ "--from": from } as CSSProperties}>
          <img src={shot.src} alt={shot.alt} width={660} height={1434} loading="lazy" />
        </div>
      </div>
    </article>
  );
}

export default function FeaturesPage() {
  const envelopes = feature("envelopes");
  return (
    <>
      <PageHero photo="phones"
        title={
          <>
            Everything it does. <br />
            Makes budgeting easier.
          </>
        }
      >
        <p>
          We made Sidecar deliberately simple to use. There are no third-party integrations or
          hidden features, and we like it that way.
        </p>
      </PageHero>

      <section className="wrap pt-14 pb-10 sm:pt-20 sm:pb-16">
        <h2 className="display h-section">Before you spend</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <article data-ground="dark" className="card green md:col-span-2">
            <div className="card-copy">
              <h3 className="display h-card">{envelopes.title}</h3>
              <p>{envelopes.blurb}</p>
            </div>
            <div className="card-pockets">
              <Pocket id="f-groceries" icon="grocery" name="Groceries" left={218} of={600} />
              <Pocket id="f-gas" icon="gas" name="Gas & Transit" left={84} of={180} />
              <Pocket id="f-kids" icon="kids" name="Kids" left={76} of={120} />
              <Pocket id="f-rent" icon="rent" name="Rent" left={1450} of={1450} />
            </div>
          </article>
          <ScreenCard id="split-income" from={0.505} />
          <ScreenCard id="schedule" from={0.505} />
        </div>
      </section>

      <section className="wrap py-10 sm:py-16">
        <h2 className="display h-section">When you spend</h2>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          <ScreenCard id="split-expense" from={0.278} />
          <ScreenCard id="activity" from={0.128} />
          <ScreenCard id="reports" from={0.128} />
        </div>
      </section>

      <section className="wrap pt-10 pb-20 sm:pt-16 sm:pb-28">
        <h2 className="display h-section">Yours, and only yours</h2>
        <ul className="points">
          {["shared", "export", "no-bank", "no-tracking"].map((id) => {
            const { title, blurb, icon: Icon } = feature(id);
            return (
              <li key={id}>
                <span className="points-icon">
                  <Icon className="size-5" strokeWidth={1.7} aria-hidden="true" />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{blurb}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
