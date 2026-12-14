# Chrome Web Store listing: copy-paste values

Everything the Developer Dashboard asks for on first submission, in dashboard order.

## Package

Upload `tick-<version>.zip`, built by `bash tick/tools/package.sh` (output in `dist/`), or downloaded from the CI run's artifacts.

## Store listing tab

**Title** (comes from the manifest): `Tick`

**Summary** (comes from the manifest, 132 chars max):
> Your Claude usage, right under the chat box: 5-hour and weekly limits, or monthly spend on usage-billed plans. Runs locally.

**Category:** Productivity › Tools  ·  **Language:** English

**Description:**

```
Tick puts a slim usage meter directly under the chat box on claude.ai. It reads your real limits from claude.ai itself, so there's nothing to configure: install it, open Claude, and the meter is there.

WHAT IT SHOWS
• Pro, Max, Team, seat-based Enterprise: 5-hour and weekly bars
• Plans without a 5-hour window: weekly bar only
• Per-model weekly caps: an extra chip when you're using that model or it passes 80%
• Usage credits: a credits chip once a plan limit is maxed
• Usage-based Enterprise: monthly spend against your personal spend cap
• Free: a note that Claude doesn't report Free limits

THE TICK
Each bar has a small tick showing where even pace would put you at this point in the window. If the fill is past the tick, you're burning faster than the window allows. Bars turn amber at 75% and red at 90%.

DETAILS ON DEMAND
Hover a bar for the reset time and a projection. Click it for the full breakdown: every limit, exact reset times, projections, usage credits, and a refresh button.

TOOLBAR & ALERTS
The toolbar icon shows the percentage for whichever limit you're closest to. Optional notifications when you near a limit (75/90/95%) and when a limit resets. The popup covers every account you've used, personal and organizations.

PRIVATE BY DESIGN
Everything runs in your browser. Tick only talks to claude.ai, using the session you're already signed into. No servers, no analytics, no accounts, no API keys. It never reads your conversations. Open source: https://github.com/z-brenner/tick

Tick is an independent project and is not made, endorsed, or supported by Anthropic. Claude is a trademark of Anthropic, PBC.
```

**Graphic assets**

| Asset | Size | Status |
| --- | --- | --- |
| Store icon | 128×128 | `store/assets/store-icon-128.png` (96×96 artwork with a 16px transparent margin, per Google's guidelines; the extension's own `icon128.png` is full-bleed) |
| Screenshots (5) | 1280×800 | `store/screenshots/1-meter.png` … `5-spend.png`, upload in numeric order |
| Small promo tile | 440×280 | `store/assets/promo-small-440x280.png` |
| Marquee promo tile | 1400×560 | Optional, only matters if Google features you |

Screenshots are rendered from the real extension running against the test mock of claude.ai (generic composer, no Anthropic logo, sample org names). After a UI change, regenerate them with `node tick/tools/screenshots.cjs` (start the mock server first; the command is in the script's header).

**Homepage URL:** `https://z-brenner.github.io/tick/`
**Support URL:** `https://z-brenner.github.io/tick/support.html`

## Privacy practices tab

**Single purpose:**
> Shows the signed-in user's Claude usage limits and spend as a meter on claude.ai and in the toolbar.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's settings and the most recent usage snapshot per account on the device, so the popup and toolbar badge work without an open claude.ai tab. |
| `notifications` | Optional alerts when a usage limit crosses the user's chosen threshold, and when a nearly exhausted limit resets. Can be turned off in settings. |
| `alarms` | Schedules the "limit has reset" notification for the exact reset time reported by claude.ai. |
| `scripting` | On install, attaches the meter to claude.ai tabs that were already open, so the user doesn't have to reload them. Only targets https://claude.ai/*. |
| Host permission `https://claude.ai/*` | The extension's whole function: it draws the meter on claude.ai and reads the user's own usage figures from claude.ai's usage endpoints with the user's existing session. No other site is accessed. |

**Remote code:** No, I am not using remote code. (All JS ships in the package; there is no `eval`, no remote script loading.)

**Data usage.** Tick transmits nothing off the device, but Google's form asks what the extension *handles*, and reviewers reject under-disclosure far more often than over-disclosure. Recommended:

- [x] **Website content**: usage figures, plan, and organization names read from claude.ai
- [x] **User activity**: detects that a message was sent (via claude.ai's network timing entries) to refresh the meter
- [ ] Financial and payment information: *judgment call*. Usage-billed Enterprise accounts show month-to-date spend. It's a usage figure, not payment data, so I'd leave it unchecked; check it if you want zero ambiguity.
- [ ] Everything else unchecked (no PII, health, auth info, communications, location, web history)

Then tick all three certifications:
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://z-brenner.github.io/tick/privacy.html`

## Distribution tab

- Visibility: **Public**, or **Unlisted** for a soft launch. Decide before the first publish: the API publishes with whatever visibility is saved, and if you change visibility later in the dashboard, that next release has to be published by hand once before the API can publish again.
- Regions: all.

## Test instructions (for the reviewer)

```
Requires a signed-in claude.ai account. On a paid plan (Pro/Max/Team), open https://claude.ai/new: a usage meter appears directly under the message box. Click it for the full breakdown. On a Free account the meter shows a note that Claude doesn't report Free limits, which is expected. The toolbar popup lists settings and accounts. The extension makes no network requests to any host other than claude.ai.
```
