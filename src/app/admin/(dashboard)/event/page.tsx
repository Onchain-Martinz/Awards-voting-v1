import { redirect } from "next/navigation";

// PASS 2: event settings are now a section inside the consolidated Setup
// builder. This legacy route is kept as a redirect so old links/bookmarks work.
export default function LegacyEventPage() {
  redirect("/admin/setup");
}
