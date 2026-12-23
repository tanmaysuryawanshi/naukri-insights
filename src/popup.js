// One switch per feature. The content script reacts to the stored value.
(async function () {
  "use strict";

  const core = globalThis.__niCore;
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.CONSENT_KEY]);
  if (stored[core.CONSENT_KEY] !== true) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "setup";
    button.textContent = "Review and turn on";
    button.addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("src/welcome.html") }));
    document.getElementById("list").append(button);
    return;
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
})();
