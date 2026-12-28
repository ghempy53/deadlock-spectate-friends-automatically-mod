# Developing Auto Spectate

## Resume here

**v19** protects an already confirmed camera through one brief loss of portrait visibility. This fixes a simulated double switch. It leaves the initial request unchanged. The [v18 ranked match](history.md) with a party member had three observed flashes on entry to Lash. Each used one first-poll request on a living teammate. No portrait loss was recorded. Both v16 Street Brawls are complete. The full-wipe local view remains unverified.

Before editing, check `git rev-parse --show-toplevel`, `git status --short --branch`, `git worktree list` and `git log -1 --oneline`. Compare the root VPK to [the checker’s full hashes](../tools/Check-AutoSpectate.ps1) and the installed file when known. A local main, a feature branch and a renamed Windows download can be different versions. Verify GitHub main before a requested PR.

**Next evidence for flicker** — Compare the world view, hero model, top bar and spectating name in one original-speed clip paired with the death number and [F7 interval](testing.md#camera-behavior). An existing clip is enough. Replaying the packaged scripts matched all 93 mod lines from v18 deaths 3–6 even when both HUD indicators switched away and back between follow checks for 100 ms. Holding that change through the next check produced a logged switch. These injected timings show what F7 can miss. They do not measure a visible flash.

**Separate follow risks** — A brief loss of the HUD, its core or the top bar can reset a manual choice and the retry limit. In simulation, preserving the same valid owner through the existing roster grace period reduced eight ignored requests to two. The v19 portrait safeguard also leaves pending requests and removed cards unprotected. Test these cases independently of entry. The three reported flashes showed one request each and no session restart.

## Steps to v1.0

1. **Review the diagnostic build.** Keep the previous VPK outside the game folders for rollback. After the reviewed change merges, verify the main download matches the tested hash and install only `auto-spectate.vpk`.
2. **Review the Windows evidence.** The v18 ranked match and both v16 Street Brawls are complete. Use the [camera check](testing.md#camera-behavior) only for a new uncertainty. Leave wipes, reconnects and replays to normal play.
3. **Decide from the evidence.** Compare the observed transition with the actual decision, first usable button, activation count and feedback. Reproduce a wrong or unnecessary switch before changing the code. If only a brief initial view remains and an earlier safe switch cannot be demonstrated, document that limitation.
4. **Prepare the public build.** Once evidence collection is finished, reduce development logging, review tracked files and player instructions, and keep the public v1.0.0 label distinct from the internal diagnostic number. Preserve old hashes in the checker.
5. **Verify the candidate.** Repeat the local checks below and compare the decompiled package against the last tested build. For changed executable or package content, check one normal Windows entry through respawn with the exact candidate. Stop if loading, selection or manual control regresses.
6. **Make the release decision.** Record the verified commit, filename, size, hash, test results, limitations, changelog and rollback steps. Review remaining blockers before approving publication.

## How the HUD works

The [builder](../tools/build.py) pins [client 6913, source revision 11337474](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf). This identifies the build inputs. It cannot establish which client a player has.

The Standard VPK contains only `panorama/layout/base_hud.vxml_c` and `panorama/scripts/auto_spectate_root.vjs_c`. Its [script](../src/auto_spectate.js) needs no extra panels. Trace these controls in the pinned resources before changing behavior.

| Surface | What to follow |
| --- | --- |
| [Base HUD](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/base_hud.xml#L7) and [game HUD](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L244) | `pollHud()` resolves `Hud → .HudCore → TopBar` each time. A replaced bar invalidates old requests even if its panels still report valid. A reload retires the prior loop. |
| [Clock and teams](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar.xml#L10-L49) and [row order](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L368-L386) | Find the row containing `LocalPlayer`. Pair **all six** cards by horizontal position, including dead ones. `lanePartner()` uses current positions before 1:00, then locks the first clear pairing until 10:00. A missing clock delays selection one poll before using a saved partner or scores. |
| [Player portrait](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L29-L122) and [party marker](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L1734-L1737) | `choose()` distinguishes allied side from `InParty`. Read `.KDAStats .kills` and `SoulsValue`. Either `Dead` or `PermaDeath` excludes a teammate regardless of countdown. Kill streak and hero level are separate labels. [Street Brawl hides souls](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L2253-L2256). |
| [Spectate button](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L461-L471) and [spectate bar visibility](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/hud.css#L2264-L2274) | `update()` resolves `SpectatePlayerButtonPanel` **under the chosen portrait** for each attempt. It sends `$.DispatchEvent('Activated', button, 'mouse')`. Confirm via `SpectatorTarget` or one unique name on a visible, expanded spectate bar. Never cycle targets, move the cursor or use a console command. |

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

### Entry timing and diagnostics

Plan while the death camera runs. Recheck eligibility and rank on the dispatch poll. Read each stat only for remaining contenders, with a separate occupancy check and the winning score for F7. Share the top bar's ancestry for one poll, discard it even on error and flush that poll's console output after selection. The pinned HUD and the community examples above establish no reliable earlier activation route.

Keep two views separate. Selection uses the first living marker or a living portrait uniquely identified across the whole row by the visible bar. `traceCamera()` inspects all ordered cards, including dead markers, and resolves the visible bar separately. A stale bar can disagree with a fresh marker or vice versa. Simulating either order showed that changing precedence can suppress a needed click or add a redundant one. A consistent earlier usable button or a reproducible wrong request would justify revisiting the decision.

All diagnostics use existing polls. Distinguish the previous requested delay, actual poll gap, poll work, synchronous activation and first observed matches. Log only fixed states, slot numbers and parsed values already used for selection. Keep player text and exceptions out of F7. A stale optional read must never prevent a click.

Allow eight changed wait or pending samples, eight camera action or outcome samples, four entry summaries and feedback on the first four clicks per death. Check wait states around 3–5 seconds or during the first 400 ms of entry. Thin optional pending reads to 100 ms intervals after 160 ms or 64 polls. Sample a matching poll even between intervals. A late confirmation can follow a timeout if the retry stayed blocked. After a match, observe the next three ordinary polls within 750 ms and print the first and any changed state. Later camera switches have six details before a count-only summary. These observations can miss short changes. They establish neither the rendered frame nor its duration.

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
3. Review the exact changes, including the layout, script and package hash. Keep the package free of development UI. Verify the Standard download after merge.

For a requested game update review, compare the pinned layouts, styles, IDs, timing and markers above. Resolve differences before changing the revision, layout hash or cache. A successful rebuild alone says nothing about live camera transitions.
