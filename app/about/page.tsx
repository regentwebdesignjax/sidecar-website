import type { Metadata } from "next";

import { Reveal } from "@/components/motion/reveal";
import { SplitHeadline } from "@/components/motion/split-headline";
import { PageHero } from "@/components/site/page-hero";
import { siteConfig } from "@/lib/site.config";

export const metadata: Metadata = {
  title: "About",
  description:
    "Sidecar was built by a husband and wife who were tired of budgeting apps bloated with features they didn't need & unwanted third-party ads.",
};

const PRINCIPLES = [
  {
    title: "Simple for a reason",
    body: "Home, Envelopes, Activity, Reports and an add button, that's it. Each one relevant to the fundamentals of running a simple budget, and keeping it simple.",
  },
  {
    title: "Respect for your privacy",
    body: "Manual entry isn't a limitation we haven't gotten around to fixing. It's the whole point. No bank credentials required and no third-party integration holding your financial history.",
  },
  {
    title: "Two people, one shared budget",
    body: "Money in a household is a shared responsibility. Sidecar assumes there are two of you from the start rather than treating sharing as an upgrade.",
  },
  {
    title: "Nothing to sell",
    body: "No ads, no analytics, no trackers. It's just a simple budgeting app. We like it that way, and we thought you would too.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHero photo="smiling"
        title={
          <>
            We built it for <br />
            our own kitchen table.
          </>
        }
      >
        <p>
          Sidecar started as two people trying to run a household budget without fighting the
          software first.
        </p>
      </PageHero>

      <section className="wrap pt-10 sm:pt-16">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/couple-working-on-budget-2.webp"
          alt="Two people working through a household budget together"
          width={1600}
          height={900}
          className="aspect-4/3 w-full rounded-[1.6rem] object-cover shadow-[0_40px_60px_-36px_rgb(10_37_35/0.6)] sm:aspect-21/9"
        />
      </section>

      {/* EDIT ME — founder story. Written from Brandon's notes; every fact here
          traces to them. Reword freely, but don't add specifics we can't stand
          behind (dates, locations, named competitors). */}
      <section className="wrap py-16 sm:py-28">
        <div className="mx-auto max-w-3xl">
          <h2 className="display h-section">Why Sidecar exists</h2>
          <div className="mt-8 space-y-6 text-lg leading-relaxed text-dim">
            <p>
              My wife and I tried a lot of budgeting apps. Most of them were
              bloated with features and unwanted third-party ads that simply got in the way.
              The ones that weren't had the opposite problem: we had to
              bend our budget around how the app wanted to work, instead of the
              app fitting how we actually ran our money.
            </p>
            <p>
              What we wanted was smaller than any of it, and simpler. Somewhere to put each
              dollar before we spent it. A number we could both look at. The
              ability to log a shopping trip from the checkout line and have it show up
              on the other person's phone before we could say, "Honey, I'm home!"
            </p>
            <p>
              That's the mission of Sidecar. It isn't trying to be your bank,
              your accountant, or your financial advisor. It keeps the
              arithmetic straight for two people sharing one budget, and then it
              gets out of the way. We hope it serves you and your family well.
            </p>
          </div>

          <Reveal className="mt-14 border-y border-line py-9">
            <p className="font-serif text-3xl leading-snug text-balance">
              Sidecar is a response to a need couples everywhere have: a
              simple, unbloated budget you can both keep, from your phones, in
              real time.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="wrap pb-20 sm:pb-28">
        <SplitHeadline className="display h-section">What we built, and what we didn&apos;t.</SplitHeadline>
        <ul className="points">
          {PRINCIPLES.map((principle) => (
            <li key={principle.title}>
              <div>
                <h3>{principle.title}</h3>
                <p>{principle.body}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-10 border-t border-line pt-8 text-lg leading-relaxed text-dim">
          Made with <span aria-hidden="true">❤</span>
          <span className="sr-only">love</span> by {siteConfig.legal.entityShort}. Questions, bug
          reports, or feature requests go straight to us at{" "}
          <a href={`mailto:${siteConfig.legal.email}`} className="link">
            {siteConfig.legal.email}
          </a>
          .
        </p>
      </section>
    </>
  );
}
