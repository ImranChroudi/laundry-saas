"use client";

import { useEffect, useState, type CSSProperties } from "react";

/**
 * Full-screen launch animation shown when the app (PWA) opens.
 * Cosmic "soap-bubble nebula": rising bubbles, twinkling stars, a glowing
 * halo and a shimmering brand name. Plays once per tab; respects reduced motion.
 */

const SPLASH_KEY = "app_splash_seen_v1";

const EXIT_AFTER = 2400;
const REMOVE_AFTER = 3100;

type BubbleSpec = {
  size: number;
  left: string;
  delay: number;
  dur: number;
  sway: number;
  drift: number;
};

const BUBBLES: BubbleSpec[] = [
  { size: 96, left: "6%", delay: 0, dur: 9, sway: 6, drift: 26 },
  { size: 44, left: "14%", delay: 1.6, dur: 7, sway: 4, drift: -18 },
  { size: 70, left: "22%", delay: 3.2, dur: 10, sway: 5, drift: 30 },
  { size: 30, left: "30%", delay: 0.9, dur: 6, sway: 3, drift: -12 },
  { size: 120, left: "38%", delay: 2.4, dur: 11, sway: 7, drift: 40 },
  { size: 52, left: "46%", delay: 5.5, dur: 9, sway: 4, drift: -22 },
  { size: 34, left: "54%", delay: 3.8, dur: 7, sway: 3, drift: 16 },
  { size: 86, left: "62%", delay: 0.4, dur: 10, sway: 6, drift: -30 },
  { size: 40, left: "70%", delay: 4.4, dur: 8, sway: 4, drift: 20 },
  { size: 64, left: "78%", delay: 2.1, dur: 9, sway: 5, drift: -24 },
  { size: 28, left: "86%", delay: 6.2, dur: 7, sway: 3, drift: 12 },
  { size: 110, left: "92%", delay: 1.2, dur: 12, sway: 6, drift: 34 },
  { size: 46, left: "10%", delay: 5.1, dur: 8, sway: 4, drift: 18 },
  { size: 76, left: "34%", delay: 6.8, dur: 11, sway: 5, drift: -28 },
  { size: 38, left: "58%", delay: 7.4, dur: 8, sway: 3, drift: 14 },
  { size: 92, left: "74%", delay: 5.8, dur: 11, sway: 6, drift: 26 },
  { size: 26, left: "50%", delay: 8.1, dur: 7, sway: 3, drift: -12 },
  { size: 58, left: "18%", delay: 7.9, dur: 9, sway: 4, drift: 22 },
];

type StarSpec = {
  x: string;
  y: string;
  size: number;
  delay: number;
  dur: number;
};

const STARS: StarSpec[] = Array.from({ length: 24 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  y: `${(i * 29 + 13) % 100}%`,
  size: 2 + (i % 3),
  delay: (i * 0.37) % 3.2,
  dur: 2.2 + (i % 5) * 0.45,
}));

export function AppSplash({
  brand,
  tagline,
}: {
  brand: string;
  tagline: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const exitTimer = window.setTimeout(
      () => cancelled || setLeaving(true),
      EXIT_AFTER
    );
    const removeTimer = window.setTimeout(() => {
      if (cancelled) return;
      setGone(true);
      try {
        sessionStorage.setItem(SPLASH_KEY, "1");
      } catch {
        /* private mode: ignore */
      }
    }, REMOVE_AFTER);

    const init = () => {
      if (cancelled) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setGone(true);
        return;
      }
      let seen = false;
      try {
        seen = sessionStorage.getItem(SPLASH_KEY) !== null;
      } catch {
        /* private mode: ignore */
      }
      if (seen) setGone(true);
    };
    const skipTimer = window.setTimeout(init, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(exitTimer);
      window.clearTimeout(removeTimer);
      window.clearTimeout(skipTimer);
    };
  }, []);

  if (gone) return null;

  return (
    <div
      aria-hidden
      className={`app-splash${leaving ? " app-splash--exit" : ""}`}
    >
      <div className="app-splash__sea">
        {BUBBLES.map((b, i) => (
          <span
            key={`b${i}`}
            className="app-splash__bubble"
            style={
              {
                width: b.size,
                height: b.size,
                left: b.left,
                "--delay": `${b.delay}s`,
                "--dur": `${b.dur}s`,
                "--sway": `${b.sway}s`,
                "--drift": `${b.drift}px`,
              } as CSSProperties
            }
          />
        ))}
        {STARS.map((s, i) => (
          <span
            key={`s${i}`}
            className="app-splash__star"
            style={
              {
                width: s.size,
                height: s.size,
                left: s.x,
                top: s.y,
                "--dur": `${s.dur}s`,
                "--delay": `${s.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="app-splash__content">
        <div className="relative grid place-items-center">
          <span className="app-splash__rings">
            <span className="app-splash__ring h-40 w-40" />
            <span className="app-splash__ring h-56 w-56" style={{ animationDelay: "0.4s" }} />
            <span className="app-splash__ring h-72 w-72" style={{ animationDelay: "0.8s" }} />
          </span>
          <span className="app-splash__logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" draggable={false} />
          </span>
        </div>

        <div className="app-splash__brand" dir="rtl">
          {brand}
        </div>
        <p className="app-splash__tagline">{tagline}</p>
        <div className="app-splash__progress">
          <span />
        </div>
      </div>
    </div>
  );
}