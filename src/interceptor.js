// Runs in the page's own world. It only watches requests the page already makes;
// it never sends any of its own.
(function () {
  "use strict";

  const SOURCE = "naukri-insights";
  const WANTED = /^\/jobapi\/v\d+\/job\/\d+$|\/search-impressions$/;

  function wanted(url) {
    try {
      const parsed = new URL(url, location.href);
      return parsed.hostname === "www.naukri.com" && WANTED.test(parsed.pathname) ? parsed.href : null;
    } catch {
      return null;
    }
  }

  // Forward only the count fields; names and email addresses stay behind.
  function publish(url, body) {
    const details = body?.jobDetails;
    const picked = details
      ? { jobDetails: { applyCount: details.applyCount, viewCount: details.viewCount } }
      : { searchKeyWords: body?.searchKeyWords };
    window.postMessage({ source: SOURCE, url, body: picked }, location.origin);
  }

  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const response = originalFetch.call(this, input, init);
    const url = input && typeof input === "object" && "url" in input ? input.url : String(input);
    const hit = wanted(url);
    if (hit) {
      response
        .then((r) => (r.ok ? r.clone().json().then((body) => publish(hit, body)) : null))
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
          try {
            publish(hit, this.responseType === "json" ? this.response : JSON.parse(this.responseText));
          } catch {
            // Not JSON, or a response type we cannot read. Leave the page alone.
          }
        },
        { once: true }
      );
    }
    return send.call(this, body);
  };
})();
