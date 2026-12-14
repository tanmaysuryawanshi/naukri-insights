# Naukri Insights extension: one-page spec
*Working title · 14 December 2026 · Chrome and Edge (Manifest V3)*

## Problem
Naukri's own API responses hold more than its pages show: applicant and view counts on a job, and search counts for many more than the top 5 profile skills. Job seekers cannot see this without reading the Network tab. The extension shows it on the page.

**Users:** job seekers. Free, no account, no server.

## MVP features
1. **Job insights:** exact applicant and view counts in a small panel on the job page.
2. **All searched skills:** every skill and its search count, sortable and filterable, on the profile performance page.
3. **Trends:** save both of the above locally, one snapshot per day, and show the change since earlier visits. Data is recorded only when you open the page.

**Quality bar**
- Speed: no extra network requests; panel drawn within 100 ms of the response arriving; no UI framework unless it proves necessary.
- Design: matches Naukri's spacing and type, one accent colour, no gradients, emojis or decorative animation.

## Added after the MVP (14 December 2026)
- **Posting dates** on a company's job cards, instead of only "30+ Days Ago".
- **Ratings by job role** on the company overview, with review counts. Nothing from company pages is saved.

## Out of scope
- Applicant counts on search result cards (needs a request per job: slower and easier to block). First candidate for version 2.
- Auto-apply, bulk actions, scraping or exporting job data.
- Background polling, notifications, accounts, cloud sync, analytics, payments.
- Recruiter pages, mobile browsers, Firefox, other job sites.

## Chrome APIs and permissions
| Need | Choice |
|---|---|
| Read the responses the page already fetches | Content script with `world: "MAIN"` at `document_start`, wrapping `fetch` and `XMLHttpRequest` for listed endpoints only |
| Pass data to the extension and draw the panel | `window.postMessage` to an isolated content script; UI inside a Shadow DOM |
| Save trends | `chrome.storage.local`, permission `storage` |
| Site access | Content script `matches: ["https://www.naukri.com/*"]` |

Not requested: `webRequest` (cannot read response bodies), `debugger`, `tabs`, `cookies`, `<all_urls>`. No background service worker is expected.

## Risks
| Risk | Response |
|---|---|
| Naukri's terms may forbid this, or the data may belong to a paid feature | Read the terms and check what paid plans sell **before** publishing |
| Endpoints or field names change | Keep them in one file; show "data unavailable", never a wrong number |
| Store rejection over the Naukri name | Use our own name, state "not affiliated with Naukri" |
| Page-world script can see sensitive requests | Read listed endpoints only; never store tokens or personal details |
| Spoofed messages from the page | Validate every field; insert as text, never HTML |
| Store review needs a privacy policy | Publish one saying data stays on the device; offer "clear data" |
| Naukri shows "100+" on purpose, so it may hide or remove the exact count | Show "unavailable" if it goes; label counts as reported by Naukri, with the time seen |
| Responses also hold names and email addresses (job descriptions, reviews) | Read and save only the count fields |

## Confirmed data (checked logged in, 14 December 2026)
| Page | Call | Fields to read | Page shows today |
|---|---|---|---|
| Job | `GET /jobapi/v4/job/{jobId}` | `jobDetails.applyCount`, `jobDetails.viewCount` | Applicants "100+" (response: 806; views 2,466) |
| Profile performance | `GET /cloudgateway-apply/profile-performance/v0/jobseeker/self/search-impressions?days=7` | `searchKeyWords` (skill → count) | Top 5 of well over 100 |
| Company overview | `GET /companyapi/v1/company-group-data/desktop/{groupId}` | `sections.jobProfileWiseReviews.data` | 4 roles of 188 (Sapient) |
| Company jobs | `GET /jobapi/v3/search?searchType=groupidsearch` | `jobDetails[].createdDate` | "30+ Days Ago" |

The first search results checked had no applicant count, so counts on cards stay out of scope. Not yet checked: logged-out visitors, and periods other than 7 days.
