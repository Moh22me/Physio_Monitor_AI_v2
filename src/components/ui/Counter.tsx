import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "../../utils/cn";

interface CounterProps {
  value: number;
  /** Digits after the decimal point. */
  decimals?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  /** Thousands separators, on by default. */
  group?: boolean;
  className?: string;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Counts from the previous value to the next one. Used for KPIs and
 * landing-page statistics so numbers arrive instead of appearing.
 */
export default function Counter({ value, decimals = 0, duration = 900, prefix = "", suffix = "", group = true, className }: CounterProps) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);
  const frame = useRef(0);

  useEffect(() => {
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    const delta = value - origin;
    if (delta === 0) {
      setShown(value);
      return;
    }
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(origin + delta * easeOut(t));
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [value, duration, reduce]);

  const text = group
    ? shown.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : shown.toFixed(decimals);

  return (
    <span className={cn("num tabular-nums", className)}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}
