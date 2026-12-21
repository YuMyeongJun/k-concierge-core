"use client";

import { Bell, ClipboardList, MessageCircle, PhoneCall, Search, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SiteCopy } from "@/lib/site-copy";

const ICONS = [ClipboardList, Search, MessageCircle, PhoneCall, Bell];
/** The operator's approval sits between sourcing (index 2) and local execution (index 3). */
const GATE_AFTER = 2;

/** The five agents as a line a request travels along. Steps on its own; a click or tap picks one. */
export function AgentFlow({ copy }: { copy: SiteCopy["agents"] }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [current, setCurrent] = useState(0);
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => setAuto(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => setCurrent((index) => (index + 1) % copy.items.length), 2600);
    return () => window.clearInterval(timer);
  }, [auto, copy.items.length]);

  const item = copy.items[current];

  return (
    <div ref={ref} className="mk-flow">
      <div className="mk-flow__track" style={{ "--progress": current / (copy.items.length - 1) } as React.CSSProperties}>
        <span className="mk-flow__line" aria-hidden="true" />
        {copy.items.map((agent, index) => {
          const Icon = ICONS[index];
          return (
            <div key={agent.name} className="mk-flow__slot">
              <button
                type="button"
                className={`mk-node${index === current ? " is-current" : ""}${index < current ? " is-past" : ""}`}
                aria-pressed={index === current}
                onClick={() => {
                  setAuto(false);
                  setCurrent(index);
                }}
              >
                <span className="mk-node__icon">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className="mk-node__name">{agent.name}</span>
                <span className="mk-node__role">{agent.role}</span>
              </button>
              {index === GATE_AFTER && (
                <span className={`mk-gate${current > GATE_AFTER ? " is-open" : ""}`}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  {copy.approval}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="mk-flow__detail" aria-live="polite" key={item.name}>
        <strong>{item.name}</strong> {item.body}
      </p>
    </div>
  );
}
