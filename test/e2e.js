// Loads the real extension into a throwaway headless Edge profile and serves
// made-up Naukri pages locally. No request ever reaches naukri.com.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const https = require("node:https");
const assert = require("node:assert");
const { spawn, execFileSync } = require("node:child_process");

const EDGE = process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const OPENSSL = process.env.OPENSSL_PATH || "openssl";
const PORT = 8443;
const EXTENSION = path.resolve(__dirname, "..");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "ni-e2e-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const applicants = 806;

const jobPage = `<!doctype html><body><main><section id="job_header">Header</section><p>Description</p></main>
<script>
  const x = new XMLHttpRequest();
  x.open("GET", "/jobapi/v4/job/121226016194?microsite=y");
  x.send();
</script>`;

const skillsPage = `<!doctype html><body><div class="search-appearances-card">Card</div>
<script>fetch("/cloudgateway-apply/profile-performance/v0/jobseeker/self/search-impressions?days=7");</script>`;

const POSTED = Date.now() - 122 * 86400000;
const companyPage = `<!doctype html><body><div id="jobProfileWiseReviews">Reviews</div>
<article class="jobTuple" data-job-id="271126502412">Card</article>
<script>
  fetch("/companyapi/v1/company-group-data/desktop/6854773");
  fetch("/jobapi/v3/search?groupId=6854773&searchType=groupidsearch");
</script>`;

function route(url) {
  if (url.startsWith("/companyapi/")) {
    const data = [{ name: "Tester", rating: 4.9, reviewsCount: "7" }, { name: "Manager", rating: 1.1, reviewsCount: "1.2k" }];
    return ["application/json", JSON.stringify({ sections: { jobProfileWiseReviews: { data } } })];
  }
  if (url.startsWith("/jobapi/v3/search")) {
    return ["application/json", JSON.stringify({ jobDetails: [{ jobId: "271126502412", createdDate: POSTED }] })];
  }
  if (url.includes("-overview-")) return ["text/html", companyPage];
  if (url.startsWith("/jobapi/")) return ["application/json", JSON.stringify({ jobDetails: { applyCount: applicants, viewCount: 2466 } })];
  if (url.includes("search-impressions")) {
    return ["application/json", JSON.stringify({ searchKeyWords: { Angular: 18, ".net": 17, "<img src=x>": 2, Aws: 13 } })];
  }
  if (url.startsWith("/job-listings-")) return ["text/html", jobPage];
  return ["text/html", skillsPage];
}

async function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    waiting.get(message.id)?.(message);
  };
  const contexts = [];
  socket.addEventListener("message", (event) => {
    const { method, params } = JSON.parse(event.data);
    if (method === "Runtime.executionContextCreated") contexts.push(params.context);
  });
  const send = (method, params) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  return { send, contexts, close: () => socket.close() };
}

async function main() {
  const key = path.join(work, "key.pem");
  const cert = path.join(work, "cert.pem");
  execFileSync(OPENSSL, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=www.naukri.com"], { stdio: "ignore" });

  const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    const [type, body] = route(req.url);
    res.writeHead(200, { "content-type": type });
    res.end(body);
  });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

  const profile = path.join(work, "profile");
  const edge = spawn(EDGE, [
    "--headless=new",
    "--no-first-run",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    `--load-extension=${EXTENSION}`,
    `--disable-extensions-except=${EXTENSION}`,
    "--ignore-certificate-errors",
    `--host-resolver-rules=MAP www.naukri.com 127.0.0.1:${PORT}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`,
    "--window-size=1280,900",
    "about:blank",
  ], { stdio: "ignore" });

  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    const debugPort = fs.readFileSync(portFile, "utf8").split("\n")[0];
    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const page = await connect(targets.find((t) => t.type === "page" && t.url === "about:blank").webSocketDebuggerUrl);

    const evaluate = async (expression) =>
      (await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.result.value;

    const open = async (urlPath, panelId) => {
      await page.send("Page.navigate", { url: `https://www.naukri.com${urlPath}` });
      for (let i = 0; i < 60; i++) {
        await sleep(100);
        if (await evaluate(`!!document.getElementById("${panelId}")`)) return;
      }
      throw new Error(`${panelId} did not appear on ${urlPath}`);
    };
    const text = (panelId) => evaluate(`document.getElementById("${panelId}").shadowRoot.querySelector(".card").innerText`);
    const shot = async (name) => {
      const { result } = await page.send("Page.captureScreenshot", {});
      fs.writeFileSync(path.join(process.env.SHOT_DIR || work, name), Buffer.from(result.data, "base64"));
    };

    await page.send("Runtime.enable", {});
    const JOB = "/job-listings-made-up-job-pune-4-to-8-years-121226016194";
    // Before consent nothing may appear.
    await page.send("Page.navigate", { url: `https://www.naukri.com${JOB}` });
    await sleep(1500);
    assert.strictEqual(await evaluate(`!!document.getElementById("ni-job-panel")`), false, "nothing before consent");
    const origin = page.contexts.filter((c) => c.auxData?.type === "isolated").pop().origin;
    const { result: first } = await page.send("Target.createTarget", { url: `${origin}/src/popup.html` });
    await sleep(800);
    const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const setup = await connect(tabs.find((t) => t.id === first.targetId).webSocketDebuggerUrl);
    const inSetup = async (expression) =>
      (await setup.send("Runtime.evaluate", { expression, returnByValue: true })).result.result.value;
    assert.strictEqual(await inSetup(`document.querySelectorAll("input").length`), 0, "no switches before consent");
    const { result: consentShot } = await setup.send("Page.captureScreenshot", {
      clip: { x: 0, y: 0, width: 356, height: await inSetup("document.body.offsetHeight"), scale: 1 },
      captureBeyondViewport: true,
    });
    fs.writeFileSync(path.join(process.env.SHOT_DIR || work, "consent.png"), Buffer.from(consentShot.data, "base64"));
    await inSetup(`document.getElementById("agree").click()`);
    await sleep(800);
    assert.strictEqual(await inSetup(`document.querySelectorAll("input").length`), 4);
    assert.strictEqual(await evaluate(`!!document.getElementById("ni-job-panel")`), true, "panel appears without a reload");
    setup.close();
    await page.send("Target.closeTarget", { targetId: first.targetId });

    assert.match(await text("ni-job-panel"), /806[\s\S]*2,466[\s\S]*not by Naukri/);
    assert.strictEqual(await evaluate(`document.getElementById("job_header").nextElementSibling.id`), "ni-job-panel");
    await shot("job.png");

    await open("/mnjuser/performance", "ni-skills-panel");
    const skills = await text("ni-skills-panel");
    assert.match(skills, /4 skills, last 7 days/);
    assert.match(skills, /Angular[\s\S]*\.net[\s\S]*Aws[\s\S]*<img src=x>/);
    await evaluate(`(() => { const i = document.getElementById("ni-skills-panel").shadowRoot.querySelector("input"); i.value = "aw"; i.dispatchEvent(new Event("input")); })()`);
    const filtered = await text("ni-skills-panel");
    assert.ok(filtered.includes("Aws") && !filtered.includes("Angular"), "filter should narrow the list");
    await shot("skills.png");

    await open("/made-up-co-overview-6854773", "ni-roles-panel");
    const roles = await text("ni-roles-panel");
    assert.match(roles, /2 roles[\s\S]*Manager[\s\S]*1\.1[\s\S]*1\.2k[\s\S]*Tester/);
    await sleep(300);
    const posted = `[...document.querySelectorAll("[data-ni-posted]")].map((n) => n.textContent).join("|")`;
    assert.match(await evaluate(posted), /^Posted .+, 122 days ago \(Job Insights extension\)$/);
    // A reused card must not keep the previous job's date.
    await evaluate(`document.querySelector("article").setAttribute("data-job-id", "999999999999")`);
    await sleep(300);
    assert.strictEqual(await evaluate(posted), "");
    await shot("company.png");

    await open(JOB, "ni-job-panel");
    const extension = page.contexts.filter((c) => c.auxData?.type === "isolated").pop().origin;
    const popupUrl = `${extension}/src/popup.html`;
    const { result: created } = await page.send("Target.createTarget", { url: popupUrl });
    await sleep(800);
    const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const popup = await connect(list.find((t) => t.id === created.targetId).webSocketDebuggerUrl);
    const inPopup = async (expression) =>
      (await popup.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.result.value;
    const flip = async (key) => {
      await inPopup(`document.getElementById("${key}").click()`);
      await sleep(500);
    };
    const exists = (id) => evaluate(`!!document.getElementById("${id}")`);

    assert.strictEqual(await inPopup(`document.querySelectorAll("input:checked").length`), 4);
    const { result: popupShot } = await popup.send("Page.captureScreenshot", {
      clip: { x: 0, y: 0, width: 356, height: await inPopup("document.body.offsetHeight"), scale: 1 },
      captureBeyondViewport: true,
    });
    fs.writeFileSync(path.join(process.env.SHOT_DIR || work, "popup.png"), Buffer.from(popupShot.data, "base64"));

    await flip("job");
    assert.strictEqual(await exists("ni-job-panel"), false, "switching off removes the panel at once");
    await flip("job");
    assert.strictEqual(await exists("ni-job-panel"), true, "switching on brings it back without a reload");

    await flip("skills");
    await flip("roles");
    await flip("dates");
    await page.send("Page.navigate", { url: "https://www.naukri.com/made-up-co-overview-6854773" });
    await sleep(1500);
    assert.strictEqual(await exists("ni-roles-panel"), false);
    assert.strictEqual(await evaluate(posted), "");
    await flip("dates");
    assert.match(await evaluate(posted), /^Posted /);

    // Only the switches are ever stored.
    const saved = await inPopup(`chrome.storage.local.get(null).then((all) => Object.keys(all).sort().join())`);
    assert.strictEqual(saved, "consent,settings");
    popup.close();

    console.log("PASS: job, skills, role ratings, posting dates, switches, consent, nothing else stored");
    page.close();
  } finally {
    edge.kill();
    server.close();
    await sleep(500);
    try {
      fs.rmSync(work, { recursive: true, force: true });
    } catch {
      // Edge may still hold a lock on its profile; the OS temp cleanup gets it.
    }
  }
}

main().catch((error) => {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
});
