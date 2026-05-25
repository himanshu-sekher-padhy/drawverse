import { clsx } from "clsx";
import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center font-semibold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed",
        size === "sm" && "px-3 py-1.5 text-sm",
        size === "md" && "px-5 py-2.5",
        size === "lg" && "px-8 py-3 text-lg",
        variant === "primary" &&
          "bg-gradient-to-r from-brand-500 to-accent-purple text-white hover:opacity-90 shadow-lg shadow-brand-500/25",
        variant === "secondary" &&
          "glass text-slate-100 hover:bg-slate-700/80",
        variant === "ghost" &&
          "text-slate-300 hover:bg-slate-800/50",
        variant === "danger" &&
          "bg-red-600/90 text-white hover:bg-red-500",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
