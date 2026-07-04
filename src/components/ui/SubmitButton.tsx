"use client";

import { useFormStatus } from "react-dom";
import { buttonClasses } from "./primitives";
import { cn } from "@/lib/utils";

export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  className,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(buttonClasses(variant), className)}
    >
      {pending ? (pendingText ?? "Working…") : children}
    </button>
  );
}
