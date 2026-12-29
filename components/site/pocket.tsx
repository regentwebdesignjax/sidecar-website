import type { CSSProperties } from "react";

/** Icon paths shared with the web app (webapp/src/ui/icons.tsx). */
const ICONS = {
  rent: "M3.5 10.6 12 3.6l8.5 7V20a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM9.5 21v-6h5v6",
  utils: "M13.4 3 5.5 13.6h5.6L10.4 21l8-10.9h-5.6z",
  grocery: "M3.5 4.5h2L8 14.2a1.6 1.6 0 0 0 1.6 1.2h7.3a1.6 1.6 0 0 0 1.6-1.2L20 7.6H6.2M9.5 19.5h.01M17 19.5h.01",
  fund: "M12 3.4 14.6 9l6.1.6-4.6 4.1 1.3 6-5.4-3.1L6.6 19.7l1.3-6L3.3 9.6 9.4 9z",
  gas: "M5 20.5V5.5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v15M3.5 20.5h11M7.5 8h5M13 9.5h3a2 2 0 0 1 2 2v5.5a1.6 1.6 0 0 0 3.2 0V9l-2.7-2.7",
  kids: "M12 20.6C8.2 17.8 4.5 15 4.5 11.2A3.9 3.9 0 0 1 12 9.4a3.9 3.9 0 0 1 7.5 1.8c0 3.8-3.7 6.6-7.5 9.4z",
} as const;

export type EnvelopeIcon = keyof typeof ICONS;

export function EnvelopeGlyph({ name, size = 16 }: { name: EnvelopeIcon; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export const money = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Where the slip's top edge sits: full near the card's top, empty behind the notch. */
const SLIP_FULL = 14;
const SLIP_EMPTY = 92;
const SLIP_HIDDEN = 130;

/** The web app's envelope: a slip of green paper that stands as high as the money left. */
export function Pocket({
  id,
  icon,
  name,
  left,
  of,
  slip,
}: {
  id: string;
  icon: EnvelopeIcon;
  name: string;
  left: number;
  of: number;
  /** Written on the slip. Defaults to the share left. */
  slip?: string;
}) {
  const share = left / of;
  const top = left === 0 ? SLIP_HIDDEN : SLIP_FULL + (1 - share) * (SLIP_EMPTY - SLIP_FULL);
  const paper = `pocket-${id}`;
  return (
    <div className="pocket">
      <span className="pocket-slip" style={{ "--top": `${top}px` } as CSSProperties}>
        {slip ?? `${Math.round(share * 100)}% left`}
      </span>
      <svg className="pocket-flap" viewBox="0 0 160 130" preserveAspectRatio="none" aria-hidden="true">
        <linearGradient id={paper} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8f2df" />
          <stop offset="0.5" stopColor="#fffcf2" />
        </linearGradient>
        <path d="M0 4 L68 29 Q80 33 92 29 L160 4 V130 H0Z" fill={`url(#${paper})`} />
      </svg>
      <span className="pocket-text">
        <span className="pocket-name">
          <EnvelopeGlyph name={icon} />
          {name}
        </span>
        <span className="pocket-amount">{money(left)}</span>
        <span className="pocket-of">of ${of.toLocaleString("en-US")}</span>
      </span>
    </div>
  );
}
