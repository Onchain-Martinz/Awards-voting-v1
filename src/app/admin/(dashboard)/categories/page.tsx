import { redirect } from "next/navigation";

// PASS 2: categories are now managed inside the consolidated Setup builder.
// Kept as a redirect so old links/bookmarks keep working.
export default function LegacyCategoriesPage() {
  redirect("/admin/setup");
}
