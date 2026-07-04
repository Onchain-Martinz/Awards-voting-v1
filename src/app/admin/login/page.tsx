import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/server/admin-auth/guard";
import { Card } from "@/components/ui/primitives";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata = { title: "Admin login" };

export default async function AdminLoginPage() {
  // Already signed in? Skip the login screen.
  if (await getCurrentAdmin()) redirect("/admin");

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-bold text-slate-900">AwardsVote Admin</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in to manage the awards event.
          </p>
        </div>
        <Card>
          <LoginForm />
        </Card>
      </div>
    </div>
  );
}
