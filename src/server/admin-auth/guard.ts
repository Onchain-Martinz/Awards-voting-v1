import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readSessionAdminId } from "./session";

export interface CurrentAdmin {
  id: string;
  name: string;
  email: string;
}

/** Returns the signed-in admin, or null. Safe to call anywhere server-side. */
export async function getCurrentAdmin(): Promise<CurrentAdmin | null> {
  const adminId = await readSessionAdminId();
  if (!adminId) return null;

  const admin = await prisma.adminUser.findUnique({
    where: { id: adminId },
    select: { id: true, name: true, email: true },
  });
  return admin;
}

/**
 * Enforces an authenticated admin. Redirects to the login page when absent.
 * Use at the top of protected admin server components / layouts.
 */
export async function requireAdmin(): Promise<CurrentAdmin> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
