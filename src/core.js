// Pure logic used by the content script and the tests. Response field names are
// here and in interceptor.js; change both together if Naukri changes its API.
(function (root) {
  "use strict";

  const SOURCE = "naukri-insights";
  const HISTORY_LIMIT = 90;
  const MAX_SKILLS = 1000;

  const JOB_PATH = /^\/jobapi\/v\d+\/job\/(\d+)$/;
  const SKILLS_PATH = /\/profile-performance\/v\d+\/jobseeker\/self\/search-impressions$/;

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

  const api = {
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
