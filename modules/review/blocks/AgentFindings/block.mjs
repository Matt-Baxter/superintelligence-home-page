import { z } from "zod";

// A path on this site ("/m/review#/doc/12"), never another origin or a script URL.
const sitePath = z.string().max(300).regex(/^\/(?!\/)[^\s]*$/, "a path on this site, starting with /");

export default {
  name: "AgentFindings",
  description:
    "A swarm of checkers and what they have found so far, in one card. Top: one fixed-height row per agent (its name, what it is checking now, a progress bar of checks done out of planned, and its critical and warning counts). Below: the latest findings, newest first, each with a severity (critical, warning or note), where it was found and how long ago. Clicking an agent shows only its findings; a finding with an href opens it. Use for judges, guards or checks running over a set of items, such as the Review desk's guards over recent reviews.",
  props: z.object({
    title: z.string().max(80).optional(),
    rows: z.number().int().min(1).max(12).optional(),
    agents: z
      .array(
        z.object({
          id: z.string().max(60),
          name: z.string().max(60),
          model: z.string().max(80).optional(),
          step: z.string().max(120).optional(),
          done: z.number().int().min(0),
          total: z.number().int().min(0),
          status: z.enum(["running", "done", "failed"]).optional(),
        }),
      )
      .max(20),
    findings: z
      .array(
        z.object({
          id: z.string().max(80),
          agentId: z.string().max(60),
          title: z.string().max(200),
          severity: z.enum(["critical", "warning", "note"]),
          location: z.string().max(120).optional(),
          at: z.string().max(40).optional(),
          href: sitePath.optional(),
        }),
      )
      .max(200),
  }),
};
