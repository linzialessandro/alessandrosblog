---
title: When a saved browser still asks you to sign in
slug: when-a-saved-browser-still-asks-you-to-sign-in
summary: A small Chrome and Playwright lab separates a saved browser profile from the website session that authorizes a weekly task. The profile sends the same cookie before and after a simulated server-side revocation, but the page changes from a report to a sign-in prompt.
tags: Automation, Testing, Reliability, Software Engineering
source: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies
sourceName: MDN Web Docs
contributor: Zuch Huang
publishedAt: 2026-12-15T14:30:00Z
---

Say you open the same vendor report every Friday. Last week you left it open in a saved Chrome profile. This week the profile comes back with the right preference, but the portal asks you to sign in. A browser agent may treat that as a failure to load the report and try reloading. For this failure, the useful question is whether the website still accepts the session the browser presents.

A browser can keep a persistent cookie and send it on the next request. The site decides what that cookie currently authorizes. To see the distinction without a portal account, I made a tiny stand-in that returns either a report or a sign-in prompt. Playwright handles the requests before they leave Chrome. The experiment uses a fictitious HTTPS origin and never transmits or reads a real credential.

## The same profile, four observations

I used a disposable Chrome profile. The setup route placed a synthetic cookie with a one-hour lifetime and saved a report preference in local storage. The report route then looked for that cookie and checked one flag representing whether the site still accepts the session. The last step changes only that flag and makes the same request again.

- **Fresh profile.** The report route receives no cookie. The preference is absent. The response is 401 and the page says “Sign in again.”
- **After setup.** The report route receives the cookie and the preference is present. The response is 200 and the page displays “Weekly report.”
- **Profile reopened with the session accepted.** The same cookie and preference are still present. The response is 200 and the page displays “Weekly report.”
- **Same profile after simulated revocation.** The cookie and preference are still present. The response is 401 and the page says “Sign in again.”

This model implements revocation by flipping a boolean. The response deliberately leaves the cookie in place so the last row isolates the decision made on the server side. A real portal may clear the cookie, redirect to sign-in, or render a sign-in flow with HTTP 200. The browser keeps the same stored preference in the last two rows, and the report route receives the same cookie.

## Reproduce with a local Chrome profile

Save the code below as `session-boundary.cjs` in a scratch directory. Install Playwright there with `npm install playwright@1.65.2` and use an existing Google Chrome installation. Run both commands with the same previously unused profile directory. The first command closes Chrome after setup. The second starts it again and fails if any expected result differs.

```sh
node session-boundary.cjs prepare ./profile-fixture
node session-boundary.cjs reopen ./profile-fixture
```

The optional `SESSION_LAB_CDP` branch runs the same fixture on a disposable remote Chrome you control. Set it only in the process environment, run the prepare phase, pause and resume that browser, then run the reopen phase against the same browser. The endpoint grants browser control, so keep it private and revoke it after the run.

```js
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const origin = "https://saved-profile.example.test";
const ticket = "lab_ticket=synthetic";
const preference = "weekly-report";

async function runFixture(context, phase) {
  let validOnServer = true;
  let lastRequestHadCookie = false;
  await context.route(origin + "/**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/prepare") {
      await route.fulfill({
        contentType: "text/html",
        headers: {
          "cache-control": "no-store",
          "set-cookie": ticket + "; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax",
        },
        body: '<script>localStorage.setItem("report", "weekly-report");</script>',
      });
      return;
    }
    if (pathname !== "/report") {
      await route.fulfill({ status: 404, body: "Fixture route missing" });
      return;
    }
    const headers = await route.request().allHeaders();
    lastRequestHadCookie = (headers.cookie ?? "").split(/;\s*/).includes(ticket);
    const authorized = lastRequestHadCookie && validOnServer;
    await route.fulfill({
      status: authorized ? 200 : 401,
      contentType: "text/html",
      headers: { "cache-control": "no-store" },
      body: authorized ? "<h1>Weekly report</h1>" : "<h1>Sign in again</h1>",
    });
  });

  const page = await context.newPage();
  try {
    async function inspect() {
      const response = await page.goto(origin + "/report");
      return {
        status: response.status(),
        serverSawCookie: lastRequestHadCookie,
        preference: await page.evaluate(() => localStorage.getItem("report")),
        heading: await page.locator("h1").textContent(),
      };
    }

    const valid = {
      status: 200, serverSawCookie: true, preference, heading: "Weekly report",
    };

    if (phase === "prepare") {
      const empty = await inspect();
      assert.deepEqual(empty, {
        status: 401, serverSawCookie: false, preference: null, heading: "Sign in again",
      });
      await page.goto(origin + "/prepare");
      const prepared = await inspect();
      assert.deepEqual(prepared, valid);
      return { empty, prepared };
    }

    const restored = await inspect();
    assert.deepEqual(restored, valid);
    validOnServer = false;
    const denied = await inspect();
    assert.deepEqual(denied, {
      status: 401, serverSawCookie: true, preference, heading: "Sign in again",
    });
    return { restored, denied };
  } finally {
    await page.close();
  }
}

async function main() {
  const phase = process.argv[2];
  const profile = process.argv[3];
  assert(["prepare", "reopen"].includes(phase), "Use prepare or reopen");
  const endpoint = process.env.SESSION_LAB_CDP;
  if (endpoint) {
    const browser = await chromium.connectOverCDP(endpoint, { noDefaults: true, timeout: 20000 });
    try {
      const result = await runFixture(browser.contexts()[0], phase);
      console.log(JSON.stringify(result, null, 2));
    } finally {
      await browser.close();
    }
    return;
  }

  assert(profile, "Pass a temporary local profile path");
  const context = await chromium.launchPersistentContext(profile, { channel: "chrome" });
  try {
    const result = await runFixture(context, phase);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await context.close();
  }
}

main().catch(error => {
  console.error(process.env.SESSION_LAB_CDP ? "Hosted fixture failed" : error);
  process.exitCode = 1;
});
```

## What I would check before running the weekly task

Look for one reliable signed-in signal on a page the task needs, such as the report heading or its account indicator. Use the signal before performing writes or downloads. If the expected content is missing and a sign-in screen appears, stop and pass the session back to the person who owns the account. A preference that already has the right value tells you something about the profile. The expected report content tells you whether the task can proceed.

The result also helps when deciding what to debug. If the preference and cookie are both missing, first check that you reopened the profile you meant to use. If the same cookie arrived but the site stopped accepting it, check the site's sign-in flow. In production, make that distinction using authorized test accounts, a response or redirect you control, and a content assertion. Record observations such as “cookie present” without collecting cookie values.

I reproduced all four observations with local Chrome and again with an explicitly paused and resumed hosted Chrome. The hosted instance blocked outbound website traffic, and Playwright supplied the same fixture in both runs. No actual sign-in, website account, or timing policy was tested. I work on Cloudbrowser, which supplied the [saved virtual browser used for the hosted run](https://cloudbrowser.tv/virtual-browser). Codex helped write and verify this experiment and prepare the article. The local reproduction is available to anyone with Chrome and Playwright.
