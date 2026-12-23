const test = require("node:test");
const assert = require("node:assert");
const core = require("../src/core.js");

const BASE = "https://www.naukri.com/";

test("matches only the two endpoints on www.naukri.com", () => {
  assert.deepStrictEqual(core.matchEndpoint("/jobapi/v4/job/121226016194?microsite=y", BASE), {
    kind: "job",
    jobId: "121226016194",
  });
  assert.deepStrictEqual(
    core.matchEndpoint("/cloudgateway-apply/profile-performance/v0/jobseeker/self/search-impressions?days=30", BASE),
    { kind: "skills", days: 30 }
  );
  assert.strictEqual(core.matchEndpoint("/jobapi/v3/job/121226016194/matchscore", BASE), null);
  assert.strictEqual(core.matchEndpoint("/jobapi/v3/search?keyword=x", BASE), null);
  assert.deepStrictEqual(core.matchEndpoint("/jobapi/v3/search?groupId=1&searchType=groupidsearch", BASE), { kind: "postings" });
  assert.deepStrictEqual(core.matchEndpoint("/companyapi/v1/company-group-data/desktop/6854773", BASE), {
    kind: "company",
    groupId: "6854773",
  });
  assert.strictEqual(core.matchEndpoint("https://evil.example/jobapi/v4/job/1", BASE), null);
});

test("keeps only the counts from a job response", () => {
  const body = { jobDetails: { applyCount: 806, viewCount: 2466, description: "mail a@b.com" } };
  assert.deepStrictEqual(core.extract({ kind: "job", jobId: "1" }, body), {
    kind: "job",
    jobId: "1",
    applicants: 806,
    views: 2466,
  });
});

test("reports a missing or odd count as null, never a wrong number", () => {
  const data = core.extract({ kind: "job", jobId: "1" }, { jobDetails: { applyCount: "100+" } });
  assert.strictEqual(data.applicants, null);
  assert.strictEqual(data.views, null);
  assert.strictEqual(core.extract({ kind: "job", jobId: "1" }, { error: "x" }), null);
});

test("sorts skills and drops bad entries", () => {
  const body = { searchKeyWords: { Aws: 13, Angular: 18, Bad: "many", Neg: -1 } };
  assert.deepStrictEqual(core.extract({ kind: "skills", days: 7 }, body).skills, [
    ["Angular", 18],
    ["Aws", 13],
  ]);
});

test("rejects messages for unknown URLs or with odd fields", () => {
  assert.strictEqual(core.extract(core.matchEndpoint("/other", BASE), {}), null);
  const skills = core.extract({ kind: "skills", days: 7 }, { searchKeyWords: { a: 1, b: {} } }).skills;
  assert.deepStrictEqual(skills, [["a", 1]]);
});

test("keeps one snapshot per day and finds the previous one", () => {
  let history = core.addSnapshot(undefined, "2026-12-12", { applicants: 1 });
  history = core.addSnapshot(history, "2026-12-14", { applicants: 5 });
  history = core.addSnapshot(history, "2026-12-14", { applicants: 7 });
  assert.strictEqual(history.length, 2);
  assert.strictEqual(core.previousSnapshot(history, "2026-12-14").applicants, 1);
  assert.strictEqual(core.previousSnapshot(history, "2026-12-12"), null);
});

test("reads the job id from a job page path", () => {
  assert.strictEqual(core.jobIdFromPath("/job-listings-net-developer-pune-4-to-8-years-121226016194"), "121226016194");
  assert.strictEqual(core.jobIdFromPath("/dot-net-developer-jobs"), null);
});

test("keeps valid role ratings and reads review counts like 1.2k", () => {
  const roles = [
    { name: "A", rating: 4.9, reviewsCount: "7" },
    { name: "B", rating: 3, reviewsCount: "1.2k" },
    { name: "C", rating: 9, reviewsCount: "1" },
    { name: "D", rating: 2, reviewsCount: "many" },
  ];
  const data = core.extract({ kind: "company", groupId: "1" }, { roles });
  assert.deepStrictEqual(data.roles.map((r) => [r.name, r.number]), [["A", 7], ["B", 1200]]);
});

test("reads posting dates and counts calendar days", () => {
  const data = core.extract({ kind: "postings" }, { jobs: [{ jobId: "271126502412", createdDate: 1000 }, { jobId: "x", createdDate: 1 }] });
  assert.deepStrictEqual(data.jobs, [["271126502412", 1000]]);
  assert.strictEqual(core.daysSince(new Date(2026, 7, 14, 23), new Date(2026, 11, 14, 1)), 122);
  assert.strictEqual(core.companyIdFromPath("/sapient-publicissapient-overview-6854773"), "6854773");
});

test("features are on unless switched off", () => {
  const all = { job: true, skills: true, roles: true, dates: true, trends: true };
  assert.deepStrictEqual(core.readSettings(undefined), all);
  assert.deepStrictEqual(core.readSettings({ job: false, other: false }), { ...all, job: false });
});
