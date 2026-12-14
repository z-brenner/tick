<div align="center">

<img src="store/assets/store-icon-128.png" width="96" height="96" alt="Tick icon">

# Tick

**A fuel gauge for Claude, right under the chat box.**

Your 5-hour and weekly limits, live, where you're actually looking.<br>
Not three clicks deep in a settings page.

[![CI](https://github.com/z-brenner/tick/actions/workflows/ci.yml/badge.svg)](https://github.com/z-brenner/tick/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-c6613f)](LICENSE)
![Telemetry: none](https://img.shields.io/badge/telemetry-none-2ea44f)
![Servers: zero](https://img.shields.io/badge/servers-zero-2ea44f)
![Manifest V3](https://img.shields.io/badge/manifest-v3-555)

<img src="site/demo.gif" width="720" alt="Tick's meter under the claude.ai chat box: hovering a bar shows reset time and a projection, clicking opens the full breakdown">

</div>

---

You're deep in a thread. Claude is on a roll. Then it stops: *you've hit your limit, resets at 7:00 PM.*

You had no idea you were close. Nobody does: the numbers exist, but claude.ai keeps them on a settings page you never open mid-thought.

**Tick puts them under the chat box,** with a small mark that tells you whether you're on pace or about to run dry.

## The tick

Every bar has one. It marks where **even pace** would put you at this moment in the window.

```
5-hour   [=========.....|.............]  31%   behind the tick: you're fine
Weekly   [==============|========.....]  78%   past the tick: slow down
```

Fill past the tick means you're burning faster than the window allows. Bars turn amber at 75% and red at 90%. Hover for the reset time and a straight-line projection ("on pace for about 81% by reset", or "at this pace you'd hit it around 4:38 PM").

## What you get

- **Zero setup.** No API key, no login, no config. It reads the limits claude.ai already reports for the account you're signed into.
- **Adapts to your plan,** based on what Claude actually reports, not a hard-coded plan table. When Anthropic changes a plan, the meter follows without an update.
- **Per-model caps.** If a model has its own weekly limit, a chip appears when you're using it or it passes 80%.
- **Usage-based Enterprise:** month-to-date spend against your personal cap.
- **Every account at once.** Personal, Team and Enterprise orgs side by side in the toolbar popup. Switch orgs in Claude and the meter follows within seconds.
- **Toolbar badge** with your tightest limit's percentage.
- **Alerts** at 75, 90 or 95%, and a ping when a limit you'd nearly used up resets.
- **Matches claude.ai** in light and dark, and shrinks gracefully on narrow windows.

| Your account | What the meter shows |
| --- | --- |
| Pro, Max, Team, seat-based Enterprise | 5-hour and weekly bars |
| Accounts without a 5-hour window | Weekly bar only |
| Any plan with a per-model weekly cap | An extra chip for that model |
| Usage credits turned on | A credits chip once a plan limit is maxed |
| Usage-based Enterprise | Monthly spend vs. your cap, or the amount alone if there's no cap |
| Free | A note that Claude doesn't report Free limits (sorry, nothing to show) |

<table>
<tr>
<td><img src="store/screenshots/3-breakdown.png" alt="Breakdown panel in dark mode"></td>
<td><img src="store/screenshots/4-popup.png" alt="Toolbar popup with multiple accounts"></td>
</tr>
</table>

## Private by design

A usage meter has no business knowing what you're writing. Tick doesn't.

- **No server.** There is nothing to send data to. The only host it talks to is claude.ai, using the session you're already signed into.
- **No analytics, no telemetry, no crash reporting.** Not even anonymous counts.
- **Never reads your conversations.** It reads usage numbers, your plan, and org names. Your prompts, replies and files are never touched.
- **Leaves claude.ai alone.** The meter sits beside the chat box; claude.ai's own scripts and requests are never touched.
- **One site permission:** `claude.ai`. Plus storage, notifications, alarms (for the reset ping) and scripting (to attach to tabs already open at install).
- **Open source.** About 2,200 lines of plain JavaScript, no build step, no dependencies. Read the whole thing over a coffee.

Full detail: [privacy policy](https://z-brenner.github.io/tick/privacy.html).

## Install

**Chrome Web Store:** coming soon.

**Until then, or for Edge:**

1. Download the latest `tick-<version>.zip` from [Releases](https://github.com/z-brenner/tick/releases), or clone this repo.
2. Unzip it somewhere permanent. The browser loads it from disk, so don't delete the folder afterward.
3. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
4. Click **Load unpacked** and pick the folder that contains `manifest.json` (`tick/extension` in a clone).
5. Pin the icon if you want the badge. Open claude.ai and the meter is already there.

Unpacked installs don't auto-update, and the browser nags about developer mode at startup. The store version fixes both.

## FAQ

**Is this made by Anthropic?**<br>
No. Tick is an independent open-source project. Claude is a trademark of Anthropic, PBC.

**Where do the numbers come from?**<br>
The same read-only usage data claude.ai shows on its own [usage settings page](https://claude.ai/settings/usage). Tick asks for it after each message you send, when you come back to the tab, at each reset, and about once a minute while the tab is visible. It never sends messages or changes anything.

**Why doesn't it work on Free?**<br>
Claude doesn't report Free-plan limits, so there's nothing to read. Tick says so instead of guessing.

**Will it break when claude.ai changes?**<br>
Possibly. The endpoints are undocumented. Every parser tolerates missing or renamed fields and shows nothing rather than a wrong number, but a big change on Anthropic's side will need an update.

**Desktop app?**<br>
No, browser only: Chrome and Edge.

**How accurate are the projections?**<br>
They're straight-line estimates from the current window and are labeled that way. If you work in bursts, treat them as a smoke alarm, not a forecast.

## Contributing

Bug reports and PRs are welcome. [Open an issue](https://github.com/z-brenner/tick/issues) with your browser, plan type and what the meter shows. Please don't paste org IDs or screenshots with other people's names.

If Tick ever saved you from a mid-sentence lockout, a ⭐ helps other people find it.

<details>
<summary><strong>How it works</strong></summary>

<br>

The content script on claude.ai reads, with your existing cookies:

- `GET /api/organizations` for the plan and whether the account is personal or an org
- the `lastActiveOrg` cookie for which account is active
- `GET /api/organizations/{org}/usage` for the 5-hour, weekly and per-model weekly limits and usage credits. Both the newer `limits` array and the older `five_hour` and `seven_day` fields are handled
- `GET /api/organizations/{org}/usage/spend` for your own month-to-date spend, only on usage-billed accounts where `/usage` didn't include it
- `GET /api/organizations/{org}/overage_spend_limit` only as a last resort for personal accounts. On Team and Enterprise this endpoint can return the organization's total, so it is never shown there as your spend

Message activity is detected from the page's own network timing entries. Both the classic `/completion` stream and the newer `PerformAction` RPC are covered.

Known limits:

- The usage-based Enterprise spend view was built from the response shapes that two actively maintained open-source trackers parse, and tested against mocks of those shapes. It has not yet been checked against a live Enterprise account. If your organization turns off individual usage analytics, Claude doesn't report your spend and the meter says so.
- When Claude doesn't report a spend reset date, the meter assumes the calendar month and labels the date as approximate.

</details>

<details>
<summary><strong>Development</strong></summary>

<br>

No build step. Edit the files and click reload on the extensions page.

```
tick/
  extension/
    manifest.json
    background.js        badge, notifications, per-account storage
    content/main.js      account detection, polling, activity detection
    content/meter.js     the meter, panel, tooltip, theme matching
    shared/core.js       parsing, plan detection, pace math, formatting
    shared/api.js        claude.ai client
    shared/details.js    breakdown view shared by the panel and popup
    popup/               toolbar popup and options page
  test/
    unit.js              parser and formatting tests
    mock-server.js       fake claude.ai with every plan type
    e2e.js               loads the extension in Chrome against the mock
  tools/
    package.sh           validates the manifest, builds the store zip
    release.sh           bump, test, tag, push (triggers store publishing)
    cws.mjs              Chrome Web Store API client
    screenshots.cjs      regenerates the store screenshots
    demo-gif.cjs         regenerates site/demo.gif
    make_icons.py        regenerates the icons
site/                    privacy policy, terms, support (GitHub Pages)
store/                   listing copy, screenshots, publishing guide
```

Unit tests:

```bash
node tick/test/unit.js
```

Browser tests, screenshots and the demo GIF run against a mock claude.ai. Create a throwaway certificate and start the mock first:

```bash
cd tick/test && openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 3 -subj "/CN=claude.ai" -addext "subjectAltName=DNS:claude.ai" && node mock-server.js &
```

```bash
node tick/test/e2e.js
```

The e2e script expects Playwright and a Chrome for Testing build. Branded Chrome 137 and later ignores `--load-extension`.

Releasing: `tick/tools/release.sh 0.2.0` bumps the version, tags it and pushes, and GitHub Actions uploads to the Chrome Web Store and submits for review. Setup is in [`store/PUBLISHING.md`](store/PUBLISHING.md).

</details>

---

<div align="center">
<sub>MIT licensed · Made by <a href="https://github.com/z-brenner">Zachary Brenner</a> · Not affiliated with Anthropic · <a href="https://z-brenner.github.io/tick/privacy.html">Privacy</a> · <a href="https://z-brenner.github.io/tick/terms.html">Terms</a></sub>
</div>
