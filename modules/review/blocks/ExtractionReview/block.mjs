import { z } from "zod";

// A path on this site, never another origin or a script URL.
const sitePath = z.string().max(300).regex(/^\/(?!\/)[^\s\\]*$/, "a path on this site, starting with /");

const field = z.object({
  id: z.string().max(140),
  group: z.string().max(40),
  label: z.string().max(160),
  type: z.string().max(80).optional(),
  value: z.string().max(240),
  kind: z.enum(["input", "looked", "missing"]),
  quote: z.string().max(400).optional(),
  from: z.object({ source: z.string().max(120), call: z.string().max(240).optional(), record: z.string().max(240).optional() }).optional(),
});

const failureCase = z.object({
  id: z.union([z.string(), z.number()]),
  field: z.string().max(160),
  source: z.string().max(160).optional(),
  wrong: z.string().max(240),
  right: z.string().max(240).optional(),
  reason: z.string().max(60),
  lesson: z.string().max(300),
  seen: z.number().int().min(1).optional(),
});

export default {
  name: "ExtractionReview",
  description:
    "Checking what a judge or an agent found in documents, finding by finding. Documents sit in tabs on top; the open one shows its text beside a list of every finding (field), grouped. Picking a field shows its value and where it came from: the sentence in the document, the rule or table it was looked up in (with the call and what it returned), or that it wasn't found. A person can mark a value looks right, or wrong with the right value and a reason; the wrong ones are saved (POST to saveTo, with {id} replaced by the document's id) as failure cases with the lesson they teach, listed below. Use for the Review desk's fine-grained reports.",
  props: z.object({
    title: z.string().max(80).optional(),
    judge: z.object({ name: z.string().max(80), subtitle: z.string().max(160).optional() }),
    docs: z
      .array(
        z.object({
          id: z.string().max(40),
          title: z.string().max(300),
          short: z.string().max(60).optional(),
          meta: z.string().max(160).optional(),
          text: z.string().max(2000).optional(),
          href: sitePath.optional(),
          fields: z.array(field).max(120),
        }),
      )
      .max(12),
    cases: z.array(failureCase).max(60).optional(),
    reasons: z.array(z.object({ label: z.string().max(40), lesson: z.string().max(240) })).min(1).max(8),
    // Only the route that saves failure cases: a spec can't point this button at any other write.
    saveTo: z.literal("/api/review/docs/{id}/cases").optional(),
  }),
};
