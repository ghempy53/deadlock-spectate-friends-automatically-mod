# Developing Auto Spectate

## Resume here

**v16** remembers allied party members within the current Standard match. A reconnect in the [third ranked v15 match](history.md) left a living party ally without the HUD marker. Two automatic selections then moved away from that ally. Keep the existing native button, manual choices, lane cutoff and Street Brawl rules.

Before editing, check `git rev-parse --show-toplevel`, `git status --short --branch`, `git worktree list` and `git log -1 --oneline`. Compare the two VPKs to [the checker’s full hashes](../tools/Check-AutoSpectate.ps1) and the installed file when known. A local main, a feature branch and a renamed Windows download can be different versions. Verify GitHub main before a requested PR.

**Next live question** — When a party member naturally reconnects and loses the marker, does the [entry trace](testing.md#camera-behavior) show `rule=remembered/only` for that living ally? Test only when this happens naturally. Replay continuity and visible camera timing remain separate questions.

## How the HUD works

The [builder](../tools/build.py) pins [client 6913, source revision 11337474](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf). This identifies the build inputs. It cannot establish which client a player has.

Both VPKs contain only `panorama/layout/base_hud.vxml_c` and `panorama/scripts/auto_spectate_root.vjs_c`. Only Sandbox Check adds the noninteractive `ASCheck` panel. The [same script](../src/auto_spectate.js) runs in both. Trace these controls in the pinned resources before changing behavior.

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

No additional callbacks run. Sample within the existing 3–5 second window, first 400 ms of entry and pending confirmation. Thin optional pending samples to at most 10 per second after 100 ms. Allow eight changed samples and eight action or outcome snapshots per death. Stop sampling on a match. Track later camera changes separately, with six details before a count-only summary. Never retain player text across polls or let a diagnostic failure affect dispatch.

## Verify without replacing either download

Use Node 20+, Python 3.11+ and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150) on PATH, in `.tools/` or at `MODLOCK`. Run from the repository root.

```sh
node --test
python3 tools/build.py --check
```

- The [HUD suite](../tests/auto_spectate.test.js) models panels, class changes, a clock and a default 16 ms confirmation. It covers 243 ally availability combinations and 150 entry offsets at each of 4, 8 and 16 ms per frame. Vary click responses, stale objects, manual choices, unavailable labels and staggered controls. Keep names, IDs, exception messages and raw panel text out of diagnostics.
- The builder checks the SHA-256 of `build/spectate/base_hud.xml` and downloads **that pinned input** if absent. It checks both temporary builds for exact paths, decompiled layout structure, panel presence and exact script bytes. `--check` also checks each root VPK against a fresh build, then validates checker hashes and README examples.
- With Windows PowerShell or PowerShell 7 installed, run `python3 tests/test_install_check.py -v` against temporary folders. This repo has no CI, so run all three checks yourself before every release.

## Prepare a behavior release

1. Change the version constant in the script, update tests and keep all four required README examples current. Update changed rules here and observations in [history](history.md).
2. Only for an intended package change, run `python3 tools/build.py`. This **replaces both root VPKs**. Add the printed hashes to the checker while retaining all old entries. Repeat the checks above.
3. Review the exact changes, including the normal layout and both package hashes. Keep the development panel confined to Sandbox Check. Hand off only the intended variant after merge.

For a requested game update review, compare the pinned layouts, styles, IDs, timing and markers above. Resolve differences before changing the revision, layout hash or cache. A successful rebuild alone says nothing about live camera transitions.
