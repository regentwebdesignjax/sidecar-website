/* eslint-disable @next/next/no-img-element -- static export: no image optimizer, assets are pre-sized */
import Link from "next/link";

import { Hero } from "@/components/home/hero";
import { IntroVideo } from "@/components/home/intro-video";
import { Payday } from "@/components/home/payday";
import { Screens } from "@/components/home/screens";
import { Reveal } from "@/components/motion/reveal";
import { Phone } from "@/components/site/phone";

const STEPS = [
  {
    title: "Track when money comes in",
    body: "Tell Sidecar about your paycheck once. It posts on the day and divides itself.",
  },
  {
    title: "Give every dollar a job",
    body: "Rent, groceries, gas, school lunches. Each envelope holds a real number, and that number is what you have.",
  },
  {
    title: "Help you spend without guessing",
    body: "Standing in the store, you open the envelope and the answer is already there.",
  },
];

const REFUSALS = [
  { title: "No bank connection", body: "Nothing imported. No credentials, ever." },
  { title: "No ads", body: "Nothing in the app is selling you something else." },
  { title: "No analytics, no trackers", body: "No SDKs. No advertising identifier." },
  { title: "Yours to take with you", body: "Export to CSV. Delete everything from Settings." },
];

export default function HomePage() {
  return (
    <>
      <Hero />

      <IntroVideo />

      <section className="wrap problem">
        <Reveal>
          <h2 className="display h-statement">
            Sunday night. The account says one number. The spreadsheet nobody updated says another.
          </h2>
          <p className="mt-7 max-w-[33rem] text-lg leading-relaxed text-dim">
            And rent, groceries and the car payment are all due. You don&apos;t need a bigger,
            better app. You just need to know what every dollar does and where it goes.
          </p>
        </Reveal>
        <Reveal className="problem-photo">
          <img
            src="/photos/receipts-at-night.webp"
            alt="A notebook stuffed with receipts, a calculator and a mug on a dark kitchen table"
            width={2000}
            height={1111}
            loading="lazy"
          />
        </Reveal>
      </section>

      <section className="wrap steps" aria-labelledby="steps-title">
        <h2 id="steps-title" className="display h-section max-w-[48rem]">
          Three things your budget app should help you do.
        </h2>
        <Payday />
        <ol className="steps-list">
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <Screens />

      <section className="wrap section" aria-labelledby="two-title">
        <div className="two">
          <div className="two-copy">
            <h2 id="two-title" className="display h-section">
              One budget. <br />
              Two phones.
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-dim">
              Log the groceries on the way home. It&apos;s on their phone before you are.
            </p>
            <p className="mt-4 leading-relaxed text-dim">
              Owners invite and remove. Remove someone and their access ends that instant.
            </p>
          </div>
          <div className="two-phones">
            <figure>
              <figcaption>Yours</figcaption>
              <Phone
                src="/device/activity.webp"
                alt="The Activity screen on one phone, with a Whole Foods purchase logged just now"
              />
            </figure>
            <figure>
              <figcaption>Theirs</figcaption>
              <Phone src="/device/activity.webp" alt="The same Activity screen on a partner's phone, showing the new purchase">
                <span className="two-new" aria-hidden="true">
                  <span>Just now</span>
                </span>
              </Phone>
            </figure>
          </div>
        </div>
      </section>

      <section className="wrap privacy" aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="display h-section">
          We value your privacy.
        </h2>
        <div>
          <ul className="refusals">
            {REFUSALS.map((r) => (
              <li key={r.title}>
                <b>{r.title}</b>
                <span>{r.body}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 max-w-[38rem] leading-relaxed text-dim">
            Every figure in Sidecar is one you typed. A few seconds a day, and your financial life
            isn&apos;t in one more company&apos;s database.{" "}
            <Link href="/privacy" className="link">
              Read the whole policy.
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
