import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { getCurrentAdmin } from "@/server/admin-auth/guard";

const f = createUploadthing();

/**
 * Upload routes. A single "imageUploader" endpoint is reused for both the event
 * banner and candidate photos (they persist into existing URL columns, so no
 * schema change). Uploads are restricted to signed-in admins.
 */
export const ourFileRouter = {
  imageUploader: f({
    image: { maxFileSize: "4MB", maxFileCount: 1 },
  })
    .middleware(async () => {
      const admin = await getCurrentAdmin();
      if (!admin) throw new UploadThingError("Not authorized to upload.");
      return { adminId: admin.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      // Returned to the client in onClientUploadComplete as `serverData`.
      return { url: file.ufsUrl ?? file.url, uploadedBy: metadata.adminId };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
