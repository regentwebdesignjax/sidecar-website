/* eslint-disable @next/next/no-img-element -- static export: no image optimizer, assets are pre-sized */
"use client";

import { useState } from "react";

import { Phone } from "@/components/site/phone";
import { screenshots } from "@/lib/features";
import { cn } from "@/lib/utils";

/** All seven screens, one at a time, picked by name. */
export function Screens() {
  const [active, setActive] = useState(0);

  return (
    <section data-ground="dark" className="screens green" aria-labelledby="screens-title">
      <div className="wrap screens-grid">
        <div>
          <h2 id="screens-title" className="display h-section">
            This is the whole app.
          </h2>
          <p className="on-green mt-4 text-lg">Seven screens. Pick one.</p>
          <ul className="screens-list">
            {screenshots.map((shot, i) => (
              <li key={shot.id}>
                <button type="button" aria-pressed={i === active} onClick={() => setActive(i)}>
                  <span className="screens-name">{shot.label}</span>
                  <span className="screens-caption" aria-hidden={i !== active}>
                    {shot.caption}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="screens-now" role="status">
            {screenshots[active].caption}
          </p>
        </div>
        <Phone className="screens-phone">
          {screenshots.map((shot, i) => (
            <img
              key={shot.id}
              src={shot.src}
              alt={i === active ? shot.alt : ""}
              aria-hidden={i !== active}
              width={660}
              height={1434}
              loading="lazy"
              className={cn("screens-shot", i === active && "is-on")}
            />
          ))}
        </Phone>
      </div>
    </section>
  );
}
