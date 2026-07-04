import { generateReactHelpers } from "@uploadthing/react";
import type { OurFileRouter } from "@/app/api/uploadthing/core";

// Client helpers. `OurFileRouter` is imported as a type only, so no server code
// (auth/prisma) is pulled into the client bundle.
export const { useUploadThing } = generateReactHelpers<OurFileRouter>();
