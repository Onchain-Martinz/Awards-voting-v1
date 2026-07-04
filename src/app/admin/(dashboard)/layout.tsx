import { requireAdmin } from "@/server/admin-auth/guard";
import { AdminNav } from "@/components/admin/AdminNav";

// This layout wraps every authenticated admin page. requireAdmin() redirects
// unauthenticated visitors to /admin/login (which lives outside this group).
export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <AdminNav adminName={admin.name} />
      <div className="flex-1 overflow-x-hidden">
        {/* pb-24 on mobile clears the fixed bottom tab bar. */}
        <div className="mx-auto max-w-5xl px-4 pb-24 pt-6 md:px-8 md:py-8">
          {children}
        </div>
      </div>
    </div>
  );
}
