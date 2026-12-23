// Pure logic used by the content script and the tests. Response field names are
// here and in interceptor.js; change both together if Naukri changes its API.
(function (root) {
  "use strict";

  const SOURCE = "naukri-insights";
  const MAX_SKILLS = 1000;

  const SETTINGS_KEY = "settings";
  const CONSENT_KEY = "consent";
  const FEATURES = [
    { key: "job", title: "Applicants and views", detail: "Job pages" },
    { key: "skills", title: "All searched skills", detail: "Profile performance" },
    { key: "dates", title: "Posting dates", detail: "Company job list" },
  ];

  // Every feature is on unless it was explicitly switched off.
  function readSettings(stored) {
    return Object.fromEntries(FEATURES.map(({ key }) => [key, stored?.[key] !== false]));
  }

  const JOB_PATH = /^\/jobapi\/v\d+\/job\/(\d+)$/;
  const SKILLS_PATH = /\/profile-performance\/v\d+\/jobseeker\/self\/search-impressions$/;

  const SEARCH_PATH = /^\/jobapi\/v\d+\/search$/;

  function matchEndpoint(url, base) {
    let parsed;
    try {
      parsed = new URL(url, base);
    } catch {
      return null;
    }
    if (parsed.hostname !== "www.naukri.com") return null;

    const job = JOB_PATH.exec(parsed.pathname);
    if (job) return { kind: "job", jobId: job[1] };

    if (SEARCH_PATH.test(parsed.pathname) && parsed.searchParams.get("searchType") === "groupidsearch") {
      return { kind: "postings" };
    }

    if (SKILLS_PATH.test(parsed.pathname)) {
      const days = Number(parsed.searchParams.get("days"));
      return { kind: "skills", days: Number.isInteger(days) && days > 0 ? days : 7 };
    }
    return null;
  }

  const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

  // Turn a raw response into the only fields we keep. Returns null if unusable.
  function extract(hit, body) {
    if (!hit || !body || typeof body !== "object") return null;

    if (hit.kind === "job") {
      const details = body.jobDetails;
      if (!details || typeof details !== "object") return null;
      return {
        kind: "job",
        jobId: hit.jobId,
        applicants: count(details.applyCount),
        views: count(details.viewCount),
      };
    }

    if (hit.kind === "postings") {
      if (!Array.isArray(body.jobs)) return null;
      const jobs = body.jobs
        .filter((j) => j && /^\d{6,20}$/.test(j.jobId) && Number.isInteger(j.createdDate) && j.createdDate > 0)
        .map((j) => [j.jobId, j.createdDate]);
      return { kind: "postings", jobs };
    }

    const keywords = body.searchKeyWords;
    if (!keywords || typeof keywords !== "object") return null;
    return { kind: "skills", days: hit.days, skills: toSkills(Object.entries(keywords)) };
  }

  function toSkills(entries) {
    return entries
      .filter((e) => Array.isArray(e) && typeof e[0] === "string" && count(e[1]) !== null)
      .slice(0, MAX_SKILLS)
      .map(([name, n]) => [name.slice(0, 80), n])
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  // Whole calendar days between a timestamp and now.
  function daysSince(time, now) {
    const midnight = (t) => new Date(t).setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((midnight(now) - midnight(time)) / 86400000));
  }

  function jobIdFromPath(pathname) {
    const match = /^\/job-listings-.*-(\d{6,20})$/.exec(pathname);
    return match ? match[1] : null;
  }

  const api = {
    SETTINGS_KEY,
    CONSENT_KEY,
    FEATURES,
    readSettings,
    daysSince,
    SOURCE,
    matchEndpoint,
    extract,
    jobIdFromPath,
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else root.__niCore = api;
})(globalThis);
