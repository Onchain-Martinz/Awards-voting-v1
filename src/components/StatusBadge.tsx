import type { EventStatus, PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const EVENT_STYLES: Record<EventStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  LIVE: "bg-green-100 text-green-800",
  CLOSED: "bg-red-100 text-red-800",
};

const EVENT_LABEL: Record<EventStatus, string> = {
  DRAFT: "Draft",
  LIVE: "Live",
  CLOSED: "Closed",
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        EVENT_STYLES[status],
      )}
    >
      {status === "LIVE" && (
        <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-green-500" />
      )}
      {EVENT_LABEL[status]}
    </span>
  );
}

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  PAID: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        PAYMENT_STYLES[status],
      )}
    >
      {status}
    </span>
  );
}
