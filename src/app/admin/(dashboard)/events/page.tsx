import { redirect } from "next/navigation";

// PASS 2: event listing / creation / activation now live in the Setup event
// context bar. This transitional PASS 1 route redirects into Setup.
export default function LegacyEventsPage() {
  redirect("/admin/setup");
}
