"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  type ActionState,
  errorState,
  successState,
  fromZodFlatten,
} from "@/lib/action-state";
import { requireAdmin } from "./guard";
import { setSessionCookie, clearSessionCookie } from "./session";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(1, "Password is required."),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export async function loginAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  const { email, password } = parsed.data;
  const admin = await prisma.adminUser.findUnique({ where: { email } });

  // Constant-ish response regardless of whether the email exists.
  const valid = admin
    ? await bcrypt.compare(password, admin.passwordHash)
    : false;

  if (!admin || !valid) {
    return errorState("Invalid email or password.");
  }

  await setSessionCookie(admin.id);
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/admin/login");
}

/**
 * In-app admin password change (no email/OTP flow). Verifies the current
 * password, then updates the bcrypt hash for the signed-in admin.
 */
export async function changePasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return errorState(
      "Please fix the errors below.",
      fromZodFlatten(parsed.error.flatten().fieldErrors),
    );
  }

  const record = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { passwordHash: true },
  });
  if (!record) return errorState("Account not found.");

  const currentOk = await bcrypt.compare(
    parsed.data.currentPassword,
    record.passwordHash,
  );
  if (!currentOk) {
    return errorState("Your current password is incorrect.", {
      currentPassword: ["Your current password is incorrect."],
    });
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await prisma.adminUser.update({
    where: { id: admin.id },
    data: { passwordHash },
  });

  return successState("Password updated. Use it next time you sign in.");
}
