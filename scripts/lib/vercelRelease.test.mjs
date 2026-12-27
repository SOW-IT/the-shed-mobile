import { describe, expect, test, vi } from "vitest";
import { commitForTheWebsite, deployRelease, PUBLISH_STEP, refusal, releaseRequest } from "./vercelRelease.mjs";

const request = releaseRequest({ sha: "abc123", repo: "SOW-IT/the-shed-mobile", project: "prj_1" });
const answers = (...list) => vi.fn(async () => list.shift());
const run = (call, looks = 5) => {
  let looked = 0;
  return deployRelease({ request, call, wait: async () => undefined, outOfTime: () => looked++ >= looks });
};
const made = { status: 200, body: { id: "dpl_1", readyState: "QUEUED", inspectorUrl: "https://vercel.com/x" } };
const state = (readyState, more = {}) => ({ status: 200, body: { readyState, ...more } });

describe("the commit the website gets", () => {
  const did = (conclusion) => [{ steps: [{ name: "Set up", conclusion: "success" }, { name: PUBLISH_STEP, conclusion }] }];
  const JOBS = { 40: [{ steps: [] }], 30: did("success"), 20: did("failure"), 10: did("success") };
  const runs = [40, 30, 20, 10].map((id) => ({ id, head_sha: `sha${id}` }));
  const pick = (upstream, list = runs) => commitForTheWebsite({ runs: list, jobsOf: async (id) => JOBS[Number(id)], upstream });

  test("is the newest one phones got, whatever has merged or failed since", async () => {
    expect(await pick("30")).toBe("sha30");
    expect(await pick(undefined)).toBe("sha30");
  });

  test("an older run finishing late, or run again, can't take the website back", async () => {
    expect(await pick("10")).toBe("sha30");
  });

  test("a run that published nothing deploys nothing", async () => {
    expect(await pick("40")).toBeNull();
    expect(await pick("20")).toBeNull();
  });

  test("is found however many runs without a release came after it, reading no further than it needs", async () => {
    let read = 0;
    const many = async function* () {
      for (let id = 500; id > 0; id -= 1) {
        read += 1;
        yield { id, head_sha: `sha${id}` };
      }
    };
    expect(await commitForTheWebsite({ runs: many(), jobsOf: async (id) => did(id === 380 ? "success" : "skipped") })).toBe("sha380");
    expect(read).toBe(121);
  });

  test("no answer is a failure, not a quiet skip", async () => {
    await expect(pick(undefined, [])).rejects.toThrow("no release to deploy");
    await expect(commitForTheWebsite({ runs, jobsOf: async () => Promise.reject(new Error("gh: HTTP 502")), upstream: "30" })).rejects.toThrow("502");
  });
});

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
    expect(await run(answers(made, state(ended)))).toEqual({ ok: false, why: `The website's build ended as ${ended}: https://vercel.com/x. theshed.sow.org.au stays on the release it had.` });
  });

  test("a look that fails is taken again, and running out of time doesn't claim the site is unchanged", async () => {
    expect((await run(answers(made, { status: 502, body: null }, state("READY", { aliasAssigned: 1 })))).ok).toBe(true);
    const slow = await run(answers(made, state("BUILDING"), { status: 0, body: null }), 2);
    expect(slow).toMatchObject({ ok: false, why: expect.stringContaining("may still finish: look at https://vercel.com/x") });
    expect(slow.why).not.toContain("stays on");
  });

  test("a refusal says what to do, and asks once", async () => {
    const limited = { status: 402, body: { error: { code: "api-deployments-free-per-day", message: "Resource is limited - try again in 1 day" } } };
    const call = answers(limited);
    expect((await run(call)).why).toContain("limit on deployments a day");
    expect(call).toHaveBeenCalledTimes(1);
    expect(refusal(403, {})).toContain("VERCEL_TOKEN");
    expect(refusal(403, { error: { message: "limited to one project" } })).toContain("VERCEL_TOKEN");
    expect(refusal(429, { error: { code: "rate_limited", message: "Too many requests" } })).toBe("Vercel answered 429: Too many requests.");
    expect(refusal(400, { error: { message: "bad ref" } })).toBe("Vercel answered 400: bad ref.");
    expect(refusal(500, null)).toBe("Vercel answered 500: no reason given.");
  });
});
