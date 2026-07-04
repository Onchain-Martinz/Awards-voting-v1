import { redirect } from "next/navigation";

// PASS 2: candidates are now managed (nested under their category) inside the
// consolidated Setup builder. Kept as a redirect so old links keep working.
export default function LegacyCandidatesPage() {
  redirect("/admin/setup");
}
