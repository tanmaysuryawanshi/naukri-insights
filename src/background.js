// Opens the consent page after installing or updating, until the user agrees.
chrome.runtime.onInstalled.addListener(async () => {
  const { consent } = await chrome.storage.local.get("consent");
  if (consent !== true) chrome.tabs.create({ url: chrome.runtime.getURL("src/welcome.html") });
});
