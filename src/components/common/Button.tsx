import { forwardRef } from "react";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { cn } from "../../utils/cn";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
  variant?: Variant;
  size?: Size;
  /** Renders a router link when set. */
  to?: string;
  /** Renders a plain anchor when set (in-page hash links). */
  href?: string;
  fullWidth?: boolean;
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/**
 * Buttons read as hardware: a solid accent face with a single inner
 * highlight, a soft contact shadow, and a 1px press that you can feel.
 */
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-[linear-gradient(180deg,#4fe6d2_0%,#2ed9c3_52%,#21c3ae_100%)] text-on-accent font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_26px_-12px_rgba(46,217,195,0.7)] hover:brightness-[1.04] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_32px_-12px_rgba(46,217,195,0.85)]",
  secondary:
    "border border-white/12 bg-white/[0.045] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-cyan-bright/40 hover:bg-white/[0.08]",
  ghost: "text-muted hover:bg-white/[0.06] hover:text-ink",
  outline: "border border-cyan-bright/40 text-cyan-bright hover:border-cyan-bright/70 hover:bg-cyan-bright/10",
  danger:
    "border border-danger/45 bg-danger/12 text-danger hover:bg-danger/20 hover:border-danger/70",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 gap-1.5 rounded-[10px] px-3 text-[12.5px]",
  md: "h-10 gap-2 rounded-[11px] px-4 text-[13.5px]",
  lg: "h-12 gap-2 rounded-xl px-5 text-[15px]",
};

const BASE =
  "relative inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-all duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-bright/60 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950";

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "md",
    to,
    href,
    fullWidth = false,
    loading = false,
    iconLeft,
    iconRight,
    className,
    children,
    disabled,
    type = "button",
    ...rest
  },
  ref,
) {
  const classes = cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && "w-full", className);

  const body = (
    <>
      {loading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : iconLeft}
      {children}
      {!loading && iconRight}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...(rest as unknown as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {body}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...(rest as unknown as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {body}
      </a>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {body}
    </button>
  );
});

export default Button;
