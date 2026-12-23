// Pure logic used by the content script and the tests. Response field names are
// here and in interceptor.js; change both together if Naukri changes its API.
(function (root) {
  "use strict";

  const SOURCE = "naukri-insights";
  const HISTORY_LIMIT = 90;
  const MAX_SKILLS = 1000;

  const SETTINGS_KEY = "settings";
  const FEATURES = [
    { key: "job", title: "Applicants and views", detail: "Job pages" },
    { key: "skills", title: "All searched skills", detail: "Profile performance" },
    { key: "roles", title: "Ratings by job role", detail: "Company overview" },
    { key: "dates", title: "Posting dates", detail: "Company job list" },
    { key: "trends", title: "Change over time", detail: "Saves daily counts on this computer" },
  ];

  // Every feature is on unless it was explicitly switched off.
  function readSettings(stored) {
    return Object.fromEntries(FEATURES.map(({ key }) => [key, stored?.[key] !== false]));
  }

  const JOB_PATH = /^\/jobapi\/v\d+\/job\/(\d+)$/;
  const SKILLS_PATH = /\/profile-performance\/v\d+\/jobseeker\/self\/search-impressions$/;

  const COMPANY_PATH = /^\/companyapi\/v\d+\/company-group-data\/(?:desktop\/)?(\d+)$/;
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

    const company = COMPANY_PATH.exec(parsed.pathname);
    if (company) return { kind: "company", groupId: company[1] };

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

    if (hit.kind === "company") {
      if (!Array.isArray(body.roles)) return null;
      return { kind: "company", groupId: hit.groupId, roles: toRoles(body.roles) };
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

  // Review counts arrive as text such as "7" or "1.2k".
  function reviewNumber(text) {
    const match = /^(\d+(?:\.\d+)?)([kKL]?)$/.exec(text);
    if (!match) return null;
    const scale = { "": 1, k: 1000, K: 1000, L: 100000 }[match[2]];
    return Math.round(Number(match[1]) * scale);
  }

  function toRoles(list) {
    const roles = [];
    for (const item of list.slice(0, MAX_SKILLS)) {
      const reviews = String(item?.reviewsCount);
      const number = reviewNumber(reviews);
      const rating = item?.rating;
      if (typeof item?.name !== "string" || !(rating >= 0 && rating <= 5) || number === null) continue;
      roles.push({ name: item.name.slice(0, 80), rating, reviews, number });
    }
    return roles;
  }

  // Whole calendar days between a timestamp and now.
  function daysSince(time, now) {
    const midnight = (t) => new Date(t).setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((midnight(now) - midnight(time)) / 86400000));
  }

  function localDay(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  // One snapshot per day; a later visit the same day replaces the earlier one.
  function addSnapshot(history, day, values) {
    const kept = (Array.isArray(history) ? history : []).filter((s) => s && s.day !== day);
    kept.push({ ...values, day });
    kept.sort((a, b) => a.day.localeCompare(b.day));
    return kept.slice(-HISTORY_LIMIT);
  }

  function previousSnapshot(history, day) {
    return (Array.isArray(history) ? history : []).filter((s) => s && s.day < day).pop() || null;
  }

  function jobIdFromPath(pathname) {
    const match = /^\/job-listings-.*-(\d{6,20})$/.exec(pathname);
    return match ? match[1] : null;
  }

  function companyIdFromPath(pathname) {
    const match = /-overview-(\d+)$/.exec(pathname);
    return match ? match[1] : null;
  }

  const api = {
    SETTINGS_KEY,
    FEATURES,
    readSettings,
    daysSince,
    companyIdFromPath,
    SOURCE,
    matchEndpoint,
    extract,
    localDay,
    addSnapshot,
    previousSnapshot,
    jobIdFromPath,
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else root.__niCore = api;
})(globalThis);
