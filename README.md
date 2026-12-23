# Job Insights for Naukri

Shows data Naukri already sends to your browser. Not affiliated with Naukri. See [SPEC.md](SPEC.md).

- Job page: exact applicant and view counts.
- Profile performance page: every searched skill, with filter and sort.
- Company page: ratings for every job role, and the posting date on each job card.

Click the toolbar icon to switch each of these on or off. In Edge, pin it first from the **Extensions** menu.

## Load in Edge
1. Open `edge://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this folder.
3. Click the extension icon, then **Agree and turn on**.
4. Reload any open Naukri tabs.

In Chrome, use `chrome://extensions`. After changing the code, click the reload icon on the extension, then reload the Naukri tab.

## Test
```powershell
node --test test/core.test.js
```
```powershell
node test/e2e.js
```
The second test runs the extension in a throwaway headless Edge against made-up local pages. It needs `openssl` (included with Git for Windows; set `OPENSSL_PATH` if it is not found).

## Before publishing
Follow the checklist in [store/listing.md](store/listing.md). Build the upload ZIP with:
```powershell
node scripts/package.js
```
