import { z } from "zod";

export const officialNodesQuery = z.object({
  frbr: z.string().max(181).regex(/^\/?akn\/id\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+$/i),
  ids: z.string().max(4096).transform((value) => value.split(","))
    .pipe(z.array(z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).min(1).max(64)),
});
