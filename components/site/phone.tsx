/* eslint-disable @next/next/no-img-element -- static export: no image optimizer, assets are pre-sized */
import { cn } from "@/lib/utils";

/** A real screenshot in a plain dark bezel. Everything scales from --w. */
export function Phone({
  src,
  alt,
  className,
  eager = false,
  children,
}: {
  src?: string;
  alt?: string;
  className?: string;
  eager?: boolean;
  /** Replaces the single screenshot, or sits over it. */
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("phone", className)}>
      <div className="phone-glass">
        {src && (
          <img
            src={src}
            alt={alt ?? ""}
            width={660}
            height={1434}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : undefined}
          />
        )}
        {children}
      </div>
    </div>
  );
}
