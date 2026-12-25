import { describe, expect, test, vi } from "vitest";
import { sydneyDateTimeAnswer, type FormAnswers } from "../shared/forms";
import { SUB_FORM_INBOXES, type FinanceData, type RiskData } from "../shared/eventRequests";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { linkUserProfiles } from "./userLink";
import {
  type T,
  DAY,
  PINNED_NOW,
  YEAR,
  ADMIN,
  asUser,
  pinClock,
  seeded,
  notificationsFor,
} from "../test/convexFixture";
import { MARY, EDDIE, CORA, FIONA, DAN, type Person, at, seedStaff } from "../test/requestFlows";

pinClock();


const EVA = "eva@sow.org.au";
const ELLA = "ella@sow.org.au";
const MIKE = "mike@sow.org.au";
const CARL = "carl@sow.org.au";
const FRED = "fred@sow.org.au";
const OLLIE = "ollie@sow.org.au";
const LEE = "lee@sow.org.au";

const PEOPLE: Person[] = [
  [EVA, [{ role: "Staff", department: "Events" }]],
  [ELLA, [{ role: "Staff", department: "Events" }]],
  [EDDIE, [{ role: "Head of Department", department: "Events" }]],
  [MIKE, [{ role: "Head of Department", department: "Marketing" }]],
  [MARY, [{ role: "Staff", department: "Marketing" }]],
  [CORA, [{ role: "Head of Department", department: "Compliance" }]],
  [CARL, [{ role: "Staff", department: "Compliance" }]],
  [FIONA, [{ role: "Head of Department", department: "Finance" }]],
  [FRED, [{ role: "Staff", department: "Finance" }]],
  [DAN, [{ role: "Director" }]],
  [OLLIE, [{ role: "Staff", department: "Missions" }]],
  [LEE, [{ role: "Student Leader", university: "UNSW" }]],
];

const HEADS: Record<string, string | undefined> = {
  Events: EDDIE,
  Marketing: MIKE,
  Compliance: CORA,
  Finance: FIONA,
};

async function setup({ heads = HEADS }: { heads?: Record<string, string | undefined> } = {}) {
  const t = await seeded();
  await seedStaff(t, PEOPLE, heads);
  return t;
}

const eventAnswers = (over: FormAnswers = {}): FormAnswers => ({
  name: "[TEST] SAF27",
  department: "Events",
  purpose: "Raise funds for SOW",
  goals: "Raise $10k",
  location: "Harbour City Church",
  registrationGoal: 120,
  audience: "all",
  start: at(40, 11),
  end: at(40, 17),
  ...over,
});

const marketingAnswers = (over: FormAnswers = {}): FormAnswers => ({
  keyMessage: "Give generously",
  visualStyle: "n/a",
  printed: ["posters"],
  printed_posters: "20 A3 posters",
  multipleDrafts: false,
  runByYou: true,
  promoStart: at(10).slice(0, 10),
  postInfo: "Register by Friday",
  ...over,
});

const risks = (over: Partial<RiskData> = {}): RiskData => ({
  noRisks: false,
  risks: [
    {
      description: "Trip on cables",
      category: "safety",
      consequence: 2,
      likelihood: 3,
      mitigation: "Tape them down",
    },
  ],
  ...over,
});

const budget = (expenses: number, income = 0): FinanceData => ({
  income: income ? [{ label: "Tickets", amount: income }] : [],
  expenses: expenses ? [{ label: "Venue", amount: expenses }] : [],
});

const create = (t: T, email = EVA, over: FormAnswers = {}) =>
  asUser(t, email).mutation(api.eventRequests.create, { answers: eventAnswers(over) });

const get = async (t: T, id: Id<"eventRequests">, email = EVA) =>
  (await asUser(t, email).query(api.eventRequests.get, { id }))!;

const submitMarketing = (t: T, id: Id<"eventRequests">, email = EVA, over: FormAnswers = {}) =>
  asUser(t, email).mutation(api.eventSubForms.saveMarketing, {
    id,
    answers: marketingAnswers(over),
    submit: true,
  });
const submitRisk = (t: T, id: Id<"eventRequests">, data = risks(), email = EVA) =>
  asUser(t, email).mutation(api.eventSubForms.saveRisk, { id, risk: data, submit: true });
const submitFinance = (t: T, id: Id<"eventRequests">, data = budget(800), email = EVA) =>
  asUser(t, email).mutation(api.eventSubForms.saveFinance, { id, finance: data, submit: true });
const approve = (t: T, id: Id<"eventRequests">, form: "marketing" | "risk" | "finance", email: string) =>
  asUser(t, email).mutation(api.eventSubForms.approve, { id, form });

const emails = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect())
      .map((f) => f.args[0] as { to: string; subject?: string; body?: string })
      .filter((a) => a.subject !== undefined && a.body !== undefined)
  );
const emailsTo = async (t: T, to: string) =>
  (await emails(t)).filter((e) => e.to === to).map((e) => e.subject);

// Oldest first, though the timeline lists the newest first.
const actions = async (t: T, id: Id<"eventRequests">) =>
  (await asUser(t, EVA).query(api.eventRequests.timeline, { id }))!
    .map((e) => (e.form ? `${e.form}:${e.action}` : e.action))
    .reverse();

describe("who can use event requests", () => {
  test("campus leaders and people without a profile can't", async () => {
    const t = await setup();
    expect(await asUser(t, LEE).query(api.eventRequests.viewer, {})).toBeNull();
    await expect(create(t, LEE)).rejects.toThrow(/not campus leaders/);
    expect(await t.query(api.eventRequests.mine, {})).toBeNull();
    expect(await asUser(t, "nobody@sow.org.au").query(api.eventRequests.waitingOnMe, {})).toBe(0);
  });

  test("who sees an event: its department, the reviewing teams, Events, the Director and admins", async () => {
    const t = await setup();
    const id = await create(t);
    for (const email of [EVA, ELLA, EDDIE, MARY, CARL, FRED, DAN, ADMIN]) {
      expect((await asUser(t, email).query(api.eventRequests.get, { id }))?.event._id).toBe(id);
    }
    expect(await asUser(t, OLLIE).query(api.eventRequests.get, { id })).toBeNull();
    expect(await asUser(t, OLLIE).query(api.eventRequests.get, { id: "nonsense" })).toBeNull();
    expect(await asUser(t, OLLIE).query(api.eventRequests.timeline, { id })).toBeNull();
    expect(await asUser(t, LEE).query(api.eventRequests.get, { id })).toBeNull();
    expect(await asUser(t, LEE).query(api.eventRequests.timeline, { id })).toBeNull();
    expect(await asUser(t, OLLIE).query(api.eventRequests.all, { year: YEAR })).toBeNull();
    expect(await asUser(t, OLLIE).query(api.eventRequests.viewer, {})).toMatchObject({
      reviews: false,
      seesAll: false,
    });
    expect(await asUser(t, CARL).query(api.eventRequests.viewer, {})).toMatchObject({
      reviews: true,
      seesAll: true,
    });
    expect(await asUser(t, ELLA).query(api.eventRequests.viewer, {})).toMatchObject({
      reviews: false,
      seesAll: true,
      departments: ["Events"],
    });
  });
});

describe("the event", () => {
  test("is checked, numbered in its year and starts with three forms to fill in", async () => {
    const t = await setup();
    await expect(create(t, EVA, { name: " " })).rejects.toThrow('Answer "Event name".');
    await expect(create(t, EVA, { end: at(39) })).rejects.toThrow(/can't be before "Starts"/);
    await expect(create(t, EVA, { end: at(40, 11) })).rejects.toThrow('"Ends" has to be after "Starts".');
    await expect(create(t, EVA, { department: "Missions" })).rejects.toThrow(
      /one you're in/
    );
    const first = await create(t);
    const second = await create(t, ELLA);
    const data = await get(t, second);
    expect(data.event).toMatchObject({
      number: 2,
      year: YEAR,
      name: "[TEST] SAF27",
      startsAt: at(40, 11),
      endsAt: at(40, 17),
      location: "Harbour City Church",
      status: "IN_PROGRESS",
    });
    expect(Object.values(data.forms).map((f) => f.status)).toEqual(["DRAFT", "DRAFT", "DRAFT"]);
    expect(data.forms.marketing.approverName).toBe(MIKE);
    expect(data.forms.finance.approverTitle).toBe("the Finance Head");
    expect(data.can).toEqual({ edit: true, cancel: true });
    // Someone on the Events team can chase a colleague's forms.
    expect(data.forms.risk.can).toEqual({
      fill: true,
      decide: false,
      reopen: false,
      comment: true,
      remind: true,
    });
    expect(data.directorThreshold).toBe(5000);
    expect((await get(t, first, MARY)).can).toEqual({ edit: false, cancel: false });
    expect(await actions(t, first)).toEqual(["created"]);
  });

  test("someone without a department can lead it from any department", async () => {
    const t = await setup();
    const id = await create(t, DAN, { department: "Missions" });
    expect((await get(t, id, DAN)).event.department).toBe("Missions");
    await expect(create(t, DAN, { department: "Nowhere" })).rejects.toThrow(/one you're in/);
  });

  test("the requester's department can edit it; reviewers of sent forms hear about it", async () => {
    const t = await setup();
    const id = await create(t);
    await submitRisk(t, id);
    await expect(
      asUser(t, OLLIE).mutation(api.eventRequests.update, { id, answers: eventAnswers() })
    ).rejects.toThrow(/Only the requester/);
    expect(
      await asUser(t, ELLA).mutation(api.eventRequests.update, { id, answers: eventAnswers() })
    ).toBeNull();
    await asUser(t, ELLA).mutation(api.eventRequests.update, {
      id,
      answers: eventAnswers({ location: "Town Hall", notes: "Bring cash" }),
    });
    expect((await get(t, id)).event).toMatchObject({ location: "Town Hall" });
    expect((await actions(t, id)).at(-1)).toBe("edited");
    const timeline = await asUser(t, EVA).query(api.eventRequests.timeline, { id });
    expect(timeline![0]).toMatchObject({ action: "edited", detail: "Location, Notes" });
    expect((await notificationsFor(t, CORA)).map((n) => n.title)).toContain("Event edited");
    expect(await emailsTo(t, SUB_FORM_INBOXES.risk)).toContain(
      "Event request: [TEST] SAF27 was edited"
    );
    expect(await emailsTo(t, SUB_FORM_INBOXES.marketing)).not.toContain(
      "Event request: [TEST] SAF27 was edited"
    );
  });

  test("can be cancelled by its side, telling the teams already involved", async () => {
    const t = await setup();
    const id = await create(t);
    await submitFinance(t, id);
    await expect(asUser(t, OLLIE).mutation(api.eventRequests.cancel, { id })).rejects.toThrow(
      /Only the requester/
    );
    await expect(
      asUser(t, EVA).mutation(api.eventRequests.cancel, { id, note: "x".repeat(4001) })
    ).rejects.toThrow(/at most 4000/);
    await asUser(t, EDDIE).mutation(api.eventRequests.cancel, { id, note: " Venue fell through " });
    const data = await get(t, id);
    expect(data.event).toMatchObject({ status: "CANCELLED", cancelledBy: EDDIE, cancelNote: "Venue fell through" });
    expect(data.cancelledByName).toBe(EDDIE);
    expect(data.can).toEqual({ edit: false, cancel: false });
    expect(await emailsTo(t, SUB_FORM_INBOXES.finance)).toContain(
      "Event request: [TEST] SAF27 was cancelled"
    );
    expect(await emailsTo(t, SUB_FORM_INBOXES.marketing)).not.toContain(
      "Event request: [TEST] SAF27 was cancelled"
    );
    await expect(asUser(t, EVA).mutation(api.eventRequests.cancel, { id })).rejects.toThrow(
      /already cancelled/
    );
    await expect(
      asUser(t, EVA).mutation(api.eventRequests.update, { id, answers: eventAnswers() })
    ).rejects.toThrow(/cancelled, so it can't be edited/);
    await expect(submitMarketing(t, id)).rejects.toThrow(/cancelled, so its forms/);
    await expect(
      asUser(t, EVA).mutation(api.eventSubForms.reopen, { id, form: "finance" })
    ).rejects.toThrow(/cancelled, so its forms can't be reopened/);
  });
});

describe("saving a form", () => {
  const text = async (t: T, id: Id<"eventRequests">) => (await get(t, id)).forms.marketing.answers?.keyMessage;
  const save = (t: T, email: string, id: Id<"eventRequests">, keyMessage: string, editedFrom?: number | null) =>
    asUser(t, email).mutation(api.eventSubForms.saveMarketing, { id, answers: { keyMessage }, submit: false, editedFrom });

  test("doesn't replace a version saved after the one being edited, until asked to", async () => {
    const t = await setup();
    const id = await create(t);
    const first = await save(t, ELLA, id, "Ella's", null);
    expect(await get(t, id)).toMatchObject({ checksEditedFrom: true, forms: { marketing: { updatedAt: first } } });

    vi.setSystemTime(Date.now() + 1000);
    expect(await save(t, EVA, id, "Eva's", null)).toBeNull();
    expect(await text(t, id)).toBe("Ella's");

    const second = await save(t, EVA, id, "Eva's");
    expect(await text(t, id)).toBe("Eva's");
    expect(await save(t, ELLA, id, "Ella's again", first)).toBeNull();
    expect(await save(t, EVA, id, "Eva's again", second)).toEqual(expect.any(Number));
    expect(await text(t, id)).toBe("Eva's again");
  });

  test("a stale submit of any form sends nothing for approval", async () => {
    const t = await setup();
    const id = await create(t);
    const stale = { id, submit: true, editedFrom: 1 };
    const eva = asUser(t, EVA);
    expect(await eva.mutation(api.eventSubForms.saveMarketing, { ...stale, answers: marketingAnswers() })).toBeNull();
    expect(await eva.mutation(api.eventSubForms.saveRisk, { ...stale, risk: risks() })).toBeNull();
    expect(await eva.mutation(api.eventSubForms.saveFinance, { ...stale, finance: budget(800) })).toBeNull();
    const { forms } = await get(t, id);
    expect([forms.marketing.status, forms.risk.status, forms.finance.status]).toEqual(["DRAFT", "DRAFT", "DRAFT"]);
  });
});

describe("the Marketing form", () => {
  test("a form someone sent in stays theirs when their email changes", async () => {
    const t = await setup();
    const id = await create(t);
    await submitMarketing(t, id);
    const now = "eva.new@sow.org.au";
    await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: EVA, name: "Eva" });
      await linkUserProfiles(ctx, userId);
      await ctx.db.patch("users", userId, { email: now });
      await linkUserProfiles(ctx, userId);
    });
    expect((await get(t, id, now)).forms.marketing).toMatchObject({ status: "PENDING", submittedBy: now });
  });

  test("saves drafts, then goes to the Marketing Head with the team told", async () => {
    const t = await setup();
    const id = await create(t);
    await expect(
      asUser(t, ELLA).mutation(api.eventSubForms.saveMarketing, {
        id,
        answers: { keyMessage: "Half done", promoStart: "not a date" },
        submit: false,
      })
    ).rejects.toThrow(/Pick a date/);
    await asUser(t, ELLA).mutation(api.eventSubForms.saveMarketing, {
      id,
      answers: { keyMessage: "Half done" },
      submit: false,
    });
    expect((await get(t, id)).forms.marketing).toMatchObject({
      status: "DRAFT",
      answers: { keyMessage: "Half done" },
    });
    await expect(submitMarketing(t, id, EVA, { visualStyle: "" })).rejects.toThrow(
      'Answer "Theme / visual style".'
    );
    await expect(submitMarketing(t, id, EVA, { promoStart: "" })).rejects.toThrow(
      'Pick a date for "Promotion starts".'
    );
    await expect(submitMarketing(t, id, EVA, { postInfo: " " })).rejects.toThrow(
      'Answer "Information for posts".'
    );
    await expect(
      submitMarketing(t, id, EVA, { promoStart: at(-1).slice(0, 10) })
    ).rejects.toThrow('"Promotion starts" can\'t be in the past.');
    await expect(submitMarketing(t, id, OLLIE)).rejects.toThrow(/Only the requester/);
    await submitMarketing(t, id);
    const form = (await get(t, id)).forms.marketing;
    expect(form).toMatchObject({ status: "PENDING", submittedBy: EVA });
    expect((await notificationsFor(t, MIKE)).map((n) => n.title)).toEqual(["Approval needed"]);
    expect((await notificationsFor(t, MARY)).map((n) => n.title)).toEqual(["Approval needed"]);
    expect(await emailsTo(t, MIKE)).toEqual([
      "Marketing form for [TEST] SAF27 needs your approval",
    ]);
    expect(await emailsTo(t, MARY)).toEqual([]);
    expect(await emailsTo(t, SUB_FORM_INBOXES.marketing)).toHaveLength(1);
    await expect(submitMarketing(t, id)).rejects.toThrow(
      /waiting for approval. Ask the Marketing Head/
    );

    expect((await get(t, id, MIKE)).forms.marketing.can.decide).toBe(true);
    await expect(approve(t, id, "marketing", MARY)).rejects.toThrow(
      "Only the Marketing Head can approve this form now."
    );
    await approve(t, id, "marketing", MIKE);
    expect((await get(t, id)).forms.marketing).toMatchObject({
      status: "APPROVED",
      decidedBy: MIKE,
      decidedByName: MIKE,
    });
    expect((await notificationsFor(t, EVA)).map((n) => n.title)).toContain("Form approved");
    expect((await notificationsFor(t, MARY)).map((n) => n.title)).toContain("Form approved");
    await expect(approve(t, id, "marketing", MIKE)).rejects.toThrow(/isn't waiting/);
    await expect(submitMarketing(t, id)).rejects.toThrow(/done. Reopen it/);
  });

  test("a promotion start saved earlier can stay once it's passed", async () => {
    const t = await setup();
    const id = await create(t);
    const saved = at(2).slice(0, 10);
    await asUser(t, EVA).mutation(api.eventSubForms.saveMarketing, {
      id,
      answers: marketingAnswers({ promoStart: saved }),
      submit: false,
    });
    vi.setSystemTime(PINNED_NOW + 5 * DAY);
    await expect(
      submitMarketing(t, id, EVA, { promoStart: at(3).slice(0, 10) })
    ).rejects.toThrow(/can't be in the past/);
    await submitMarketing(t, id, EVA, { promoStart: saved });
    expect((await get(t, id)).forms.marketing.status).toBe("PENDING");
  });

  test("the Marketing Head's own form is approved straight away", async () => {
    const t = await setup();
    const id = await create(t, MIKE, { department: "Marketing" });
    await submitMarketing(t, id, MIKE);
    expect((await get(t, id, MIKE)).forms.marketing.status).toBe("APPROVED");
    expect(await actions(t, id)).toEqual(["created", "marketing:submitted", "marketing:auto-approved"]);
    expect((await notificationsFor(t, MARY)).map((n) => n.body)).toContain(
      "It was approved automatically, as mike@sow.org.au is the Marketing Head."
    );
  });

  test("a delegate covering for the Head can approve it", async () => {
    const t = await setup();
    await asUser(t, ADMIN).mutation(api.admin.addDelegation, { year: YEAR, fromEmail: MIKE, toEmail: MARY });
    const id = await create(t);
    await submitMarketing(t, id);
    expect((await notificationsFor(t, MARY)).map((n) => n.title)).toEqual(["Approval needed"]);
    expect(await asUser(t, MARY).query(api.eventRequests.waitingOnMe, {})).toBe(1);
    await approve(t, id, "marketing", MARY);
    expect((await get(t, id)).forms.marketing.status).toBe("APPROVED");
  });
});

describe("the Risk form", () => {
  test('"no notable risks" needs no approval, but Compliance is told', async () => {
    const t = await setup();
    const id = await create(t);
    await submitRisk(t, id, risks({ noRisks: true }));
    expect((await get(t, id)).forms.risk).toMatchObject({
      status: "NOT_REQUIRED",
      risk: { noRisks: true, risks: [] },
    });
    expect((await notificationsFor(t, CORA)).map((n) => n.title)).toEqual([
      "Risk form not required",
    ]);
    expect(await emailsTo(t, CORA)).toEqual([]);
    expect(await emailsTo(t, SUB_FORM_INBOXES.risk)).toEqual([
      "Risk form for [TEST] SAF27: not required",
    ]);
  });

  test("Compliance can ask for changes, and the requester resubmits", async () => {
    const t = await setup();
    const id = await create(t);
    await expect(submitRisk(t, id, risks({ risks: [] }))).rejects.toThrow(/Add at least one risk/);
    await asUser(t, EVA).mutation(api.eventSubForms.saveRisk, {
      id,
      risk: risks({ risks: [{ description: "Half" }] }),
      submit: false,
    });
    await expect(
      asUser(t, EVA).mutation(api.eventSubForms.saveRisk, {
        id,
        risk: risks({ contingencies: "x".repeat(4001) }),
        submit: false,
      })
    ).rejects.toThrow(/at most 4000/);
    await submitRisk(t, id);
    const reason = (r: string) =>
      asUser(t, CORA).mutation(api.eventSubForms.requestChanges, { id, form: "risk", reason: r });
    await expect(reason(" ")).rejects.toThrow(/Say what needs to change/);
    await expect(reason("x".repeat(4001))).rejects.toThrow(/at most 4000/);
    await reason("Add crowd control");
    const form = (await get(t, id)).forms.risk;
    expect(form).toMatchObject({ status: "CHANGES_REQUESTED", changesReason: "Add crowd control" });
    expect(form.can.fill).toBe(true);
    expect((await notificationsFor(t, EVA)).map((n) => n.title)).toContain("Changes requested");
    await submitRisk(t, id);
    const resubmitted = (await get(t, id)).forms.risk;
    expect(resubmitted.status).toBe("PENDING");
    expect(resubmitted.changesReason).toBeUndefined();
    expect(await actions(t, id)).toEqual([
      "created",
      "risk:submitted",
      "risk:changes-requested",
      "risk:submitted",
    ]);
  });

  test("a submit error names the row as the form shows it, blank rows included", async () => {
    const t = await setup();
    const id = await create(t);
    await expect(
      submitRisk(
        t,
        id,
        risks({ risks: [{ description: " " }, { description: "Rain", category: "safety" }] })
      )
    ).rejects.toThrow("Risk 2: pick how bad it could be.");
    await expect(
      submitFinance(t, id, {
        income: [
          { label: "", amount: 0 },
          { label: " ", amount: 25 },
        ],
        expenses: [],
      })
    ).rejects.toThrow("Income line 2: say what it's for.");
  });

  test("can't be sent without a Compliance Head", async () => {
    const t = await setup({ heads: { ...HEADS, Compliance: undefined } });
    const id = await create(t);
    await expect(submitRisk(t, id)).rejects.toThrow(
      /no Head of Compliance for \d+ to approve this form/
    );
  });
});

describe("the Finance form", () => {
  test("$0 in and out needs no approval", async () => {
    const t = await setup();
    const id = await create(t);
    await submitFinance(t, id, budget(0));
    expect((await get(t, id)).forms.finance.status).toBe("NOT_REQUIRED");
    expect((await notificationsFor(t, FIONA)).map((n) => n.title)).toEqual([
      "Finance form not required",
    ]);
  });

  test("a small budget goes straight to the Finance Head", async () => {
    const t = await setup();
    const id = await create(t);
    await expect(
      submitFinance(t, id, { income: [], expenses: [{ label: "", amount: 50 }] })
    ).rejects.toThrow(/say what it's for/);
    await asUser(t, EVA).mutation(api.eventSubForms.saveFinance, {
      id,
      finance: { income: [], expenses: [{ label: "", amount: 50 }] },
      submit: false,
    });
    await expect(
      asUser(t, EVA).mutation(api.eventSubForms.saveFinance, {
        id,
        finance: { income: [], expenses: [{ label: "x", amount: -5 }] },
        submit: false,
      })
    ).rejects.toThrow(/negative/);
    await submitFinance(t, id, budget(5000));
    expect((await get(t, id)).forms.finance).toMatchObject({ status: "PENDING", step: "financeHead" });
    expect(await asUser(t, DAN).query(api.eventRequests.waitingOnMe, {})).toBe(0);
    await approve(t, id, "finance", FIONA);
    expect((await get(t, id)).forms.finance.status).toBe("APPROVED");
  });

  test("over the threshold, the Director approves first, then the Finance Head", async () => {
    const t = await setup();
    const id = await create(t);
    await submitFinance(t, id, budget(5000.01, 2000));
    let form = (await get(t, id)).forms.finance;
    expect(form).toMatchObject({ status: "PENDING", step: "director", approverTitle: "the Director" });
    expect(await emailsTo(t, DAN)).toEqual(["Finance form for [TEST] SAF27 needs your approval"]);
    await expect(approve(t, id, "finance", FIONA)).rejects.toThrow(
      "Only the Director can approve this form now."
    );
    expect((await asUser(t, FRED).query(api.eventRequests.review, {}))!.map((r) => r.waitingOnMe)).toEqual([[]]);
    await approve(t, id, "finance", DAN);
    form = (await get(t, id)).forms.finance;
    expect(form).toMatchObject({ status: "PENDING", step: "financeHead", directorApprovedBy: DAN });
    expect(await emailsTo(t, FIONA)).toEqual(["Finance form for [TEST] SAF27 needs your approval"]);
    expect(await emailsTo(t, SUB_FORM_INBOXES.finance)).toHaveLength(2);

    await asUser(t, FIONA).mutation(api.eventSubForms.requestChanges, {
      id,
      form: "finance",
      reason: "Cheaper venue?",
    });
    const changed = (await get(t, id)).forms.finance;
    expect(changed.status).toBe("CHANGES_REQUESTED");
    expect(changed.step).toBeUndefined();
    expect(changed.directorApprovedBy).toBeUndefined();
    await submitFinance(t, id, budget(6000));
    expect((await get(t, id)).forms.finance.step).toBe("director");
  });

  test("the threshold is set in Admin, separately from reimbursements", async () => {
    const t = await setup();
    await expect(
      asUser(t, EVA).mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount: 9000 })
    ).rejects.toThrow(/Only admins or the Finance Head/);
    await expect(
      asUser(t, FIONA).mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount: 0 })
    ).rejects.toThrow(/above \$0/);
    await asUser(t, FIONA).mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount: 9000 });
    await asUser(t, ADMIN).mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount: 10000 });
    const structure = await asUser(t, ADMIN).query(api.directory.yearStructure, { year: YEAR });
    expect(structure).toMatchObject({
      eventDirectorApprovalThreshold: 10000,
      directorApprovalThreshold: null,
    });
    const id = await create(t);
    await submitFinance(t, id, budget(9999));
    expect((await get(t, id)).forms.finance.step).toBe("financeHead");
    expect((await get(t, id)).directorThreshold).toBe(10000);
  });

  test("a new year's settings start with the event threshold too", async () => {
    const t = await setup();
    await asUser(t, ADMIN).mutation(api.admin.setEventDirectorThreshold, { year: YEAR, amount: 7000 });
    await t.mutation(internal.admin.copyYear, { from: YEAR, to: YEAR + 1 });
    const next = await asUser(t, ADMIN).query(api.directory.yearStructure, { year: YEAR + 1 });
    expect(next!.eventDirectorApprovalThreshold).toBe(7000);
  });

  test("the Director's own big budget skips their step", async () => {
    const t = await setup();
    const id = await create(t, DAN, { department: "Events" });
    await submitFinance(t, id, budget(9000), DAN);
    expect((await get(t, id, DAN)).forms.finance).toMatchObject({ step: "financeHead", directorApprovedBy: DAN });
    expect(await actions(t, id)).toEqual(["created", "finance:submitted", "finance:auto-approved"]);
  });

  test("the Finance Head's own big budget still needs the Director", async () => {
    const t = await setup();
    const id = await create(t, FIONA, { department: "Finance" });
    await submitFinance(t, id, budget(9000), FIONA);
    expect((await get(t, id, FIONA)).forms.finance.can.decide).toBe(false);
    await approve(t, id, "finance", DAN);
    expect((await get(t, id, FIONA)).forms.finance.status).toBe("APPROVED");
    expect(await actions(t, id)).toEqual([
      "created",
      "finance:submitted",
      "finance:director-approved",
      "finance:auto-approved",
    ]);
  });

  test("someone in Finance can't approve a form they sent", async () => {
    const t = await setup();
    await asUser(t, ADMIN).mutation(api.admin.addDelegation, { year: YEAR, fromEmail: FIONA, toEmail: FRED });
    const id = await create(t, FRED, { department: "Finance" });
    await submitFinance(t, id, budget(100), FRED);
    await expect(approve(t, id, "finance", FRED)).rejects.toThrow(/a form you submitted/);
  });

  test("needs a Director for big budgets and a Finance Head for any", async () => {
    const t = await setup({ heads: { ...HEADS, Finance: undefined } });
    const id = await create(t);
    await expect(submitFinance(t, id, budget(100))).rejects.toThrow(/no Head of Finance/);
    await t.run(async (ctx) => {
      const dan = (await ctx.db.query("staffProfiles").collect()).find((p) => p.email === DAN)!;
      await ctx.db.delete("staffProfiles", dan._id);
      await ctx.db.insert("yearSettings", { year: YEAR, directorEmail: "" });
    });
    await expect(submitFinance(t, id, budget(9000))).rejects.toThrow(/no Director is set/);
  });
});

describe("going ahead", () => {
  async function approvedEvent(t: T) {
    const id = await create(t);
    await submitMarketing(t, id);
    await approve(t, id, "marketing", MIKE);
    await submitRisk(t, id, risks({ noRisks: true }));
    await submitFinance(t, id);
    await approve(t, id, "finance", FIONA);
    return id;
  }

  test("once every form is approved or not required, the event is approved", async () => {
    const t = await setup();
    const id = await approvedEvent(t);
    const data = await get(t, id);
    expect(data.event.status).toBe("APPROVED");
    expect(data.event.approvedAt).toBeDefined();
    expect(data.can.edit).toBe(false);
    expect((await notificationsFor(t, EDDIE)).map((n) => n.title)).toContain("Event approved");
    for (const inbox of Object.values(SUB_FORM_INBOXES)) {
      expect(await emailsTo(t, inbox)).toContain("Event request: [TEST] SAF27 is approved");
    }
    expect((await actions(t, id)).at(-1)).toBe("event-approved");
    await expect(
      asUser(t, EVA).mutation(api.eventRequests.update, { id, answers: eventAnswers() })
    ).rejects.toThrow(/approved. Reopen one of its forms/);
    await expect(submitMarketing(t, id)).rejects.toThrow(/approved. Reopen the form/);
  });

  test("reopening a form puts the event back in progress", async () => {
    const t = await setup();
    const id = await approvedEvent(t);
    expect((await get(t, id)).forms.finance.can.reopen).toBe(true);
    await expect(
      asUser(t, OLLIE).mutation(api.eventSubForms.reopen, { id, form: "finance" })
    ).rejects.toThrow(/Only the requester/);
    await asUser(t, ELLA).mutation(api.eventSubForms.reopen, { id, form: "finance" });
    const data = await get(t, id);
    expect(data.event.status).toBe("IN_PROGRESS");
    expect(data.event.approvedAt).toBeUndefined();
    expect(data.forms.finance.status).toBe("DRAFT");
    expect(data.forms.finance.decidedBy).toBeUndefined();
    expect((await notificationsFor(t, FIONA)).map((n) => n.title)).toContain("Form reopened");
    await expect(
      asUser(t, EVA).mutation(api.eventSubForms.reopen, { id, form: "finance" })
    ).rejects.toThrow(/Only an approved form/);
  });

  test("a form missing from the database is reported", async () => {
    const t = await setup();
    const id = await create(t);
    await t.run(async (ctx) => {
      const form = (await ctx.db.query("eventSubForms").collect()).find((f) => f.kind === "risk")!;
      await ctx.db.delete("eventSubForms", form._id);
    });
    await expect(submitMarketing(t, id)).rejects.toThrow(/missing a form/);
    await t.run(async (ctx) => ctx.db.delete("eventRequests", id));
    await expect(submitMarketing(t, id)).rejects.toThrow(/couldn't find/);
  });
});

describe("on the Calendar", () => {
  const approveAll = async (t: T, id: Id<"eventRequests">) => {
    await submitMarketing(t, id);
    await approve(t, id, "marketing", MIKE);
    await submitRisk(t, id, risks({ noRisks: true }));
    await submitFinance(t, id);
    await approve(t, id, "finance", FIONA);
  };
  const request = (t: T, id: Id<"eventRequests">) => t.run((ctx) => ctx.db.get("eventRequests", id));
  const onCalendar = async (t: T) =>
    (await asUser(t, EVA).query(api.calendar.range, { from: PINNED_NOW, to: PINNED_NOW + 60 * DAY }))!.map(
      (row) => ({ kind: row.kind, name: row.name, category: row.category, eventRequestId: row.eventRequestId, canEdit: row.canEdit })
    );

  test("nothing shows until it's approved; then it's a calendar event that follows the request", async () => {
    const t = await setup();
    const id = await create(t);
    expect(await onCalendar(t)).toEqual([]);
    await approveAll(t, id);
    const linked = (await request(t, id))!;
    expect(linked.attendanceEventId).toBeUndefined();
    const entry = (await t.run((ctx) => ctx.db.get("calendarEntries", linked.calendarEntryId!)))!;
    expect(entry).toMatchObject({ name: "[TEST] SAF27", eventRequestId: id, createdBy: EVA });
    expect(sydneyDateTimeAnswer(entry.dateStart)).toBe(at(40, 11));
    expect(sydneyDateTimeAnswer(entry.dateEnd)).toBe(at(40, 17));
    expect(await onCalendar(t)).toEqual([
      { kind: "entry", name: "[TEST] SAF27", category: "event", eventRequestId: id, canEdit: false },
    ]);
    await expect(
      asUser(t, ADMIN).mutation(api.calendar.removeEntry, { id: linked.calendarEntryId! })
    ).rejects.toThrow("comes from an event request");

    // Reopened and edited: the calendar event is renamed and moved.
    await asUser(t, EVA).mutation(api.eventSubForms.reopen, { id, form: "finance" });
    await asUser(t, EVA).mutation(api.eventRequests.update, {
      id,
      answers: eventAnswers({ name: "[TEST] SAF27 dinner", start: at(41, 18), end: at(41, 21) }),
    });
    const moved = (await t.run((ctx) => ctx.db.get("calendarEntries", linked.calendarEntryId!)))!;
    expect(moved.name).toBe("[TEST] SAF27 dinner");
    expect(sydneyDateTimeAnswer(moved.dateStart)).toBe(at(41, 18));

    await asUser(t, EVA).mutation(api.eventRequests.cancel, { id });
    expect(await onCalendar(t)).toEqual([]);
    expect((await request(t, id))!.calendarEntryId).toBeUndefined();
  });

  test("with Take attendance ticked, approving makes an SOW attendance event instead", async () => {
    const t = await setup();
    const id = await create(t, EVA, { takeAttendance: ["yes"] });
    expect((await get(t, id)).event.answers.takeAttendance).toEqual(["yes"]);
    await approveAll(t, id);
    const linked = (await request(t, id))!;
    expect(linked.calendarEntryId).toBeUndefined();
    const event = (await t.run((ctx) => ctx.db.get("events", linked.attendanceEventId!)))!;
    expect(event).toMatchObject({ name: "[TEST] SAF27", subgroups: ["SOW"], eventRequestId: id });
    expect(await onCalendar(t)).toEqual([
      { kind: "attendance", name: "[TEST] SAF27", category: "sow", eventRequestId: id, canEdit: false },
    ]);

    // Edited with attendance still ticked: the attendance event is renamed and moved.
    await asUser(t, EVA).mutation(api.eventSubForms.reopen, { id, form: "finance" });
    await asUser(t, EVA).mutation(api.eventRequests.update, {
      id,
      answers: eventAnswers({ takeAttendance: ["yes"], name: "[TEST] SAF27 gala", start: at(42, 18), end: at(42, 22) }),
    });
    const moved = (await t.run((ctx) => ctx.db.get("events", event._id)))!;
    expect(moved.name).toBe("[TEST] SAF27 gala");
    expect(sydneyDateTimeAnswer(moved.dateEnd)).toBe(at(42, 22));
    const audit = await t.run((ctx) => ctx.db.query("attendanceAuditLog").collect());
    expect(audit.some((a) => /^Updated event "\[TEST\] SAF27 gala".* from its event request$/.test(a.summary))).toBe(true);

    // Unticked: nobody was signed in, so the attendance event goes and a calendar event takes its place.
    await asUser(t, EVA).mutation(api.eventRequests.update, { id, answers: eventAnswers() });
    expect(await t.run((ctx) => ctx.db.get("events", event._id))).toBeNull();
    expect((await onCalendar(t)).map((row) => row.kind)).toEqual(["entry"]);

    // Ticked again: back to an attendance event, and the calendar event goes.
    await asUser(t, EVA).mutation(api.eventRequests.update, {
      id,
      answers: eventAnswers({ takeAttendance: ["yes"], name: "[TEST] SAF27 again" }),
    });
    expect(await onCalendar(t)).toEqual([
      { kind: "attendance", name: "[TEST] SAF27 again", category: "sow", eventRequestId: id, canEdit: false },
    ]);
  });

  test("an attendance event people were signed in to stays, even when the request is cancelled", async () => {
    const t = await setup();
    const id = await create(t, EVA, { takeAttendance: ["yes"] });
    await approveAll(t, id);
    const eventId = (await request(t, id))!.attendanceEventId!;
    await t.run(async (ctx) => {
      const count = await ctx.db
        .query("eventAttendanceCounts")
        .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
        .unique();
      await ctx.db.patch("eventAttendanceCounts", count!._id, { count: 3 });
    });
    await asUser(t, EVA).mutation(api.eventSubForms.reopen, { id, form: "finance" });
    await asUser(t, EVA).mutation(api.eventRequests.update, { id, answers: eventAnswers() });
    expect(await t.run((ctx) => ctx.db.get("events", eventId))).not.toBeNull();
    expect((await onCalendar(t)).map((row) => row.kind)).toEqual(["attendance"]);
    await asUser(t, EVA).mutation(api.eventRequests.cancel, { id });
    expect(await t.run((ctx) => ctx.db.get("events", eventId))).not.toBeNull();
    expect((await request(t, id))!.attendanceEventId).toBe(eventId);
  });

  test("only people who can open the request get its link, and its name and times follow the request", async () => {
    const t = await setup();
    const id = await create(t, EVA, { takeAttendance: ["yes"] });
    await approveAll(t, id);
    const eventId = (await request(t, id))!.attendanceEventId!;
    const window = { from: PINNED_NOW, to: PINNED_NOW + 60 * DAY };
    const linkFor = async (email: string) =>
      (await asUser(t, email).query(api.calendar.range, window))![0].eventRequestId;
    expect(await linkFor(EVA)).toBe(id);
    expect(await linkFor(OLLIE)).toBeNull();
    expect(await linkFor(LEE)).toBeNull();
    const asSeenBy = (email: string) => asUser(t, email).query(api.events.get, { eventId });
    expect(await asSeenBy(EVA)).toMatchObject({ fromEventRequest: true, eventRequestId: id });
    const outsider = (await asSeenBy(OLLIE))!;
    expect(outsider.fromEventRequest).toBe(true);
    expect(outsider.eventRequestId).toBeUndefined();

    const event = (await t.run((ctx) => ctx.db.get("events", eventId)))!;
    const same = { eventId, name: event.name, dateStart: event.dateStart, dateEnd: event.dateEnd, subgroups: ["SOW"] };
    await expect(asUser(t, EVA).mutation(api.events.update, { ...same, name: "Renamed" })).rejects.toThrow(
      "come from its event request"
    );
    await expect(
      asUser(t, EVA).mutation(api.events.update, { ...same, dateEnd: event.dateEnd + DAY })
    ).rejects.toThrow("come from its event request");
    await asUser(t, EVA).mutation(api.events.update, same);
  });

  test("a request longer than the Calendar shows is cut to 31 days there", async () => {
    const t = await setup();
    const id = await create(t, EVA, { end: at(80, 17) });
    await approveAll(t, id);
    const entryId = (await request(t, id))!.calendarEntryId!;
    const saved = (await t.run((ctx) => ctx.db.get("calendarEntries", entryId)))!;
    expect(saved.dateEnd - saved.dateStart).toBe(31 * DAY);
  });

  test("deleting the attendance event in Attendance unlinks it", async () => {
    const t = await setup();
    const id = await create(t, EVA, { takeAttendance: ["yes"] });
    await approveAll(t, id);
    const eventId = (await request(t, id))!.attendanceEventId!;
    await asUser(t, EVA).mutation(api.events.remove, { eventId });
    expect((await request(t, id))!.attendanceEventId).toBeUndefined();
  });
});

describe("lists", () => {
  test("mine, review and all", async () => {
    const t = await setup();
    const id = await create(t);
    const other = await create(t, OLLIE, { department: "Missions" });
    await submitMarketing(t, id);
    await submitRisk(t, other, risks(), OLLIE);

    const mine = (await asUser(t, ELLA).query(api.eventRequests.mine, {}))!;
    expect(mine.map((r) => r._id)).toEqual([id]);
    expect(mine[0]).toMatchObject({
      requesterName: null,
      forms: { marketing: { status: "PENDING" }, risk: { status: "DRAFT" } },
    });

    const forMike = (await asUser(t, MIKE).query(api.eventRequests.review, {}))!;
    expect(forMike.map((r) => [r._id, r.waitingOnMe])).toEqual([[id, ["marketing"]]]);
    const forCarl = (await asUser(t, CARL).query(api.eventRequests.review, {}))!;
    expect(forCarl.map((r) => [r._id, r.waitingOnMe])).toEqual([[other, []]]);
    expect(await asUser(t, EVA).query(api.eventRequests.review, {})).toEqual([]);
    expect(await asUser(t, LEE).query(api.eventRequests.review, {})).toBeNull();
    expect(await asUser(t, CORA).query(api.eventRequests.waitingOnMe, {})).toBe(1);

    const all = (await asUser(t, ELLA).query(api.eventRequests.all, { year: YEAR }))!;
    expect(all.map((r) => r._id).sort()).toEqual([id, other].sort());
    expect(await asUser(t, ELLA).query(api.eventRequests.all, { year: YEAR - 1 })).toEqual([]);

    await asUser(t, OLLIE).mutation(api.eventRequests.cancel, { id: other });
    expect(await asUser(t, CORA).query(api.eventRequests.review, {})).toEqual([]);
  });

  test("earlier years, newest first, a page at a time", async () => {
    const t = await setup();
    await create(t);
    await t.run(async (ctx) => {
      const event = (await ctx.db.query("eventRequests").collect())[0];
      const forms = await ctx.db.query("eventSubForms").collect();
      for (const over of [
        { year: YEAR - 3 },
        { year: YEAR - 1, requesterEmail: OLLIE, department: "Events" },
      ]) {
        const copy = await ctx.db.insert("eventRequests", {
          ...omitSystem(event),
          number: 1,
          ...over,
        });
        for (const form of forms) {
          await ctx.db.insert("eventSubForms", { ...omitSystem(form), eventRequestId: copy });
        }
      }
    });
    const page = (email: string, cursor: string | null) =>
      asUser(t, email).query(api.eventRequests.earlierMine, {
        paginationOpts: { numItems: 20, cursor },
      });

    const first = (await page(ELLA, null))!;
    expect(first.page.map((r) => [r.year, r.requesterEmail])).toEqual([[YEAR - 1, OLLIE]]);
    expect(first).toMatchObject({ isDone: false, continueCursor: String(YEAR - 2) });
    const second = (await page(ELLA, first.continueCursor))!;
    expect(second.page.map((r) => r.year)).toEqual([YEAR - 3]);
    const last = (await page(ELLA, second.continueCursor))!;
    expect(last).toMatchObject({ page: [], isDone: true, continueCursor: "" });

    expect((await page(OLLIE, null))!.page.map((r) => r.year)).toEqual([YEAR - 1]);
    expect(await page(LEE, null)).toBeNull();

    const all = (email: string) =>
      asUser(t, email).query(api.eventRequests.earlierAll, {
        paginationOpts: { numItems: 20, cursor: null },
      });
    expect((await all(ELLA))!.page.map((r) => r.year)).toEqual([YEAR - 1, YEAR - 3]);
    expect((await all(ELLA))!.page[0].forms.marketing).toBeDefined();
    expect(await all(OLLIE)).toBeNull();
    expect(await all(LEE)).toBeNull();
  });
});

describe("removing test requests", () => {
  test("only cancelled requests go, with their forms, history and comments", async () => {
    const t = await setup();
    const keep = await create(t);
    const id = await create(t);
    await asUser(t, EVA).mutation(api.eventRequestComments.add, { id, form: "risk", body: "Test" });
    await asUser(t, CARL).mutation(api.eventRequestComments.markRead, { id, form: "risk" });
    await expect(t.mutation(internal.eventRequests.removeCancelled, { ids: [id] })).rejects.toThrow(
      /Only a cancelled event request/
    );
    await asUser(t, EVA).mutation(api.eventRequests.cancel, { id });
    await t.mutation(internal.eventRequests.removeCancelled, { ids: [id] });
    const left = await t.run(async (ctx) => ({
      requests: (await ctx.db.query("eventRequests").collect()).map((r) => r._id),
      forms: (await ctx.db.query("eventSubForms").collect()).map((f) => f.eventRequestId),
      history: (await ctx.db.query("eventRequestEvents").collect()).map((e) => e.eventRequestId),
      comments: await ctx.db.query("eventRequestComments").collect(),
      reads: await ctx.db.query("eventRequestCommentReads").collect(),
    }));
    expect(left.requests).toEqual([keep]);
    expect(new Set([...left.forms, ...left.history])).toEqual(new Set([keep]));
    expect(left.comments).toEqual([]);
    expect(left.reads).toEqual([]);
  });
});

const omitSystem = <D extends { _id: unknown; _creationTime: unknown }>(doc: D) => {
  const { _id, _creationTime, ...rest } = doc;
  void _id;
  void _creationTime;
  return rest;
};

describe("comments", () => {
  test("each form has a thread between the requester's side and its team", async () => {
    const t = await setup();
    const id = await create(t);
    await submitFinance(t, id, budget(9000));
    const add = (email: string, body: string, form: "finance" | "risk" = "finance") =>
      asUser(t, email).mutation(api.eventRequestComments.add, { id, form, body });
    await expect(add(EVA, " ")).rejects.toThrow(/Write a comment/);
    await expect(add(EVA, "x".repeat(2001))).rejects.toThrow(/too long/);
    await expect(add(MARY, "Hi")).rejects.toThrow(
      "Only the requester's department and the team that reviews Finance forms can comment on this form."
    );
    await add(EVA, "Is the venue quote OK?");
    expect(await emailsTo(t, DAN)).toContain("New comment on the Finance form for [TEST] SAF27");
    expect((await notificationsFor(t, FRED)).map((n) => n.title)).toContain("New comment");
    expect(await emailsTo(t, FRED)).toEqual([]);

    await approve(t, id, "finance", DAN);
    await add(FRED, "Looks fine");
    expect((await notificationsFor(t, DAN)).map((n) => n.title)).toContain("New comment");
    expect(await emailsTo(t, EVA)).toContain("New comment on the Finance form for [TEST] SAF27");

    const thread = (await asUser(t, ADMIN).query(api.eventRequestComments.list, { id, form: "finance" }))!;
    expect(thread.map((c) => [c.authorName, c.body, c.isMine])).toEqual([
      [EVA, "Is the venue quote OK?", false],
      [FRED, "Looks fine", false],
    ]);
    expect(await asUser(t, OLLIE).query(api.eventRequestComments.list, { id, form: "finance" })).toBeNull();
    expect(await asUser(t, LEE).query(api.eventRequestComments.list, { id, form: "finance" })).toBeNull();

    expect(await asUser(t, EVA).query(api.eventRequestComments.unreadCounts, { ids: [id] })).toEqual({
      [id]: { finance: 1 },
    });
    await asUser(t, EVA).mutation(api.eventRequestComments.markRead, { id, form: "finance" });
    await asUser(t, EVA).mutation(api.eventRequestComments.markRead, { id, form: "finance" });
    expect(await asUser(t, EVA).query(api.eventRequestComments.unreadCounts, { ids: [id] })).toEqual({});
    expect(await asUser(t, LEE).query(api.eventRequestComments.unreadCounts, { ids: [id] })).toEqual({});
    // Staff outside the thread can read it, but it doesn't count as unread for them.
    expect(await asUser(t, MARY).query(api.eventRequestComments.list, { id, form: "finance" })).toHaveLength(2);
    expect(await asUser(t, MARY).query(api.eventRequestComments.unreadCounts, { ids: [id] })).toEqual({});
    await t.run((ctx) => ctx.db.delete("eventRequests", id));
    expect(await asUser(t, EVA).query(api.eventRequestComments.unreadCounts, { ids: [id] })).toEqual({});
  });

  test("opening the event clears its notifications", async () => {
    const t = await setup();
    const id = await create(t);
    await submitMarketing(t, id);
    expect((await notificationsFor(t, MIKE)).every((n) => !n.read)).toBe(true);
    await asUser(t, MIKE).mutation(api.notifications.markReadForEventRequest, { eventRequestId: id });
    expect((await notificationsFor(t, MIKE)).every((n) => n.read)).toBe(true);
    expect(
      await t.mutation(api.notifications.markReadForEventRequest, { eventRequestId: id })
    ).toBeNull();
  });
});

describe("the forms", () => {
  test("are sent to signed-in staff", async () => {
    const t = await setup();
    const forms = await asUser(t, EVA).query(api.eventRequestForm.fields, {});
    expect(forms!.event.map((f) => f.key)).toContain("registrationGoal");
    expect(forms!.marketing.map((f) => f.key)).toContain("printed_posters");
    expect(await t.query(api.eventRequestForm.fields, {})).toBeNull();
  });
});


describe("reminding someone to fill in a form", () => {
  const remind = (t: T, id: Id<"eventRequests">, email: string, form: "marketing" | "risk" = "marketing") =>
    asUser(t, email).mutation(api.eventSubForms.remind, { id, form });

  test("a reviewer chases the requester, once a day, until it's submitted", async () => {
    const t = await setup();
    const id = await create(t);
    // Not the requester, who'd only be reminding themselves, nor anyone who can't see it.
    expect((await get(t, id)).forms.marketing.can.remind).toBe(false);
    expect((await get(t, id, MARY)).forms.marketing.can.remind).toBe(true);
    await expect(remind(t, id, OLLIE)).rejects.toThrow(/Only reviewers of event forms/);

    await remind(t, id, CORA);
    expect(await emailsTo(t, EVA)).toContain(
      "Reminder: the Marketing form for [TEST] SAF27 isn't submitted yet"
    );
    const reminder = (await notificationsFor(t, EVA)).find((n) => n.title === "Reminder");
    expect(reminder?.body).toMatch(/is waiting on the Marketing form for \[TEST\] SAF27, and the event is in 40 days\.$/);
    expect((await get(t, id, MARY)).forms.marketing).toMatchObject({
      nudgedBy: CORA,
      nudgedByName: expect.any(String),
      nudgedAt: expect.any(Number),
    });
    await expect(remind(t, id, MARY)).rejects.toThrow(/in the last day/);

    const sent = (await get(t, id, MARY)).forms.marketing.nudgedAt!;
    vi.setSystemTime(sent + DAY + 1000);
    await remind(t, id, MARY);
    await submitMarketing(t, id);
    expect((await get(t, id, MARY)).forms.marketing.can.remind).toBe(false);
    await expect(remind(t, id, MARY)).rejects.toThrow(/isn't waiting to be filled in/);
  });

  test("a form sent back reminds whoever submitted it of the changes", async () => {
    const t = await setup();
    const id = await create(t);
    await submitRisk(t, id, risks(), ELLA);
    await asUser(t, CORA).mutation(api.eventSubForms.requestChanges, {
      id,
      form: "risk",
      reason: "Add crowd control",
    });
    await remind(t, id, MARY, "risk");
    // It goes to the requester and whoever submitted it, leaving out whoever sends it.
    expect((await get(t, id, MARY)).forms.risk.nudgeNames).toHaveLength(2);
    expect((await get(t, id, ELLA)).forms.risk.nudgeNames).toEqual([EVA]);
    const subject = "Reminder: the Risk form for [TEST] SAF27 is waiting on your changes";
    expect(await emailsTo(t, EVA)).toContain(subject);
    expect(await emailsTo(t, ELLA)).toContain(subject);
    const email = (await emails(t)).find((e) => e.to === ELLA && e.subject === subject);
    expect(email?.body).toContain("The changes asked for:\nAdd crowd control");
  });

  test("not once the event is cancelled", async () => {
    const t = await setup();
    const id = await create(t);
    await asUser(t, EVA).mutation(api.eventRequests.cancel, { id, note: "Moved online" });
    expect((await get(t, id, MARY)).forms.marketing.can.remind).toBe(false);
    await expect(remind(t, id, MARY)).rejects.toThrow(/isn't waiting to be filled in/);
  });
});
