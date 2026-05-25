import { clsx } from "clsx";
import type { InputHTMLAttributes } from "react";

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "w-full px-4 py-2.5 rounded-xl glass border-slate-600/50",
        "bg-slate-900/50 text-slate-100 placeholder:text-slate-500",
        "focus:outline-none focus:ring-2 focus:ring-brand-500/50",
        className,
      )}
      {...props}
    />
  );
}
