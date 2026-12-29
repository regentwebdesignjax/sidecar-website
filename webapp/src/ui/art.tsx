import type { ReactNode } from "react";
import type { Level } from "../domain/overview";
import { Icon } from "./icons";

/** Where the slip's top edge sits: full just under the card's top, empty behind the notch. */
const SLIP_FULL = 14;
const SLIP_EMPTY = 92;
const SLIP_OVER = 34;
/** Below this the slip is too far down to write on. */
const ROOM_TO_WRITE = 0.2;

/** An envelope with a slip of paper in it that sinks as the money is spent. */
export function PocketFace(props: {
  id: string;
  icon: string;
  name: string;
  level: Level;
  /** Share still unspent, 0 to 1. */
  fraction: number;
  /** Written on the slip when overspent. */
  over: string;
  amount: string;
  note: ReactNode;
}) {
  const { level, fraction } = props;
  const over = level === "over";
  const top = over ? SLIP_OVER : SLIP_FULL + (1 - fraction) * (SLIP_EMPTY - SLIP_FULL);
  // Each its own, because an id may only be used once on a page.
  const paper = `paper-${props.id}`;

  return (
    <>
      <span className="slip num" style={{ top }}>
        {over ? props.over : fraction > ROOM_TO_WRITE && `${Math.round(fraction * 100)}% left`}
      </span>
      <svg className="flap" viewBox="0 0 160 130" preserveAspectRatio="none" aria-hidden="true">
        <linearGradient id={paper} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" />
          <stop offset="0.5" />
        </linearGradient>
        <path d="M0 4 L68 29 Q80 33 92 29 L160 4 V130 H0Z" fill={`url(#${paper})`} />
      </svg>
      <span className="pocket-text">
        <span className="pocket-name">
          <Icon name={props.icon} size={16} />
          <span>{props.name}</span>
        </span>
        <span className={`pocket-amount num ${props.amount.length > 9 ? "long" : ""}`}>
          {props.amount}
        </span>
        <small className="num">{props.note}</small>
      </span>
    </>
  );
}
