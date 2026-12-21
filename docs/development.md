# Developing Auto Spectate

## Resume here

**v17** adds bounded F7 diagnostics to the single Standard download. [Windows observations](history.md) include two completed v16 Street Brawls and a Standard match with two friends. Keep v16 party memory, native activation, selection, retry limits, manual control and poll scheduling intact.

Before editing, check `git rev-parse --show-toplevel`, `git status --short --branch`, `git worktree list` and `git log -1 --oneline`. Compare the root VPK to [the checker’s full hashes](../tools/Check-AutoSpectate.ps1) and the installed file when known. A local main, a feature branch and a renamed Windows download can be different versions. Verify GitHub main before a requested PR.

**Next live question** — On one natural Standard flicker, which hero appeared before the settled hero, and where in the [F7 timeline](testing.md#camera-behavior) did the two indicators change? Compare the first usable button, dispatch and feedback before considering any change to timing. Record a reconnect only if it occurs naturally.

## Steps to v1.0

1. **Review the diagnostic build.** Keep the previous VPK outside the game folders for rollback. After the reviewed change merges, verify the main download matches the tested hash and install only `auto-spectate.vpk`.
2. **Play one Standard match.** Follow the [camera check](testing.md#camera-behavior). Save the F7 lines before clearing the console. A clean entry is useful if no flicker occurs. Both v16 Street Brawls are complete. Leave reconnects, replays and revivals to normal play.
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
| [Player portrait](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L29-L122) and [party marker](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L1734-L1737) | `choose()` distinguishes allied side from `InParty`. Read `.KDAStats .kills`, `SoulsValue` and the watched card’s `.RespawnTimer`. Kill streak and hero level are separate labels. [Street Brawl hides souls](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L2253-L2256). |
| [Spectate button](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L461-L471) and [spectate bar visibility](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/hud.css#L2264-L2274) | `update()` resolves `SpectatePlayerButtonPanel` **under the chosen portrait** for each attempt. It sends `$.DispatchEvent('Activated', button, 'mouse')`. Confirm via `SpectatorTarget` or one unique name on a visible, expanded spectate bar. Never cycle targets, move the cursor or use a console command. |

One session tracks a death. Death replay suspends it. A missing row or local marker on the same bar gets a 500 ms grace period. A new local player, a new bar, an excluded mode or respawn ends the selection. Preserve manual choices, elapsed time and attempts through temporary gaps. Limit retries to one after a second per selection. Losing a target can start a new selection.

`pollDelay()` normally waits 300 ms while idle and 150 ms during a death. Short frame checks cover spectator entry around 3–5 seconds, the 400 ms button window and pending confirmation for up to a second. Treat simulated frame timing as a model. The [community HUD lifecycle report](https://github.com/Hantu-Raya/Deadlock-mods-collection/blob/37754dee28d941ace51008c214e3cd10aa25ed30/observer_hud/docs/research/spike-injection.md#L1-L18) and [activation example](https://github.com/UnExploration/deadlock-ai-mod-kit/blob/7979fd937b268aeac51b7f9fbbb393cbfb81cfbe/docs/11-panorama-api.md#L63) are leads. Verify runtime effects separately.

### Party priority across a reconnect

Only `InParty` on the friendly card or its player name path can add a member. The HUD does not supply a verified Steam friends list to the script. The local player and the top bar own a match record of up to five allies. Selection checks current markers immediately. Existing polls also observe markers at most every 300 ms after selection, including while the player is alive or watching their lane partner. No extra timer runs.

Use card identity with a temporary numeric comparison of the displayed name to guard against slot reuse. The adjacent `HeroName` label in the [portrait layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L81-L85) supplies another check. Rebinding a detached card requires a matching name check and a unique matching hero. The script has no account identifier for this check. Missing or changed labels can prevent recognition. Never print the comparison value or persist the roster.

A death or teammate disconnect preserves the record. A new top bar, changed or disconnected local player, prolonged loss of the team row, match reset, excluded state or non-Standard mode clears it. A death replay suspends the roster grace period. From 10:00 an automatic selection outside the party may yield when a party member becomes available. Keep a confirmed living party member when scores change. A manual selection stays in control while the chosen ally remains available.

### Entry timing and diagnostics

Plan while the death camera runs. Recheck eligibility and rank on the dispatch poll. Read each stat only for remaining contenders, with a separate occupancy check and the winning score for F7. Share the top bar's ancestry for one poll, discard it even on error and flush that poll's console output after selection. The pinned HUD and the community examples above establish no reliable earlier activation route.

Keep two views separate. Selection uses the first living marker or one unique living match on the visible bar. `traceCamera()` inspects all ordered cards, including dead markers, and resolves the visible bar separately. A stale bar can disagree with a fresh marker or vice versa. Simulating either order showed that changing precedence can suppress a needed click or add a redundant one. A consistent earlier usable button or a reproducible wrong request would justify revisiting the decision.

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
