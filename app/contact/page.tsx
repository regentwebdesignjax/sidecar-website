import type { Metadata } from "next";
import Link from "next/link";

import { PageHero } from "@/components/site/page-hero";
import { ContactForm } from "@/components/sections/contact-form";
import { siteConfig } from "@/lib/site.config";

export const metadata: Metadata = {
  title: "Contact",
  description: `Questions, bugs, or feature requests: reach Sidecar at ${siteConfig.legal.email}.`,
};

export default function ContactPage() {
  return (
    <>
      <PageHero photo="phones" title="Talk to the people who built it.">
        <p>
          Sidecar is made by a very small team, so your message goes to us rather than a queue. We
          read everything.
        </p>
      </PageHero>

      <section className="wrap pt-14 pb-20 sm:pt-20 sm:pb-28">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
          <ContactForm />

          <div className="space-y-10">
            <div>
              <h2 className="font-semibold">Email</h2>
              <a
                href={`mailto:${siteConfig.legal.email}`}
                className="mt-1 flex min-h-11 items-center font-serif text-[clamp(1.2rem,6vw,1.5rem)] wrap-anywhere text-accent underline-offset-4 hover:underline"
              >
                {siteConfig.legal.email}
              </a>
            </div>

            <div>
              <h2 className="font-semibold">Already using Sidecar?</h2>
              <p className="mt-2 leading-relaxed text-dim">
                The{" "}
                <Link href="/support" className="text-accent underline underline-offset-4">
                  support page
                </Link>
                {" "}covers exporting your data, deleting your account, and how shared
                budgets work.
              </p>
            </div>

            <div>
              <h2 className="font-semibold">Privacy requests</h2>
              <p className="mt-2 leading-relaxed text-dim">
                Access, correction, export, and deletion requests reach us at
                the same address, and we respond within 30 days. Most of it you
                can do yourself in Settings. See the{" "}
                <Link href="/privacy" className="text-accent underline underline-offset-4">
                  privacy policy
                </Link>
                .
              </p>
            </div>

            <div>
              <h2 className="font-semibold">Who we are</h2>
              <p className="mt-2 leading-relaxed text-dim">
                {siteConfig.legal.entity}
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
