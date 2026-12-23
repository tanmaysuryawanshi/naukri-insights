// Builds the two panels. All page-derived text goes in through textContent.
(function (root) {
  "use strict";

  const CSS = `
    :host { display: block; margin: 0 0 16px; }
    :host([data-floating]) { position: fixed; right: 16px; bottom: 16px; width: 360px; z-index: 2147483000; }
    .card { background: #fff; border-radius: 20px; padding: 20px 24px; color: #121224;
      box-shadow: 0 6px 12px rgba(30, 10, 58, .04); font: 14px/1.45 Satoshi, "Segoe UI", sans-serif; }
    :host([data-floating]) .card { box-shadow: 0 8px 28px rgba(30, 10, 58, .18); }
    header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
    h2 { margin: 0; font-size: 16px; font-weight: 700; }
    .note, footer { color: #717b9e; font-size: 12px; }
    .stats { display: flex; gap: 40px; margin-top: 12px; }
    .value { font-size: 28px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .value.missing { font-size: 16px; font-weight: 500; color: #717b9e; line-height: 40px; }
    .label { color: #474d6a; }
    .tools { display: flex; gap: 8px; margin: 14px 0 6px; }
    input, select { font: inherit; color: inherit; background: #fff; border: 1px solid #dadde7;
      border-radius: 8px; padding: 6px 10px; }
    input { flex: 1; min-width: 0; }
    input:focus-visible, select:focus-visible { outline: 2px solid #275df5; outline-offset: 1px; }
    .scroll { max-height: 320px; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    th { position: sticky; top: 0; background: #fff; text-align: left; font-weight: 500; color: #717b9e; font-size: 12px; }
    th, td { padding: 6px 0; border-bottom: 1px solid #eef0f6; }
    th + th, td + td { text-align: right; width: 64px; padding-left: 8px; }
    footer { margin-top: 12px; }
  `;

  const number = new Intl.NumberFormat("en-IN");
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }

  function frame(id, title, note, body, seenAt) {
    const host = document.createElement("div");
    host.id = id;
    const shadow = host.attachShadow({ mode: "open" });
    const time = new Date(seenAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    shadow.append(
      el("style", { textContent: CSS }),
      el(
        "section",
        { className: "card" },
        el("header", {}, el("h2", { textContent: title }), el("span", { className: "note", textContent: note })),
        ...body,
        el("footer", { textContent: `Added by the Job Insights extension, not by Naukri. Data seen ${time}.` })
      )
    );
    return host;
  }

  function stat(label, value) {
    const missing = value === null;
    return el(
      "div",
      {},
      el("div", { className: missing ? "value missing" : "value", textContent: missing ? "Unavailable" : number.format(value) }),
      el("div", { className: "label", textContent: label })
    );
  }

  function jobPanel({ data, seenAt }) {
    const stats = el("div", { className: "stats" }, stat("Applicants", data.applicants), stat("Views", data.views));
    return frame("ni-job-panel", "Job insights", "", [stats], seenAt);
  }

  // A filterable, sortable table. The first sort in the list is the default.
  function list({ label, items, sorts, headings, row, empty }) {
    const filter = el("input", { type: "search", placeholder: label });
    filter.setAttribute("aria-label", label);
    const sort = el("select", {}, ...sorts.map(([text], i) => el("option", { value: String(i), textContent: text })));
    sort.setAttribute("aria-label", "Sort");
    const rows = el("tbody", {});

    function draw() {
      const query = filter.value.trim().toLowerCase();
      const found = items.filter((item) => row.name(item).toLowerCase().includes(query)).sort(sorts[sort.value][1]);
      rows.replaceChildren(...found.map((item) => el("tr", {}, ...row.cells(item))));
      if (!found.length) {
        const message = items.length ? "Nothing matches that filter." : empty;
        rows.append(el("tr", {}, el("td", { colSpan: headings.length, textContent: message })));
      }
    }
    filter.addEventListener("input", draw);
    sort.addEventListener("change", draw);
    draw();

    const head = el("tr", {}, ...headings.map((text) => el("th", { textContent: text })));
    return [
      el("div", { className: "tools" }, filter, sort),
      el("div", { className: "scroll" }, el("table", {}, el("thead", {}, head), rows)),
    ];
  }

  const byName = (a, b) => a.localeCompare(b);

  function skillsPanel({ data, seenAt }) {
    const body = list({
      label: "Filter skills",
      items: [...data.skills],
      sorts: [
        ["Most searched", (a, b) => b[1] - a[1] || byName(a[0], b[0])],
        ["A to Z", (a, b) => byName(a[0], b[0])],
      ],
      headings: ["Skill", "Searches"],
      row: {
        name: ([name]) => name,
        cells: ([name, n]) => [el("td", { textContent: name }), el("td", { textContent: number.format(n) })],
      },
      empty: "Naukri returned no skills for this period.",
    });
    const note = `${number.format(data.skills.length)} skills, last ${data.days} days`;
    return frame("ni-skills-panel", "All searched skills", note, body, seenAt);
  }

  function rolesPanel({ data, seenAt }) {
    const body = list({
      label: "Filter roles",
      items: [...data.roles],
      sorts: [
        ["Most reviews", (a, b) => b.number - a.number || byName(a.name, b.name)],
        ["Highest rated", (a, b) => b.rating - a.rating || b.number - a.number],
        ["Lowest rated", (a, b) => a.rating - b.rating || b.number - a.number],
        ["A to Z", (a, b) => byName(a.name, b.name)],
      ],
      headings: ["Role", "Rating", "Reviews"],
      row: {
        name: (role) => role.name,
        cells: (role) => [
          el("td", { textContent: role.name }),
          el("td", { textContent: role.rating.toFixed(1) }),
          el("td", { textContent: role.reviews }),
        ],
      },
      empty: "Naukri returned no role ratings.",
    });
    const note = `${number.format(data.roles.length)} roles, AmbitionBox reviews`;
    return frame("ni-roles-panel", "Ratings by job role", note, body, seenAt);
  }

  function postedLine(jobId, time, days) {
    const date = new Date(time).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    const age = days === 0 ? "today" : days === 1 ? "1 day ago" : `${number.format(days)} days ago`;
    const node = el("div", { textContent: `Posted ${date}, ${age} (Job Insights extension)` });
    node.dataset.niPosted = jobId;
    node.style.cssText = "margin-top:8px;font-size:12px;font-weight:500;color:#474d6a";
    return node;
  }

  root.__niPanel = { jobPanel, skillsPanel, rolesPanel, postedLine };
})(globalThis);
