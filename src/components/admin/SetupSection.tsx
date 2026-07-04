"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A collapsible section of the Event Builder. Lets the admin treat Setup as one
 * event object with expandable parts (Event basics / Voter fields / Categories)
 * rather than separate pages.
 */
export function SetupSection({
  title,
  description,
  defaultOpen = false,
  badge,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  badge?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border bg-white shadow-sm transition-colors",
        open ? "border-brand-200" : "border-slate-200",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span
              className={cn(
                "h-4 w-1 shrink-0 rounded-full",
                open ? "bg-brand-500" : "bg-slate-200",
              )}
              aria-hidden
            />
            <span className="font-semibold text-slate-900">{title}</span>
            {badge}
          </span>
          {description && (
            <span className="mt-0.5 block text-xs text-slate-500">
              {description}
            </span>
          )}
        </span>
        <span
          className={cn(
            "shrink-0 text-slate-400 transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        >
          ▾
        </span>
      </button>
      {open && (
        <div className="border-t border-slate-100 p-5">{children}</div>
      )}
    </section>
  );
}
