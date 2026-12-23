// Receives counts from the page world and keeps the right panel attached while Naukri's single-page app changes the screen.
(function () {
  "use strict";

  const core = globalThis.__niCore;
  const { jobPanel, skillsPanel, rolesPanel, postedLine } = globalThis.__niPanel;
  const FLOAT_AFTER_MS = 2500;

  const jobs = new Map(); // jobId -> view model
  let skills = null; // view model for the most recent period
  const companies = new Map(); // groupId -> view model
  const postedAt = new Map(); // jobId -> timestamp, filled from company job lists
  let shown = null; // { model, node }
  let settings = null; // nothing is drawn until the switches are known

  const settingsReady = chrome.storage.local
    .get(core.SETTINGS_KEY)
    .catch(() => ({}))
    .then((stored) => {
      settings = core.readSettings(stored[core.SETTINGS_KEY]);
    });

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    if (event.data?.source !== core.SOURCE) return;
    // The page can post anything, so the URL and every field are checked again.
    const data = core.extract(core.matchEndpoint(event.data.url, location.href), event.data.body);
    if (!data) return;

    if (data.kind === "postings") {
      for (const [jobId, time] of data.jobs) postedAt.set(jobId, time);
      return sync();
    }
    if (data.kind === "company") {
      if (data.roles.length) companies.set(data.groupId, { data, seenAt: Date.now() });
      return sync();
    }

    const model = { data, seenAt: Date.now() };
    if (data.kind === "job") jobs.set(data.jobId, model);
    else skills = model;
    sync();
    setTimeout(sync, FLOAT_AFTER_MS + 100);
  });

  function remove() {
    shown?.node.remove();
    shown = null;
  }

  function target() {
    const jobId = core.jobIdFromPath(location.pathname);
    if (jobId && settings.job) return { model: jobs.get(jobId), build: jobPanel, anchor: "#job_header" };
    const groupId = core.companyIdFromPath(location.pathname);
    if (groupId && settings.roles && new URLSearchParams(location.search).get("tab") !== "jobs") {
      return { model: companies.get(groupId), build: rolesPanel, anchor: "#jobProfileWiseReviews" };
    }
    if (location.pathname === "/mnjuser/performance" && settings.skills) {
      return { model: skills, build: skillsPanel, anchor: ".search-appearances-card" };
    }
    return {};
  }

  // React reuses cards between pages, so each line remembers which job it is for.
  function dateCards() {
    if (!settings.dates) {
      for (const line of document.querySelectorAll("[data-ni-posted]")) line.remove();
      return;
    }
    if (!postedAt.size) return;
    for (const card of document.querySelectorAll("article.jobTuple[data-job-id]")) {
      const jobId = card.getAttribute("data-job-id");
      const line = card.querySelector("[data-ni-posted]");
      if (line?.dataset.niPosted === jobId) continue;
      line?.remove();
      const time = postedAt.get(jobId);
      if (time) card.append(postedLine(jobId, time, core.daysSince(time, Date.now())));
    }
  }

  function sync() {
    if (!settings) return;
    dateCards();
    const { model, build, anchor } = target();
    if (!model || !document.body) return remove();

    if (shown?.model !== model) {
      remove();
      shown = { model, node: build(model) };
    }

    const { node } = shown;
    const spot = document.querySelector(anchor);
    if (spot) {
      node.removeAttribute("data-floating");
      if (spot.nextElementSibling !== node) spot.after(node);
    } else if (Date.now() - model.seenAt >= FLOAT_AFTER_MS) {
      // Naukri changed its layout: show the panel in a corner instead.
      node.setAttribute("data-floating", "");
      if (node.parentElement !== document.body) document.body.append(node);
    }
  }

  settingsReady.then(sync);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[core.SETTINGS_KEY]) return;
    settings = core.readSettings(changes[core.SETTINGS_KEY].newValue);
    remove();
    sync();
  });

  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      sync();
    }, 50);
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-job-id"] });
})();
