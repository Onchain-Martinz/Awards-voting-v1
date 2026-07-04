"use client";

import { useFormStatus } from "react-dom";
import { buttonClasses } from "./primitives";
import { cn } from "@/lib/utils";

export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  className,
  name,
  value,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
  /** Optional name/value so multiple submit buttons can signal which was clicked. */
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className={cn(buttonClasses(variant), className)}
    >
      {pending ? (pendingText ?? "Working…") : children}
    </button>
  );
}
