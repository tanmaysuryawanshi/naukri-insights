// Records the user's consent. Nothing on Naukri is read before this.
(async function () {
  "use strict";

  const { CONSENT_KEY } = globalThis.__niCore;
  const button = document.getElementById("agree");

  function showOn() {
    button.disabled = true;
    button.textContent = "Turned on";
    document.getElementById("status").textContent = "Reload any open Naukri tabs to see the panels.";
  }

  button.addEventListener("click", async () => {
    await chrome.storage.local.set({ [CONSENT_KEY]: true });
    showOn();
  });

  if ((await chrome.storage.local.get(CONSENT_KEY))[CONSENT_KEY] === true) showOn();
})();
