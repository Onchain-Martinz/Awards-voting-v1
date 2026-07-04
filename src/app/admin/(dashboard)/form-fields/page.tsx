import { redirect } from "next/navigation";

// PASS 2: voter fields are now a section inside the consolidated Setup builder.
// Kept as a redirect so old links/bookmarks keep working.
export default function LegacyFormFieldsPage() {
  redirect("/admin/setup");
}
