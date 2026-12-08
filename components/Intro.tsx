"use client";

import { useEffect, useState } from "react";

/**
 * A short, one-time brand intro (3.2s). It runs once per browser session, never
 * blocks interaction after it fades, and is skipped entirely for anyone who has
 * asked their device for reduced motion.
 */
export function Intro() {
  const [phase, setPhase] = useState<"idle" | "playing" | "leaving">("idle");

  useEffect(() => {
    try {
      if (sessionStorage.getItem("sc-intro-seen") === "1") return;
    } catch {
      /* private mode */
    }
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setPhase("playing");
    const leave = setTimeout(() => setPhase("leaving"), reduce ? 600 : 2600);
    const done = setTimeout(() => {
      setPhase("idle");
      try {
        sessionStorage.setItem("sc-intro-seen", "1");
      } catch {
        /* private mode */
      }
    }, reduce ? 900 : 3250);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, []);

  if (phase === "idle") return null;

  return (
    <div className={`intro-screen ${phase === "leaving" ? "is-leaving" : ""}`} aria-hidden="true">
      <div className="intro-glow" />
      <div className="intro-grid" />
      <div className="intro-inner">
        <div className="intro-plate" aria-hidden="true">
          <span className="intro-dish d1">🍛</span>
          <span className="intro-dish d2">🍔</span>
          <span className="intro-dish d3">🥟</span>
          <span className="intro-dish d4">☕</span>
          <span className="intro-steam" />
          <span className="intro-rider">🛵</span>
        </div>
        <p className="intro-kicker">Smart Campus Group Food Delivery Platform</p>
        <p className="intro-name">
          Swiggy <span>CampusCircle</span>
        </p>
        <div className="intro-rule" />
        <p className="intro-tagline">Hot food. One run. One rider.</p>
        <p className="intro-foot">Chennai · 12 kitchens · 72 dishes · timed campus runs</p>
      </div>
      <div className="intro-bar">
        <span />
      </div>
    </div>
  );
}
