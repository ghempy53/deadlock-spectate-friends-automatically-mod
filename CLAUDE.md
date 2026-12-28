# CLAUDE.md

Auto Spectate Friends is a HUD mod for Deadlock, a Valve Source 2 game. When the local player dies, it clicks an allied portrait's spectate button so the camera follows the best teammate. Before 10:00 that is the lane partner. After that it prefers party members, then other teammates, ranked by kills and then souls. Street Brawl uses kills only. A tie keeps a living camera in place. The mod ships as one Standard VPK. `README.md` is the manual for players.

## Files

| Path | Purpose |
| --- | --- |
| `src/auto_spectate.js` | The whole mod: one Panorama script that `base_hud` loads |
| `tests/auto_spectate.test.js` | `node:test` suite. Runs the script in `node:vm` against a mock Panel tree, a fake `$` and a fake clock |
| `tests/test_install_check.py` | `unittest` suite for the checker. Needs PowerShell |
| `tools/build.py` | Builds and verifies the Standard VPK with Modlock |
| `tools/Check-AutoSpectate.ps1` | Read-only Windows install checker that users paste into PowerShell |
| `auto-spectate.vpk` | Standard build linked from the README |
| `docs/development.md` | Developer notes: "Resume here" (the current next steps), HUD internals, verification and release steps |
| `docs/testing.md` | Player-facing install checks and camera tests |
| `docs/history.md` | Evidence log: current checkpoint and per-version playtest and simulation results |
| `docs/review-2026-12.md` | Review snapshot of v13, with status updates through v14. For current work, see `docs/development.md` |

## Commands

- `node --test` runs the main suite. It takes about 2 s and needs Node 20 or newer. Run it after every change.
- `node --check src/auto_spectate.js` is a quick syntax check.
- `python3 tests/test_install_check.py -v` needs `pwsh` or `powershell` on PATH. Claude cloud sessions don't have it, so the owner runs it on Windows before each release.
- `python3 tools/build.py` needs Modlock v0.1.150 (on PATH, in `.tools/` or named by `MODLOCK`). On first run it downloads the pinned `base_hud.xml` into `build/`. Add `--check` to compare the committed VPK to a fresh build without replacing it.

There is no `package.json` and there are no dependencies. Keep it that way.

## How the script works

- **Runtime.** Panorama's V8 inside the game. The script is one strict-mode IIFE. Engine APIs: `$.Msg`, `$.GetContextPanel`, `$.Schedule`, `$.DispatchEvent`, plus panel methods and properties (`FindChild`, `FindChildTraverse`, `Children`, `BHasClass`, `IsValid`, `GetParent`, `visible`, `enabled`, `actualxoffset`, `actuallayoutheight`, `paneltype`, `text`). No modules, no DOM, no Node APIs.
- **Loop.** `tick()` calls `pollHud()`, then reschedules itself after `pollDelay()`. That's 0.3 s idle, 0.15 s during a death, and every frame only in short windows. A reload replaces `root.__autoSpectate`, which retires the old loop.
- **`pollHud()`** resolves `Hud > HudCore > TopBar` on every poll. A new top bar resets the lane lock and the session. Hideout, spectator, replay playback and post-game reset the session. Death replay suspends it. A missing team row or local marker gets a 500 ms grace period on the same top bar. It finds the `LocalPlayer` portrait and calls `update()` while that portrait is `Dead`.
- **`lanePartner()`** sorts the six allied portraits by `actualxoffset` and pairs them 1–2, 3–4, 5–6. It locks the pair at 1:00, read from the `GameTime` label, and clears it at 10:00 and in `noLanes` modes. A missing clock delays a new choice for one poll.
- **`update()`** keeps one `session` per death. Each poll it:
  - checks the previous target
  - drops dead targets even during short revives and rechecks eligibility before each click
  - after a confirmed wipe, follows the first living return until unavailable or you switch
  - cancels pending returns to dead party members while retaining their retry limits
  - detects manual switches (`request.baseline`)
  - returns from an automatic fallback to the lane partner before 10:00, or to the match party from 10:00
  - clicks and confirms
- **`observeParty()` and `observeMarkers()`** track allied party markers across deaths and reconnects in the current Standard match. A replacement card needs a matching name check and a unique matching hero. Never promote a teammate based on slot or display name alone.
- **`choose()`** handles a first return before all normal priorities. Otherwise it tries the lane partner first, with a 400 ms grace period for its button. Then living party members (current or remembered in Standard, current only in Street Brawl), then everyone else. It ranks by kills, then souls. A missing value skips that stat. A Standard tie keeps the watched leader or takes the leftmost. Street Brawl skips souls and leaves ties alone unless a dead player is still on camera.
- **Click.** `$.DispatchEvent('Activated', <card>.SpectatePlayerButtonPanel, 'mouse')`, at most 2 attempts per selection, at least 1 s apart. A target death can start a new selection. A click is confirmed by the `SpectatorTarget` class or by a single name match on the spectate bar.
- **Diagnostics.** Preserve the selection schedule. Three passive samples after the first confirmation can read the camera but never select a target. Bound output, discard stale observations and keep the Standard layout free of test panels.
- **Game coupling.** Class names and panel IDs mirror GameTracking-Deadlock at revision `f01138fa…` ([development notes](docs/development.md#how-the-hud-works)). Compare Valve updates only on explicit request. Use the [playtest history](docs/history.md) before asking for another check.

## Invariants

- **Privacy.** F7 output must never contain player names, Steam IDs, panel text or exception messages. Log only fixed strings, portrait numbers, counts, parsed numbers, stage names and exception types from `failure()`'s allowlist. Every new log line needs a test asserting that names don't leak.
- **Clicks.** Click only a living ally’s own button. IDs repeat across portraits. The only exception is one request on the local portrait during a confirmed team wipe when the HUD shows another dead player. A return to a previously confirmed living choice after a dead camera signal is limited to one attempt. Never move the cursor, open the scoreboard or send console commands.
- **Manual choices.** Respect manual camera choices. Never cycle through targets. Keep retries bounded.
- **Bounded polling.** Keep every-frame polling (`pollDelay()` returning 0) in short, bounded windows.
- **Stale panels.** Any panel read can throw. Optional reads go through `optionalFailure()`, which assumes an active `session`, so call them only inside `update()`.
- **VPKs.** Never edit a `.vpk` by hand. The VPK contains `src/auto_spectate.js` byte for byte, so a change to the script means a rebuild.
- **Checker.** The checker stays read-only and offline. Never remove old hashes from `$known`.

## Release checklist

Every behavior change ships as a new version (vN).

1. Change the script and tests. Set `version` in `src/auto_spectate.js` and update the README examples. The builder and tests read that version.
2. Run `node --test` and `python3 tools/build.py`.
3. Add the printed SHA-256 hash to the top of `$known` in `tools/Check-AutoSpectate.ps1` and keep every older entry.
4. Run `python3 tools/build.py --check` and the Windows checker tests. Commit the script, tests, tools, README and Standard VPK together.

## Conventions

- One behavior change per PR, usually as one commit. The commit message is a single imperative line in plain English that describes what the player will see (see `git log`).
- Keep the README's voice: short, plain sentences for players, no code jargon. Update it whenever behavior or F7 messages change.
- Every behavior change gets a test built on the `match()` and `laneMatch()` helpers. For timing-sensitive code, sweep poll offsets and frame intervals the way the existing entry tests do.
- Comments explain *why*, usually game behavior. Keep that style.
- The code must run on Node 20 for the tests and on the game's V8.
- **No CI/CD.** This repo has no CI/CD and never will. Don't add GitHub Actions workflows, release automation or other CI/CD tooling, and don't suggest them. All verification is local: `node --test`, `python3 tools/build.py --check` and the Windows checker tests (release checklist step 4). Don't report CI status or offer to watch PRs for CI.
