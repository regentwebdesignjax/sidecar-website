import Link from "next/link";

import { AppStoreBadge } from "@/components/site/app-store-badge";
import { Mark } from "@/components/site/art";
import { footerLinks, siteConfig } from "@/lib/site.config";

/** The envelope, closed: a paper flap, the seal, and the way out. */
export function Footer() {
  return (
    <footer data-ground="dark" className="close green">
      <svg className="close-flap" viewBox="0 0 1440 230" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 H1440 L776 216 Q720 234 664 216 Z" />
      </svg>
      <div className="close-seal">
        <Mark />
      </div>

      <div className="wrap close-copy">
        <h2 className="display h-close">&ldquo;Honey, I think we should try this one.&rdquo;</h2>
        <p className="on-green">
          Free today. Sidecar Plus is coming, and what you use now stays free.
        </p>
        <AppStoreBadge tone="onBand" />
      </div>

      <div className="wrap">
        <div className="close-foot">
          <nav aria-label="Footer">
            {Object.values(footerLinks)
              .flat()
              .map((link) => (
                <Link key={link.href} href={link.href}>
                  {link.label}
                </Link>
              ))}
            <a href={`mailto:${siteConfig.legal.email}`}>{siteConfig.legal.email}</a>
          </nav>
          <p>
            &copy; {new Date().getFullYear()} {siteConfig.legal.entity}. Not connected to any bank.
            Not financial advice.
          </p>
        </div>
      </div>
    </footer>
  );
}
