import { PageHero } from "@/components/site/page-hero";
import { siteConfig } from "@/lib/site.config";

/**
 * Shared chrome for /terms and /privacy. The prose styles live here so the
 * legal copy itself stays plain JSX — these documents are quoted verbatim and
 * should be easy to diff against their source.
 */
export function LegalLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article>
      <PageHero small title={title}>
        <p>Last updated: {siteConfig.legal.lastUpdated}</p>
      </PageHero>
      <div className="wrap pt-12 pb-20 sm:pt-16 sm:pb-28">
        <div className="max-w-3xl">
        {intro && (
          <div className="space-y-5 text-lg leading-relaxed text-ink/85">
            {intro}
          </div>
        )}

        <hr className="my-12 border-line" />

        <div
          className="space-y-5 leading-relaxed text-ink/85 [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-14 [&_h2]:mb-5 [&_h2]:font-serif [&_h2]:text-3xl [&_h2]:leading-tight [&_h2]:text-ink [&_h2:first-child]:mt-0 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-3 [&_ul]:pl-6"
        >
          {children}
        </div>
        </div>
      </div>
    </article>
  );
}
