import { describe, expect, test, vi } from "vitest";
import { deployRelease, refusal, releaseRequest } from "./vercelRelease.mjs";

const request = releaseRequest({ sha: "abc123", repo: "SOW-IT/the-shed-mobile", project: "prj_1" });
const answers = (...list) => vi.fn(async () => list.shift());
const run = (call, tries = 5) => deployRelease({ request, call, wait: async () => undefined, tries });
const made = { status: 200, body: { id: "dpl_1", readyState: "QUEUED" } };
const state = (readyState, more = {}) => ({ status: 200, body: { readyState, ...more } });

describe("the website's release", () => {
  test("asks for a production build of exactly the released commit", () => {
    expect(request).toEqual({
      name: "the-shed-web",
      project: "prj_1",
      target: "production",
      gitSource: { type: "github", org: "SOW-IT", repo: "the-shed-mobile", ref: "main", sha: "abc123" },
    });
  });

  test("is done once the build is ready and the live address points at it", async () => {
    const call = answers(made, state("BUILDING"), state("READY", { aliasAssigned: null }), state("READY", { aliasAssigned: 1 }));
    expect(await run(call)).toEqual({ ok: true, id: "dpl_1" });
    expect(call.mock.calls.filter(([method]) => method === "POST")).toHaveLength(1);
    expect(call).toHaveBeenLastCalledWith("GET", "/v13/deployments/dpl_1");
  });

  test.each(["ERROR", "CANCELED", "BLOCKED"])("fails when the build ends as %s", async (ended) => {
    expect(await run(answers(made, state(ended, { inspectorUrl: "https://vercel.com/x" })))).toEqual({ ok: false, why: `The website's build ended as ${ended}: https://vercel.com/x` });
  });

  test("a look that fails is taken again, and a build that never ends fails", async () => {
    expect((await run(answers(made, { status: 502, body: null }, state("READY", { aliasAssigned: 1 })))).ok).toBe(true);
    expect(await run(answers(made, state("BUILDING"), state("BUILDING")), 2)).toMatchObject({ ok: false, why: expect.stringContaining("didn't finish in time") });
  });

  test("a refusal says what to do, and asks once", async () => {
    const limited = { status: 402, body: { error: { code: "api-deployments-free-per-day", message: "Resource is limited - try again in 1 day" } } };
    const call = answers(limited);
    expect((await run(call)).why).toContain("limit on deployments a day");
    expect(call).toHaveBeenCalledTimes(1);
    expect(refusal(403, {})).toContain("VERCEL_TOKEN");
    expect(refusal(400, { error: { message: "bad ref" } })).toBe("Vercel answered 400: bad ref.");
    expect(refusal(500, null)).toBe("Vercel answered 500: no reason given.");
  });
});
