import { EnvelopeMouth, GreenPhoto } from "@/components/site/art";
import { cn } from "@/lib/utils";

/** The green top of every inner page, folding into the paper below it. */
export function PageHero({
  title,
  children,
  photo,
  small = false,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  /** The couple behind the green. Left out where the page is only text. */
  photo?: "smiling" | "phones";
  /** Quieter type, for the legal pages. */
  small?: boolean;
}) {
  return (
    <section data-ground="dark" className="page-hero green">
      {photo && <GreenPhoto of={photo} eager />}
      <div className="wrap page-hero-copy">
        <h1 className={cn("display", small ? "h-section" : "h-page")}>{title}</h1>
        {children && <div className="page-hero-lede">{children}</div>}
      </div>
      <EnvelopeMouth className="mouth-shallow" />
    </section>
  );
}
