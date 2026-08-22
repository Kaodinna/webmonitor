import { z } from "zod";

export const monitorSchema = z.object({
  name: z.string().trim().min(1).max(100),
  url: z.string().trim().url().max(2048),
  intervalSeconds: z.coerce.number().int().min(300).max(86400).default(300),
  failureThreshold: z.coerce.number().int().min(1).max(10).default(2),
});
