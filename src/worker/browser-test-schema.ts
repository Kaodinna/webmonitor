import { z } from "zod";

const selector = z.string().trim().min(1).max(500);
const publicUrl = z.string().trim().url().max(2_048).refine((value) => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Use a public HTTP(S) URL without credentials.");

const stepSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("navigate"), url: publicUrl }),
  z.object({ type: z.literal("click"), selector }),
  z.object({ type: z.literal("fill"), selector, value: z.string().max(2_000) }),
  z.object({ type: z.literal("assertText"), selector: selector.optional(), text: z.string().min(1).max(1_000) }),
  z.object({ type: z.literal("assertUrl"), url: publicUrl }),
]);

export const browserTestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  intervalSeconds: z.coerce.number().int().min(300).max(86_400).default(900),
  failureThreshold: z.coerce.number().int().min(1).max(10).default(2),
  steps: z.array(stepSchema).min(1).max(20).superRefine((steps, ctx) => {
    if (steps[0]?.type !== "navigate") ctx.addIssue({ code: "custom", message: "The first step must navigate to a URL.", path: [0] });
  }),
});

export type BrowserTestStep = z.infer<typeof stepSchema>;
export type BrowserTestDefinition = z.infer<typeof browserTestSchema>;
