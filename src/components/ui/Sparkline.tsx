import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "../../utils/cn";

interface SparklineProps {
  data: number[];
  className?: string;
  /** Colour of the line and the area fill. Defaults to the accent teal. */
  color?: string;
  /** Height of the drawing box in pixels. */
  height?: number;
  /** Draws a soft area under the line. */
  area?: boolean;
  /** Animates the line in when it mounts or when the data grows. */
  animate?: boolean;
  strokeWidth?: number;
  /** Leaves headroom so the curve never touches the frame. */
  pad?: number;
}

/**
 * Tiny trend line used inside readouts and KPI tiles. It keeps a fixed
 * viewBox so the curve never changes shape when the tile resizes.
 */
export default function Sparkline({
  data,
  className,
  color = "var(--color-cyan-bright)",
  height = 34,
  area = true,
  animate = true,
  strokeWidth = 1.6,
  pad = 3,
}: SparklineProps) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  if (data.length < 2) return null;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const W = 100;
  const H = 32;
  const y = (v: number) => pad + (H - pad * 2) * (1 - (v - min) / span);
  const points = data.map((v, i) => [(i / (data.length - 1)) * W, y(v)] as const);
  const line = points.map(([px, py], i) => `${i === 0 ? "M" : "L"}${px.toFixed(2)} ${py.toFixed(2)}`).join(" ");
  const fill = `${line} L${W} ${H} L0 ${H} Z`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      style={{ height }}
      className={cn("w-full", className)}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <path d={fill} fill={`url(#spark-${uid})`} />}
      <motion.path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        initial={animate && !reduce ? { pathLength: 0, opacity: 0.2 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
      <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="1.6" fill={color} />
    </svg>
  );
}
