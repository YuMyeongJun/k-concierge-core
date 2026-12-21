"use client";

import { Check, PhoneCall } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SiteCopy } from "@/lib/site-copy";

/** Milliseconds each stage of the example stays on screen before the next one appears. */
const TIMELINE = [900, 1100, 1100, 1100, 2400, 1600, 4200];
const LAST = TIMELINE.length;

/**
 * A phone showing one example request playing through: the message, the desk's
 * steps, the Korean phone call, the confirmation. Plays while on screen and loops.
 */
export function PhoneDemo({ copy }: { copy: SiteCopy["demo"]["phone"] }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [stage, setStage] = useState(0);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Reduced motion: show the finished conversation, no playback.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStage(LAST);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setStage((current) => (current >= LAST ? 0 : current + 1)), TIMELINE[Math.min(stage, LAST - 1)]);
    return () => window.clearTimeout(timer);
  }, [active, stage]);

  const stepsShown = Math.max(0, Math.min(stage - 1, copy.steps.length));

  return (
    <div ref={ref} className="mk-phone" role="img" aria-label={`${copy.header}. ${copy.user} ${copy.doneTitle}.`}>
      <div className="mk-phone__screen" aria-hidden="true">
        <div className="mk-phone__bar">
          <span className="mk-phone__avatar">K</span>
          <span>
            <strong>{copy.header}</strong>
            <small>{copy.status}</small>
          </span>
        </div>
        <div className="mk-phone__thread">
          {stage >= 1 && <p className="mk-bubble mk-bubble--me">{copy.user}</p>}
          {stage >= 2 && (
            <ul className="mk-steps">
              {copy.steps.slice(0, stepsShown).map((step, index) => (
                <li key={step} className={index < stepsShown - 1 || stage > 4 ? "is-done" : ""}>
                  <span className="mk-steps__mark">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {step}
                </li>
              ))}
            </ul>
          )}
          {stage === 5 && (
            <div className="mk-call">
              <PhoneCall size={18} />
              <span>{copy.calling}</span>
              <span className="mk-wave">
                <i /><i /><i /><i /><i />
              </span>
            </div>
          )}
          {stage >= 6 && (
            <div className="mk-confirm">
              <strong>
                <span className="mk-confirm__tick">
                  <Check size={14} strokeWidth={3} />
                </span>
                {copy.doneTitle}
              </strong>
              <dl>
                {copy.doneRows.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {stage >= 7 && <p className="mk-bubble">{copy.reply}</p>}
        </div>
      </div>
    </div>
  );
}
