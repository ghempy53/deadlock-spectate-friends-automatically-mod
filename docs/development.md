# Developing Auto Spectate

## Resume here

**v22** investigates whether either of two camera events can influence Deadlock's first spectator view. Normal play keeps v21 selection, activation timing and manual control. Only a [separately armed solo bot test](testing.md#camera-priority-tests) may send an experimental event. Recognition, argument mapping, solo HUD detection, first view and Windows input remain unverified.

**v21** merged in PR #25 at `ee68cb2`. Its [Auto Spectate switch](../README.md#turn-auto-spectate-on-or-off) defaults to on. The [solo Street Brawl](history.md) showed Dynamo on the HUD before both single requests to Lady Geist. Neither required a retry.

**v20** merged in PR #24 at `bc0f219`. The root main download matched the tested build. The player reports Windows installation. Runtime confirmation is pending.

v20 separates the camera signals used during a wipe from optional F7 flags. Only the simulation has reproduced the failure. Selection priorities, entry timing and the native button remain unchanged. See the [verification results](history.md).

**Windows baseline** — PR #23 merged at `815fa13`. The main download matched the tested v19 package. F7 confirmed v19 loading and pausing in the Hideout at startup and after eight seconds. The installed hash is unknown. The [solo v19 Street Brawl and ranked match](history.md) are complete. Ranked confirmed lane priority through 9:03 and kill ranking at 10:00. All eight requests confirmed on the first attempt, including a switch after target death. Only the first two ranked entries have visual reports, both clean. In Street Brawl, one of four entries flickered from Lash to Infernus with one request and no sampled switch back. The mod made zero requests during extensive manual switching on a tied lead.

**v19** preserves the camera and retry budget during brief HUD gaps and protects both pending and confirmed selections from transient portrait loss. See the [test results and package hash](history.md). The three v18 ranked flashes to Lash each involved one request. The effect on Standard entry remains unknown. In v19 Street Brawl the player saw their own model in spawn during a wipe without a self request. Acceptance of an active self request and the first return remain unverified on v19.

Before editing, check `git rev-parse --show-toplevel`, `git status --short --branch`, `git worktree list` and `git log -1 --oneline`. Compare the root VPK to [the checker’s full hashes](../tools/Check-AutoSpectate.ps1) and the installed file when known. A local main, a feature branch and a renamed Windows download can be different versions. Verify GitHub main before a requested PR.

**Next Windows check** — After verifying the merged v22 download, capture just the [Hideout probe](testing.md#camera-priority-tests) with Auto Spectate on. Use its result to decide whether to proceed. No death required.

**Recovery limits** — Reuse the existing 500 ms roster grace when Hud, HudCore or TopBar disappears during a death. Require the same valid bar and local player. A hidden or temporarily omitted target of an outstanding click can retain its request for one normal 150 ms follow interval on the same row. Check the existing retry deadline and living camera before any further action. Never activate a hidden, omitted, dead or disconnected ally. Actual owner replacement still ends the session.

## Steps to v1.0

1. **Verify the diagnostic package.** Compare the merged v22 download with the tested hash. Keep v21 outside the game folders for rollback.
2. **Review the Windows evidence.** The v18 ranked match, both v16 Street Brawls and both solo v19 matches are complete. Use the [camera check](testing.md#camera-behavior) only for a new uncertainty. Leave wipes, reconnects and replays to normal play.
3. **Decide from the evidence.** Compare the observed transition with the actual decision, first usable button, activation count and feedback. Reproduce a wrong or unnecessary switch before changing the code. If only a brief initial view remains and an earlier safe switch cannot be demonstrated, document that limitation.
4. **Prepare the public build.** Once evidence collection is finished, reduce development logging, review tracked files and player instructions, and keep the public v1.0.0 label distinct from the internal diagnostic number. Preserve old hashes in the checker.
5. **Verify the candidate.** Repeat the local checks below and compare the decompiled package against the last tested build. For changed executable or package content, check one normal Windows entry through respawn with the exact candidate. Stop if loading, selection or manual control regresses.
6. **Make the release decision.** Record the verified commit, filename, size, hash, test results, limitations, changelog and rollback steps. Review remaining blockers before approving publication.

## How the HUD works

The [builder](../tools/build.py) pins [client 6913, source revision 11337474](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf). This identifies the build inputs. It cannot establish which client a player has.

The Standard VPK contains only `panorama/layout/base_hud.vxml_c` and `panorama/scripts/auto_spectate_root.vjs_c`. Its [script](../src/auto_spectate.js) attaches to the live Settings popup without overriding the Settings layout or stylesheets. Trace these controls in the pinned resources before changing behavior.

| Surface | What to follow |
| --- | --- |
| [Base HUD](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/base_hud.xml#L7) and [game HUD](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L244) | `pollHud()` resolves `Hud → .HudCore → TopBar` each time. A replaced bar invalidates old requests even if its panels still report valid. A reload retires the prior loop. |
| [Camera Settings](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L1294-L1307) and [row template](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L94-L103) | Under `Hud → PopupManager`, require one visible Settings popup. Find `CameraFOV` in `SettingsBody` and append to its row’s parent. Leave dashboard settings and existing camera values alone. |
| [Switch](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/settings_toggle.xml#L7-L12) and [native styles](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_base_styles.css#L3132-L3210) | Use the stock `SettingsRow` snippet with a convar-free `CitadelSettingsToggle`. If the snippet is unavailable, recreate its panel hierarchy with the same native classes. Use `ToggleOn`, `ToggleOff` and the row reset control. Keep fonts, margins, colors and animation in the game’s stylesheets. |
| [Clock and teams](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar.xml#L10-L49) and [row order](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L368-L386) | Find the row containing `LocalPlayer`. Pair **all six** cards by horizontal position, including dead ones. `lanePartner()` uses current positions before 1:00, then locks the first clear pairing until 10:00. A missing clock delays selection one poll before using a saved partner or scores. |
| [Player portrait](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L29-L122) and [party marker](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L1734-L1737) | `choose()` distinguishes allied side from `InParty`. Read `.KDAStats .kills` and `SoulsValue`. Either `Dead` or `PermaDeath` excludes a teammate regardless of countdown. Kill streak and hero level are separate labels. [Street Brawl hides souls](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L2253-L2256). |
| [Spectate button](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L461-L471) and [spectate bar visibility](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/hud.css#L2264-L2274) | `update()` resolves `SpectatePlayerButtonPanel` **under the chosen portrait** for each attempt. It sends `$.DispatchEvent('Activated', button, 'mouse')`. Confirm via `SpectatorTarget` or one unique name on a visible, expanded spectate bar. Never cycle targets, move the cursor or use a console command. |

`syncMenu()` checks the row after camera work at most once per 300 ms. A replaced menu or label gets a fresh handler. The HUD root retains the preference on a same-root reload. When available, `$.persistentStorage` stores only `on` or `off` under `auto_spectate_friends.enabled`. A fresh HUD defaults to on without a saved choice.

Turning off clears the current session. Idle observation keeps lane and party history available. Turning on during a death or an unreadable roster waits for a living local portrait before starting another selection.

One session tracks a death. Death replay suspends it. A missing row or local marker on the same bar gets a 500 ms grace period. A new local player, a new bar, an excluded mode or respawn ends the selection. Preserve manual choices, elapsed time and attempts through temporary gaps. Limit retries to one after a second per selection. Losing a target can start a new selection.

`pollDelay()` normally waits 300 ms while idle and 150 ms during a death. Short frame checks cover spectator entry around 3–5 seconds, the 400 ms button window and pending confirmation for up to a second. Treat simulated frame timing as a model. The [community HUD lifecycle report](https://github.com/Hantu-Raya/Deadlock-mods-collection/blob/37754dee28d941ace51008c214e3cd10aa25ed30/observer_hud/docs/research/spike-injection.md#L1-L18) and [activation example](https://github.com/UnExploration/deadlock-ai-mod-kit/blob/7979fd937b268aeac51b7f9fbbb393cbfb81cfbe/docs/11-panorama-api.md#L63) are leads. Verify runtime effects separately.

### Living teammates and team wipes

If a confirmed ally’s card is valid, connected and still present but hidden, check for a different living camera first. Without a new choice or explicit dead view, keep the previous selection and retry history for one ordinary follow poll. Never click a hidden card. Fall back on a second consecutive hidden sample. This does not apply during entry or while awaiting confirmation.

Check the ally before each dispatch, including retries. A death cancels that choice even if a revive is imminent. The visible bar needs a unique name across the allied row, including dead portraits. If a dead camera signal replaces a confirmed living choice, allow one attempt to resume that same ally, respecting the one-second interval after the previous activation. A missing marker alone cannot trigger recovery. Switching between living allies cannot renew the recovery budget. A Street Brawl tie with a known dead view uses the leftmost available living leader. All other ordinary Brawl ties keep native control.

Require a complete, visible and connected allied row showing every player dead, including the local player. Standard needs six portraits and Street Brawl needs four. In `spec_mode`, only a marker or unique bar match on another dead portrait with neither signal on self can justify activating the local portrait. Check the wipe again at the button. Send at most one local request until a living follow is confirmed. The pinned layout provides the button, but acceptance of a local request is unverified. Leave the native view in place if the camera is unknown, the button is unusable or the game ignores it.

Use the first populated living ally observed on a poll after the wipe. When several appear together, keep the living camera or choose the leftmost eligible portrait. Retain that choice through button delays and one normal retry. A later party or lane return cannot displace it. A different living choice, loss of the target or local respawn ends that priority. Polls cannot establish the exact order of simultaneous returns.

### Party priority across a reconnect

Only `InParty` on the friendly card or its player name path can add a member. The HUD does not supply a verified Steam friends list to the script. The local player and the top bar own a match record of up to five allies. Selection checks current markers immediately. Existing polls also observe markers at most every 300 ms after selection, including while the player is alive or watching their lane partner. No extra timer runs.

Use card identity with a temporary numeric comparison of the displayed name to guard against slot reuse. The adjacent `HeroName` label in the [portrait layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L81-L85) supplies another check. Rebinding a detached card requires a matching name check and a unique matching hero. The script has no account identifier for this check. Missing or changed labels can prevent recognition. Never print the comparison value or persist the roster.

A death or teammate disconnect preserves the record. Party memory grants priority only while the member is alive. If the member dies before a return is confirmed, cancel that request and restore the previously confirmed living choice. A late dead marker or unique dead bar match permits one recovery for that dispatch. Keep the interrupted member’s attempt count and retry deadline while the fallback is active. A different living camera choice still wins. Losing the fallback starts a fresh selection. A new top bar, changed or disconnected local player, prolonged loss of the team row, match reset, excluded state or non-Standard mode clears it. A death replay suspends the roster grace period. From 10:00 an automatic selection outside the party may yield when a party member becomes available. Keep a confirmed living party member when scores change. A manual selection stays in control while the chosen ally remains available.

### Optional camera tests in v22

The two [client strings](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L22764-L22765) have no verified signature. With the master switch on, `checkCamera()` tries listener registration and immediate cleanup in the Hideout and on the living match HUD. The [shipped build action](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_build_details.xml#L66-L72) must register and a synthetic name must throw. Neither control is dispatched. A failed control, uncertain handle or failed cleanup prevents the affected test.

Offer a recognized event only while alive with the [soloBotMatch flag](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/bin/win64/client_strings.txt#L44835). Its presence on a live HUD is unknown. Each choice expires in 180 seconds and is never saved. A test death suppresses ordinary requests through respawn. Stop on ambiguous signals, stale ownership, lost eligibility, timeout or changed target. Never retry or correct a trial.

| Candidate | Argument hypothesis |
| --- | --- |
| `CitadelSwitchSpectatorCameraToTopBarIndex` | One-based position in the allied row sorted by screen position. |
| `CitadelSwitchSpectatorCameraToSlot` | Numeric suffix of `TopBarPlayerN`. All allied IDs must be distinct and between 0 and 11. |

After at least 150 ms of stable native agreement on a living ally, request a different living ally once. Require both signals to match within one second and hold for 400 ms. Only then allow a new opt-in for the same argument and ally on the same row. Send once at 2500–3200 ms after detecting death if no camera signal, spectator mode or usable button has appeared. Sample for at most eight seconds, with frame checks from 3 to 5.5 seconds. Any different marker or bar during entry rules out `first-hud-match`. A match can coincide with the default, and HUD polls cannot establish the first rendered frame.

### Entry timing and diagnostics

Plan while the death camera runs. Recheck eligibility and rank on the dispatch poll. Read each stat only for remaining contenders, with a separate occupancy check and the winning score for F7. Share the top bar's ancestry for one poll, discard it even on error and flush that poll's console output after selection. The pinned HUD and the community examples above establish no reliable earlier activation route.

Keep two views separate. Selection uses the first living marker or a living portrait uniquely identified across the whole row by the visible bar. `traceCamera()` inspects all ordered cards, including dead markers, and resolves the visible bar separately. A stale bar can disagree with a fresh marker or vice versa. Simulating either order showed that changing precedence can suppress a needed click or add a redundant one. A consistent earlier usable button or a reproducible wrong request would justify revisiting the decision.

All selections use the original polling schedule. On the first confirmation or already-selected entry per death, schedule three passive observations at 35, 75 and 115 ms. Queue the normal poll first. Recheck the HUD owner and local state, stop on a stale batch and never run selection from a sample. Buffer the observations until the next normal poll. Only report fixed states, slots and timing. Keep player text and exceptions out of F7.

Limit each death to eight changed wait or pending samples, eight camera actions or outcomes, four entry summaries, six gap messages and feedback for the first four clicks. After 160 ms or 64 pending polls, thin optional reads to 100 ms intervals, always checking a match. Retain the first and changed states on up to three ordinary follow polls within 750 ms of confirmation. Later living changes have six details before a count-only summary. Measure the dispatch poll’s buffered log writes separately from the activation call. See the [field guide](testing.md#interpreting-the-trace) for limits.

## Verify without replacing the download

Use Node 20+, Python 3.11+ and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150) on PATH, in `.tools/` or at `MODLOCK`. Run from the repository root.

```sh
node --test
python3 tools/build.py --check
```

- The [HUD suite](../tests/auto_spectate.test.js) models panels, class changes, a clock and a default 16 ms confirmation. It covers 243 ally availability combinations and 150 entry offsets at each of 4, 8 and 16 ms per frame. Vary click responses, stale objects, manual choices, unavailable labels and staggered controls. Keep names, IDs, exception messages and raw panel text out of diagnostics.
- The builder checks the SHA-256 of `build/spectate/base_hud.xml` and downloads **that pinned input** if absent. It checks the manifest, decompiled layout structure, absence of the old test panel and exact script bytes. `--check` requires a single root VPK matching a fresh build, the current hash first in the checker and the README startup example.
- With Windows PowerShell or PowerShell 7 installed, run `python3 tests/test_install_check.py -v` against temporary folders. This repo has no CI, so run all three checks yourself before every release.

## Prepare a behavior release

1. Change the version constant in the script, update tests and keep the README startup example current. Update changed rules here and observations in [history](history.md).
2. Only for an intended package change, run `python3 tools/build.py`. This **replaces the root auto-spectate.vpk**. Add the printed hash to the checker while retaining all old entries. Repeat the checks above.
3. Review the exact changes, including the layout, script and package hash. Keep test panels out of the layout. Remove the optional camera experiments before the public release. Verify the Standard download after merge.

For a requested game update review, compare the pinned layouts, styles, IDs, timing and markers above. Resolve differences before changing the revision, layout hash or cache. A successful rebuild alone says nothing about live camera transitions.
