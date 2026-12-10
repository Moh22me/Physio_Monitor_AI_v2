import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "../../utils/cn";

interface RingProps {
  /** 0 to 100. */
  value: number;
  size?: number;
  thickness?: number;
  color?: string;
  trackColor?: string;
  className?: string;
  children?: ReactNode;
  /** Accessible name for the progress ring. */
  label?: string;
}

/** Radial progress used for rep targets, joint angles and confidence. */
export default function Ring({ value, size = 108, thickness = 7, color = "var(--color-cyan-bright)", trackColor = "rgba(255,255,255,0.09)", className, children, label }: RingProps) {
  const reduce = useReducedMotion();
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("relative inline-flex items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={thickness} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (pct / 100) * c }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
