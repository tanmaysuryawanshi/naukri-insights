// Asks for consent once, then shows one switch per feature. The content script
// reacts to the stored values; nothing on Naukri is read before consent.
(async function () {
  "use strict";

  const core = globalThis.__niCore;
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.CONSENT_KEY]);
  if (stored[core.CONSENT_KEY] !== true) {
    await agreed();
  }
  const settings = core.readSettings(stored[core.SETTINGS_KEY]);

  for (const { key, title, detail } of core.FEATURES) {
    const text = document.createElement("span");
    text.className = "text";
    const note = document.createElement("small");
    note.textContent = detail;
    text.append(title, note);

    const box = document.createElement("input");
    box.type = "checkbox";
    box.setAttribute("role", "switch");
    box.id = key;
    box.checked = settings[key];
    box.addEventListener("change", () => {
      settings[key] = box.checked;
      chrome.storage.local.set({ [core.SETTINGS_KEY]: settings });
    });

    const row = document.createElement("label");
    row.append(text, box);
    document.getElementById("list").append(row);
  }

  // Shows the consent text and resolves once the user has agreed.
  function agreed() {
    const consent = document.getElementById("consent");
    consent.hidden = false;
    return new Promise((resolve) => {
      document.getElementById("agree").addEventListener("click", async () => {
        await chrome.storage.local.set({ [core.CONSENT_KEY]: true });
        consent.hidden = true;
        resolve();
      });
    });
  }
})();
