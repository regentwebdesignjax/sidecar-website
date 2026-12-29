"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { money, Pocket, type EnvelopeIcon } from "@/components/site/pocket";

const PAY = 1620;

/** The same split the app's Paycheck screenshot shows: fixed first, then shares of the rest. */
const SPLIT: { id: string; name: string; icon: EnvelopeIcon; gets: number; of: number; slip: string }[] = [
  { id: "rent", name: "Rent", icon: "rent", gets: 725, of: 1450, slip: "$725 fixed" },
  { id: "utilities", name: "Utilities", icon: "utils", gets: 120, of: 240, slip: "$120 fixed" },
  { id: "groceries", name: "Groceries", icon: "grocery", gets: 232.5, of: 600, slip: "30% of rest" },
  { id: "fund", name: "Emergency Fund", icon: "fund", gets: 155, of: 600, slip: "20% of rest" },
];

/** A paycheck dividing itself into envelopes, once on arrival and again on request. */
export function Payday() {
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  // Filled to begin with, so the page is complete without JavaScript.
  const [filled, setFilled] = useState(SPLIT.length);

  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const divide = useCallback(() => {
    stop();
    setFilled(0);
    timers.current = SPLIT.map((_, i) => window.setTimeout(() => setFilled(i + 1), 700 + i * 420));
  }, [stop]);

  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (reduced || !box.current) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        divide();
      },
      { threshold: 0.45 },
    );
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [reduced, divide]);

  const rest = SPLIT.slice(0, filled).reduce((sum, e) => sum - e.gets, PAY);

  return (
    <div ref={box} className="payday">
      <div className="payday-check green">
        <div>
          <p className="payday-from">Paycheck, Northline</p>
          <p className="payday-total">
            $1,620<small>.00</small>
          </p>
        </div>
        <button type="button" className="btn-cream" onClick={divide}>
          Watch it divide
        </button>
      </div>
      <div className="payday-pockets">
        {SPLIT.map((e, i) => (
          <Pocket
            key={e.id}
            id={`payday-${e.id}`}
            icon={e.icon}
            name={e.name}
            left={i < filled ? e.gets : 0}
            of={e.of}
            slip={e.slip}
          />
        ))}
      </div>
      <p className="payday-rest">
        <span>Still unallocated, ready for a job</span>
        <b>{money(rest)}</b>
      </p>
    </div>
  );
}
