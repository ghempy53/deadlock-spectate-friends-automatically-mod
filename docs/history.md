# Auto Spectate evidence

## Current checkpoint

**v15** adds bounded F7 observations and reduces repeated score and panel reads. The [checker](../tools/Check-AutoSpectate.ps1) identifies Standard by SHA-256 prefix `5d8a5ca8b700` and Sandbox Check by `0863dadb2c28`. Live v15 camera motion remains unverified.

### Ranked play on v14 · 19 December 2026

One Windows session, Standard reported, installed hash unverified. The logs include revision 11359682. The tester reported four visible flickers in eleven deaths. All nine button activations, including one after a target died, had first-attempt HUD confirmation. Each flicker had a single initial click in the poll that first detected spectator state.

| Match | Player observations and F7 evidence |
| --- | --- |
| First, six deaths | First four clean. Already on lane portrait 4, then party 1 when 4 died. The next three started on or switched to 1. Death 5 had two living allies and no party survivor. HUD showed 2 before the click to 5 by souls. On death 6 the player saw dead allies flash. The mod found no watched living portrait and clicked only the sole survivor, 2. Postgame followed. |
| Second, five deaths | Party portrait 1 won each time. The third death needed no click. Visual results for the first three were unreported. Both reported flickers had four living allies. Death 4 showed no prior living marker. Death 5 showed 2 before the click to 1. |

A dead party member is unnecessary for either pattern. The pre-click HUD can already show a different target. In the other pattern v14 could not separate a dead marker, a missing marker and delayed bar feedback. Confirmation cannot show who caused a camera change or which frames appeared. No replay or short revival was established.

### Local comparison with v14

A one-off Mac simulation compared the script at `1e6e33a` with v15 using the same mock. Each of 22 scenarios ran at 300 offsets and 4, 8 and 16 ms per frame. All 19,800 pairs matched on dispatch times and poll counts. There were no wrong or extra activations in the 18,900 cases with a defined outcome. The other 900 had conflicting indicators with no known correct click count. All 900 ignored-click controls retried once.

For the 9,900 modeled ranked deaths, mean score-label reads per 8.5 seconds fell from 227.10 to 31.68 and mock panel calls fell from 27,224 to 24,922. F7 lines rose from 7.88 to 12.15. In 7,200 entries needing an initial click, both averaged 5.16 ms after simulated button readiness, within one simulated frame. Separate warmed Node measurements over 2,400 initial clicks per version gave median processing times of 2.04 and 2.13 microseconds through dispatch. These figures cannot establish live engine performance. Compare [one visible transition](testing.md#camera-behavior) before considering any new delay.

## Earlier checkpoint

**v14** was merged in [PR 15](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/15) at `e470c5d`. GitHub main downloads matched the local packages at this revision. Standard starts with SHA-256 `a0eb3bd0ed84` and Sandbox Check with `e3cb5d2c74b5`. Use the [full hash list](../tools/Check-AutoSpectate.ps1) for identity.

- **Windows** — A log from build 10973, source revision 11337474, showed v14 pausing in the Hideout and reporting the same state after eight seconds. This confirms script startup. The log does not identify the variant, installed hash or live match behavior.
- **Offline** — 128 HUD simulations passed. Both VPKs reproduced byte for byte including the script, layout and variant checks. The [Windows and Linux jobs](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/actions/runs/50554751390) passed for `d9fc2cd`. The HUD tests supply the camera response.
- **Open at v14 startup** — [Check one manual switch](testing.md#camera-behavior) through a death replay. Short revival behavior, visible flicker and party ranking against a higher-scoring outsider in Street Brawl also need live evidence. Test each only when the relevant situation occurs.

## What changed and why

Earlier Windows results identify versions by player reports, HUD labels or log format. Installed hashes were unavailable. Unmarked screenshots can include other mods. Preserve that uncertainty when using these results.

| Release | Evidence and decision |
| --- | --- |
| [v2](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/2) → [v3](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/3) | **Windows, 6913.** The top bar appeared without the test panel. Both the indicator and script depended on that layout. A competing provider was plausible but never established. Moving the loop to the base HUD allowed the panel to show a running timer, a matching clock and a live roster. Verify the file, layout, script and local portrait separately. |
| [v4](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/4) → [v5](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/5) | **Windows, 6913.** Two short v3 deaths ended without a request. Earlier requests in v4 exposed a locale error and an unknown `obs_spec_target` command despite passing simulations. Activating the chosen card’s own button instead produced four first-attempt HUD confirmations in Street Brawl, including a switch after target loss. |
| [v6](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/6) | **Simulation.** A stale hidden name reproduced v5’s misleading “already watching” sequence. Live visibility was unknown. Ignore collapsed bars. **Windows, 6913.** Six clicks in seven Street Brawl deaths confirmed via `SpectatorTarget`. Deadlock could still show someone else first. |
| [v7](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/7) → [v8](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/8) | **Windows, v7.** Solo ranked on 6913 respected a manual switch. Street Brawl on 10932 preferred the party member and switched when that ally died. One death visibly flickered. Standard logged the previous camera without adding a panel. V8 shortened polling during entry and confirmation. Frame sweeps could measure dispatch delay only. |
| [v9](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/9) → [v10](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/10) | **Design change.** Lane pairing and scores replaced alphabetical priority. Old name-order observations no longer predict ranking. **Windows, v10, 10932.** Solo Street Brawl skipped the initial click on a kill tie. Four later clicks confirmed on their first attempts across two deaths, including recovery after a wipe. |
| [v11](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/11) | **Windows, v10.** A standard-match fallback at 3.9 s and partner at 4.2 s were two successful clicks. A separate match had five reported flickers, five clean entries and one unclear entry. The flickering entries each had one initial mod click. **Simulation.** Staggered buttons reproduced the double click. A 400 ms grace period avoided it across 900 delayed cases. This leaves the game’s initial camera unresolved. |
| [v12](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/12) → [v13](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/13) | **Simulation.** Read the watched countdown directly instead of inferring a revive from an item icon. **Windows.** A Hideout pause survived startup scrollback without a version. Repeat the version on entry and in the startup summary. |
| [v13 review](review-2026-12.md) → [v14](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/15) | **Simulation.** The first recovered clock read could select the wrong ally. Replays and missing markers could restart attempts or lose a manual choice. Ignored clicks plus a toggling button defeated a per-request cap. V14 preserves the session across brief gaps, reads the recovered clock immediately and bounds interrupted returns. PR 15 reports 2,700 simulated clock cases and 792 button/marker combinations. Release checks now compare both complete downloads and their labels. |

For each new result, record the date, client, variant, verified hash when available, action, observed result and next uncertainty. Label mock results, package inspection and Windows behavior separately. Link the relevant change, correct superseded claims explicitly and keep raw logs and player identities out of the repository.
