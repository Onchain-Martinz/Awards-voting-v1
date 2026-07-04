import { createRouteHandler } from "uploadthing/next";
import { ourFileRouter } from "./core";

// GET/POST handlers for UploadThing. Reads UPLOADTHING_TOKEN from the env.
export const { GET, POST } = createRouteHandler({
  router: ourFileRouter,
});
