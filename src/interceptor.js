// Runs in the page's own world. It only watches requests the page already makes;
// it never sends any of its own.
(function () {
  "use strict";

  const SOURCE = "naukri-insights";
  const WANTED = [
    /^\/jobapi\/v\d+\/job\/\d+$/,
    /\/search-impressions$/,
    /^\/companyapi\/v\d+\/company-group-data\/(desktop\/)?\d+$/,
    /^\/jobapi\/v\d+\/search$/,
  ];

  function wanted(url) {
    try {
      const parsed = new URL(url, location.href);
      if (parsed.hostname !== "www.naukri.com" || !WANTED.some((p) => p.test(parsed.pathname))) return null;
      // Of all job searches, only a company's own job list is read.
      if (parsed.pathname.endsWith("/search") && parsed.searchParams.get("searchType") !== "groupidsearch") return null;
      return parsed.href;
    } catch {
      return null;
    }
  }

  // Forward only the fields the panels show; names and email addresses stay behind.
  function pick(path, body) {
    if (path.endsWith("/search-impressions")) return { searchKeyWords: body?.searchKeyWords };
    if (path.startsWith("/companyapi/")) {
      const roles = body?.sections?.jobProfileWiseReviews?.data;
      return {
        roles: Array.isArray(roles)
          ? roles.map((r) => ({ name: r?.name, rating: r?.rating, reviewsCount: r?.reviewsCount }))
          : null,
      };
    }
    if (path.endsWith("/search")) {
      const jobs = body?.jobDetails;
      return {
        jobs: Array.isArray(jobs) ? jobs.map((j) => ({ jobId: j?.jobId, createdDate: j?.createdDate })) : null,
      };
    }
    const details = body?.jobDetails;
    return { jobDetails: details && { applyCount: details.applyCount, viewCount: details.viewCount } };
  }

  let consent = null; // unknown until the content script has checked
  const waiting = [];

  function whenAllowed(task) {
    if (consent === true) task();
    else if (consent === null) waiting.push(task);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== SOURCE) return;
    if (typeof event.data.consent !== "boolean") return;
    consent = event.data.consent;
    for (const task of waiting.splice(0)) whenAllowed(task);
  });

  function publish(url, body) {
    window.postMessage({ source: SOURCE, url, body: pick(new URL(url).pathname, body) }, location.origin);
  }

  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const response = originalFetch.call(this, input, init);
    const url = input && typeof input === "object" && "url" in input ? input.url : String(input);
    const hit = wanted(url);
    if (hit) {
      response
        .then((r) => {
          if (!r.ok) return;
          const copy = r.clone(); // taken now, before the page consumes the body
          whenAllowed(() => copy.json().then((body) => publish(hit, body)).catch(() => {}));
        })
        .catch(() => {});
    }
    return response;
  };

  const hits = new WeakMap();
  const { open, send } = XMLHttpRequest.prototype;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    hits.set(this, wanted(String(url)));
    return open.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    const hit = hits.get(this);
    if (hit) {
      this.addEventListener(
        "load",
        () => {
          if (this.status !== 200) return;
          whenAllowed(() => {
            try {
              publish(hit, this.responseType === "json" ? this.response : JSON.parse(this.responseText));
            } catch {
              // Not JSON, or a response type we cannot read. Leave the page alone.
            }
          });
        },
        { once: true }
      );
    }
    return send.call(this, body);
  };
})();
