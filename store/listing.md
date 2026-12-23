# Chrome Web Store listing

## Store listing tab
**Name:** Job Insights for Naukri (from the manifest)

**Summary:** from the manifest description.

**Description:**

Job Insights shows details that Naukri pages load but do not fully display.

- Job pages: applicant and view counts as reported by Naukri.
- Profile performance: the full list of skills recruiters searched you for, with counts, filter and sort.
- Company overview: ratings by job role, with review counts (AmbitionBox reviews).
- Company job list: the posting date of each job.

Each feature can be switched on or off from the toolbar icon. The extension makes no requests of its own, saves none of
the information it shows and sends nothing anywhere. It reads nothing until you click its toolbar icon and agree.

This extension is independent. It is not made, endorsed or supported by Naukri or Info Edge.

**Language:** English. **Category:** pick the closest productivity or workflow category.

## Privacy practices tab
**Single purpose:** Show job seekers additional details, already loaded by Naukri pages, on those same pages.

**Why `storage`:** Saves the user's consent and on/off switches.

**Why access to `www.naukri.com`:** Reads specific responses the Naukri page already loads and adds the panels to that
page. It runs on no other site. A page-world script is needed because extensions have no other suitable way to read
response bodies without the much broader `debugger` permission.

**Remote code:** No.

**Data usage:** tick **Website content** (read and shown on the device, never sent). Tick the three certifications about
not selling data, not using it for unrelated purposes and not using it for creditworthiness.

**Privacy policy URL:** the public address of `docs/privacy.html`.

## Before submitting
- [ ] Put your contact email in `docs/privacy.html` and host the page publicly.
- [ ] Take 1 to 5 screenshots, 1280x800 or 640x400. Hide your name, photo, employer and personal numbers.
- [ ] Turn on 2-Step Verification and register the developer account (one-time fee).
- [ ] Decide about Naukri's terms, which restrict data extraction. Written permission is the safe route.
- [ ] Run `node scripts/package.js` and upload the ZIP from `dist/`.
