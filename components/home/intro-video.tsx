"use client";

import { useRef, useState } from "react";

/**
 * The one-minute introduction. Nothing but the poster loads until someone
 * presses play, and it plays with sound because they asked for it. The
 * voiceover has captions, and what the film shows is described below for people
 * who can't see it.
 */
export function IntroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function play() {
    setStarted(true);
    const el = video.current;
    // If the browser refuses, the native controls are already showing.
    el?.play().catch(() => {});
    el?.focus({ preventScroll: true });
  }

  return (
    <section className="wrap intro" aria-labelledby="intro-title">
      <h2 id="intro-title" className="display h-section">
        See how it works in a minute.
      </h2>
      <div className="intro-frame">
        <video
          ref={video}
          width={1920}
          height={1080}
          poster="/video/sidecar-intro-poster.webp"
          preload="none"
          playsInline
          controls={started}
          tabIndex={started ? 0 : -1}
          aria-label="Sidecar in one minute"
          aria-describedby="intro-text"
        >
          <source src="/video/sidecar-intro.mp4" type="video/mp4" />
          <track kind="captions" src="/video/sidecar-intro.vtt" srcLang="en" label="English" />
        </video>
        {!started && (
          <button type="button" className="intro-play" onClick={play} aria-label="Play the one-minute video, with sound">
            <span className="intro-play-pill">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12.3-7.4a1 1 0 0 0 0-1.72L8.5 3.74A1 1 0 0 0 7 4.6z" />
              </svg>
              Play video
            </span>
          </button>
        )}
      </div>
      <p id="intro-text" className="sr-only">
        A sample budget in the Sidecar app. An opening balance of $3,250 is typed in and divided
        between eight envelopes. An expense, a refund and some extra income are recorded, and each
        envelope changes as they are. Rent and a paycheck are scheduled, and a chart shows the
        month ahead. Then an expense logged on the iPhone appears in the web app on a laptop, and
        one logged on the laptop appears on the iPhone.
      </p>
    </section>
  );
}
