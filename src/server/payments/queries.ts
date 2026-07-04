import "server-only";
import { prisma } from "@/lib/db";

/** Full transaction with related names for the success page / admin views. */
export async function getTransactionByReference(reference: string) {
  return prisma.voteTransaction.findUnique({
    where: { paymentReference: reference },
    include: {
      candidate: { select: { fullName: true } },
      category: { select: { name: true } },
    },
  });
}
