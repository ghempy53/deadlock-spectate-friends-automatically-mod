# Auto Spectate evidence

## Current checkpoint

### v22 camera diagnostics · 31 December 2026

Standard v22 is 86,881 bytes, SHA-256 `c3555c55323efb62e95147c3f84ec924912fe07c8222ace52aff712cc372312a`. The rebuilt archive matched byte for byte. Only the script changed from v21 at `ee68cb2`. All 235 HUD tests passed on source and again on the decompiled script. All ten PowerShell install checks passed.

The simulator covered listener rejection, acceptance of a made-up event, failed cleanup, ignored requests, conflicting indicators, manual changes and replaced portraits. [Private bot tests](testing.md#camera-priority-tests) require a separate choice for each death. The simulator supplies the responses. Whether the game accepts either event or honors an early selection remains unknown.

### Solo Street Brawl · v21

PR #25 merged at `ee68cb2`. The player was Grey Talon. On death 1 the player saw Dynamo and the tied lead required no click. Flicker was unspecified. On death 2 the player reported a very fast flash to Lady Geist. On death 3 they saw Dynamo briefly before Lady Geist. Both times the marker and bar showed Dynamo before a single request to Lady Geist. The marker matched after 88 ms on each death. Neither request retried. The timing measures sampled feedback, so the duration of each visible flash remains unknown.

### v21 Camera Settings switch · 30 December 2026

Game → Camera Settings now includes a native Auto Spectate switch. It starts on. Off cancels pending selections, retries and wipe requests. Turning it back on while dead waits for the next death. The setting survives menu rebuilds and script reloads on the same HUD. Persistence across a new HUD depends on optional local storage.

Standard v21 is 73,309 bytes, SHA-256 `2e0d254b6dd596260a6b4240552caf38db1190198160b3408907eee5b43692ff`. Only the script changed inside the archive versus `bc0f219`. The rebuild matched byte for byte. All 219 HUD tests passed on both source and decompiled script, plus ten install checks. In a separate simulation, both the native snippet and fallback matched the pinned Settings row and switch panel types, order and classes. Windows appearance, input and storage remain unverified.

### v20 on main · 29 December 2026

PR #24 merged at `bc0f219` with the same tree as the tested commit `bf2bbd6`. The root download from main matched both Git blobs and the tested package byte for byte. The downloaded script decompiled to the exact v20 source and passed all 208 HUD tests. The player reports installation on Windows. The installed hash, loaded version and gameplay remain unverified.

In a simulated full wipe, an exception reading either `player_selected` or `wants_scoreboard` could erase a valid observation of another dead hero on v19. The local request was skipped. v20 separates the camera signals from the optional flags and skips formatting while waiting for wipe feedback. Tests cover both failures with a marker, a bar, conflicting evidence on self and an unknown camera, followed by the first living return. No Windows occurrence is established. This does not explain the ranked entry flashes.

Standard v20 is 65,431 bytes, SHA-256 `dd48a8a7fb1c239e76db2aed42a5a11bab74e83bc8cb2b0ca89b504aaae4630b`. The rebuild matched byte for byte. Only the script changed inside the archive versus `815fa13`. All 208 tests passed on source and again on the decompiled script, plus ten installation checks.

### Solo ranked · v19 · 28 December 2026 (local)

All nine death intervals identified v19 and ended on local respawn. Gameplay build 10932, revision 11368517. The installed hash is unknown. The opening scoreboard showed Doorman, Haze (local), Billy, Warden, Deadman Danny and Yamato. F7 locked slots 2 and 1 as lane partners. Times are the clock at death detection. The initial HUD column uses the marker and spectate bar immediately before a request or at the already-selected check. The player reported only the first two transitions. Manual input is unknown.

| Death | Time | Living allies | Initial HUD | Selection and reason | Entry requests | Player report |
| --- | --- | ---: | --- | --- | ---: | --- |
| 1 | 2:23 | 5 | Doorman, bar collapsed | Doorman, lane | 0 | Doorman, clean |
| 2 | 4:08 | 4 | Doorman | Doorman, lane | 0 | Doorman, clean |
| 3 | 9:03 | 3 | Haze | Doorman, lane | 1 | Unknown |
| 4 | 10:00 | 5 | Haze | Deadman Danny, 3 kills | 1 | Unknown |
| 5 | 11:58 | 5 | Yamato | Deadman Danny, 3 kills | 1 | Unknown |
| 6 | 14:11 | 5 | Billy | Deadman Danny, 4 kills | 1 | Unknown |
| 7 | 16:07 | 5 | Haze | Deadman Danny, 4 kills | 1 | Unknown |
| 8 | 18:25 | 5 | Haze | Deadman Danny, 4 kills | 1 | Unknown |
| 9 | 19:10 | 4 | Billy | Deadman Danny, 4 kills | 1 | Unknown |

**Death 6.** At +20.319 seconds Danny died, 16.611 seconds after dispatch. Yamato led the four remaining living allies with two kills. The second request selected her and matched the bar after 79 ms. This was a new selection after target loss.

**Camera evidence.** All eight requests confirmed on the first attempt in 79–104 ms. All 27 early samples showed both indicators on the selected target. No retries, HUD gaps, wipes or mod errors were logged. The different living targets before entry on deaths 5, 6 and 9 resemble earlier flashes. Without visual reports the log cannot establish whether any were visible.

### Solo Street Brawl · v19 · 28 December 2026 (local)

F7 identified v19 on four deaths. Gameplay build 10932, revision 11368517. The installed hash is unknown. The scoreboard establishes portrait order only — Infernus, Silver, Grey Talon (local), Lash. Use F7 for availability at selection. The player reported the visible outcomes independently. No party priority appeared. The first three intervals ended on local respawn, the fourth at postgame.

| Death | Player report | F7 evidence |
| --- | --- | --- |
| 1 | Silver, clean entry | Infernus and Silver alive. Silver led 2–1 and was already selected. No entry click. At +13.551 s Silver died. One request to sole survivor Infernus matched the bar after 94 ms. The visual handoff was unreported. |
| 2 | Lash, clean entry, extensive manual switching | All three alive. Infernus and Silver tied at four kills each, Lash had three. The tie left control to the game. Zero requests, nine observed changes. Six have individual details. The final manual target is unknown. |
| 3 | Lash → Infernus, one flicker, stayed on Infernus | Both alive. Infernus led 4–3. One entry request, no retry. Both indicators stayed on Infernus in every recorded follow sample. |
| 4 | Self in spawn, clean, game ended | Only Lash alive at detection. He died while waiting for spectator mode. Wipe detected at +1.829 s. No activation on Lash or self before postgame. No first return observed. |

**Death 3.** Both indicators showed Lash when the button first appeared ready at +3.724 s from detection. It was hidden 18 ms earlier with the next frame already requested. The click shared the first spectator signal poll. The bar named Infernus after 102 ms while living Lash remained marked. The marker matched at 113 ms. Both still matched 34, 77, 114 and 150 ms after confirmation. The client logged Lash then Infernus camera poses. No gap, reversal, retry or mod error was logged. This supports an initial handoff and cannot measure visible duration or exclude a change between samples.

**Local comparison.** With the reported death 3 HUD transitions and sample times supplied to the mock, the decompiled v19 and local v20 scripts each reproduced all 23 mod lines from local death detection through respawn after the numbered header. Intermediate poll times were modeled. Starting on Infernus yielded no request. A simulated reversal spanning the first two early checks appeared in both traces without adding a click. This checks the decisions and diagnostics only.

### v19 Windows startup · 28 December 2026

PR #23 merged at `815fa13`. The main download matched the reviewed v19 package. F7 reported v19 paused in the Hideout at startup and after eight seconds. The installed hash is unknown. The solo Street Brawl above followed this startup check.

### v19 HUD recovery and camera diagnostics · 28 December 2026

The updated Standard package is 64,855 bytes, SHA-256 `d52f67694d47ad1d0018edb139e22ec7e1e3112a943a5a96d64f7d1833245ff0`. The checker distinguishes it from the earlier local v19 below. The rebuild matched byte for byte. Compared with v18 at `fd96b25`, only the script changed inside the two-file archive. All 207 HUD tests passed on source and on the decompiled package, along with ten installation checks. See the solo Street Brawl and ranked results above for Windows gameplay evidence.

**HUD recovery.** In simulation, six brief top bar outages caused eight requests for an ignored click and could erase a manual choice. With the same valid bar and local player, v19 preserves the choice and limits that case to two attempts. A different owner, expiry, disconnect or respawn cannot resume the old request.

**Pending selection.** An 8 ms gap during a pending click could request another hero before feedback arrived. Tests used 35 start offsets across 4, 8 and 16 ms frame intervals. At each offset a one-frame hide, an 8 or 40 ms hide and a brief omission from the same row each caused a second request in the earlier build. The revised package made one request in all 140 cases. A separate 35 manual changes survived. Prolonged loss, death and disconnect still allowed fallback. The six ranked entry scenarios below retained the same targets and dispatch times as v16 and v18 across 2,700 simulations.

**F7 limits.** The earlier trace could miss both indicators switching away for 100 ms between confirmation and the first ordinary follow poll. The new passive samples detected an injected reversal between 20 and 100 ms. Selection still yielded to a persistent living camera change on the normal follow poll. The earlier ranked flashes had no logged retry, target loss or session restart. The new fixes address separate reproducible switches. The first visible frame and the effect on those flashes remain unknown.

### Earlier local v19 candidate · 28 December 2026

A separate simulation exposed two unnecessary switches **after** confirmation. With a living party member in portrait 1, the HUD briefly hid that portrait while the camera stayed there. v18 requested 2 and then 1 again. It could also override a manual choice made during the gap. No such loss was logged in the ranked match below.

v19 keeps the verified choice for one ordinary follow poll if only the portrait disappears. A different living camera wins immediately. A death, disconnect, removed card, explicit dead camera or a second consecutive hidden sample gets no further grace. Hidden cards remain ineligible for activation. A stale bar can still resemble a manual choice. Spectator entry, priority and polling are unchanged.

- Across 450 simulations with an 8 ms hide at 150 offsets and 4, 8 and 16 ms frame intervals, 24 hides crossed a follow poll. v18 issued 48 extra requests. v19 issued none. These are deliberately constructed cases, not an estimate of how often the HUD hides a card on Windows.
- Replaying the six initial HUD states below at the same 450 offsets and frame combinations produced identical targets and dispatch times on v16 (`e5d0141`), v18 (`fd96b25`) and v19. Each made 1,800 requests in 2,700 entries. A separate 180 cases varied the party return on death 5 with and without a preceding manual choice. All three versions agreed. The model supplies button availability and independent bar and marker feedback. It never observes rendered frames.
- Standard `auto-spectate.vpk` is 58,482 bytes, SHA-256 `3c1c52bda94e05ee01d537d7fb2aedaa7ff76c71988b7a0a4617e1d7aebdf2ca`. The rebuild matched. Only the script changed inside the VPK. All 188 HUD tests passed on source and again on the decompiled script, plus ten install checks. Windows behavior is unverified.

### Ranked with one party member · v18 · 28 December 2026

F7 recorded six complete v18 deaths through respawn, revision 11368517. The installed file hash is unknown. The allied row was Lash (party and lane partner), Grey Talon (local), Warden, Rem, Rat King and Drifter. The screenshot at 19:40 shows Lash after death 4. It does not show the start of that transition.

Times are the clock at death detection. The initial HUD column reports the portrait marker and spectate bar immediately before the action. Both agreed unless indicated. The last column is the player's independent report. Confidence is high in the logged choices and reported outcomes. The first visible hero and manual input were unreported. No separate camera changes were logged.

| Death | Time | Living allies | Initial HUD | Expected and confirmed | Entry clicks | Bar / marker after click | Visible transition |
| --- | --- | ---: | --- | --- | ---: | --- | --- |
| 1 | 5:33 | 5 | Lash, bar collapsed | Lash, lane | 0 | Already selected | Missed |
| 2 | 8:25 | 5 | Lash | Lash, lane | 0 | Already selected | Missed |
| 3 | 14:51 | 5 | Rem | Lash, only party member | 1 | 86 / 98 ms | Flicker to Lash |
| 4 | 19:15 | 5 | Warden | Lash, only party member | 1 | 106 / 116 ms | Flicker to Lash |
| 5 | 23:30 | 4 | Grey Talon (self) | Drifter, 6 kills, Lash dead | 1 | 104 ms / later | Clean to Drifter |
| 6 | 35:04 | 4 | Rem | Lash, only party member | 1 | 112 / 125 ms | Flicker to Lash |

On death 5 a second request came **17.967 seconds later**, when Lash was alive again. That switch from Drifter to Lash matched the bar after 74 ms and the marker after 91 ms. Its visual outcome is unknown. All five requests in the match targeted living teammates and succeeded on the first attempt. The team never wiped.

The last hidden-button samples before deaths 3, 4 and 6 were 20, 15 and 22 ms before readiness. The mod already requested the next frame. It dispatched on the first usable poll with 0–1 ms of work. Native camera pose logs also mention the initial hero and then Lash. The script buffers its messages, so log order alone cannot locate a rendered frame.

The leading explanation is a brief view of Deadlock’s first living choice before the requested one appears. This happened with a single click even on an older build with the same lane pairing. v17 death 3 was clean despite a different initial living hero. Its 94 ms bar response was slower than the 86 ms on flickering v18 death 3. A request count or a time threshold cannot classify a visible flash. The pinned controls establish no safe earlier selection. Keep manual input and timing intact. A clip showing a switch back **after** the requested hero appears would point to a different failure.

### v18 baseline

**v18 living teammates · 20 December 2026.** The requested rule removes the short revival hold. A full wipe permits one request on the local portrait if another dead player is still selected. The first living teammate observed takes priority on return. The ranked match above confirmed that flickering persists. Acceptance of local activation during a wipe remains unverified.

**Offline verification.** Standard `auto-spectate.vpk` is 57,498 bytes, SHA-256 `80286efbaffbe16e2234199e0fc6a30f4f636fe01d954d09aaca9e5f65336c72`. The rebuild matched byte for byte. Against v17 at `69f3570`, the script changed and the layout and both paths stayed the same. All 183 HUD tests passed on source and again on the decompiled script, plus ten install checks.

An additional 8,100 simulated wipes covered early and late Standard play and Street Brawl at 150 offsets and 4, 8 and 16 ms frame intervals. The model varied the default camera, ignored local clicks, a blocked first return, local respawn and manual input. No activation targeted a dead ally. In 23 separate scenarios outside wipes, v18 matched each of v16 and v17 across 20,700 pairs per baseline, including 18,900 activation times and targets and 2,700 manual switches per comparison. These simulations control the timing and the HUD response.

**Interrupted party return.** A mock exposed a separate failure in the first local v18 build at `3b42667`. A friend returned, received a request while alive, died 64 ms later and became the marked target at 96 ms. The mod kept waiting for the dead friend even though a confirmed living teammate remained available. The revised v18 cancels the pending switch and can resume that living teammate once for each dispatched return. The same attempt limit applies through intermittent death flags. Tests cover current and remembered members, late bar or portrait changes, ignored requests, a second interrupted request, manual control and local respawn.

### Solo ranked · v17 · 20 December 2026

The solo player confirmed v17 before clearing F7. The log contains seven complete v17 death intervals through respawn. The client reported build 10973, revision 11359858. The installed VPK hash is unknown. Allied portraits from left to right were Pocket, Kelvin, Silver, Lady Geist, Haze (local) and Drifter. The 12:23 screenshot shows Pocket after death 4. Pocket had six kills at selection and seven by the screenshot.

Times are the clock at death detection. The two hero columns are HUD readings. The player reported the visible outcome independently. The first visible hero and manual input were not reported. No later camera changes were logged. Confidence is high for the logged actions and each reported transition. The logs cannot identify individual rendered frames.

| Death | Time | Living allies | Initial HUD | Expected and confirmed | Clicks | Bar / marker after click | Visible transition |
| --- | --- | ---: | --- | --- | ---: | --- | --- |
| 1 | 5:51 | 5 | Drifter | Drifter, lane | 0 | Already selected | Missed |
| 2 | 8:01 | 5 | Pocket | Drifter, lane | 1 | 101 / 110 ms | Flicker |
| 3 | 9:57 | 4 | Drifter | Pocket, 5 kills | 1 | 94 / 108 ms | Clean |
| 4 | 12:08 | 5 | Lady Geist | Pocket, 6 kills | 1 | 100 / 115 ms | Flicker |
| 5 | 18:26 | 4 | Lady Geist | Pocket, 7 kills | 1 | 106 / 117 ms | Missed |
| 6 | 23:27 | 5 | Haze (local) | Pocket, 7 kills | 1 | 94 ms / later | Clean |
| 7 | 24:50 | 3 | Kelvin | Pocket, 8 kills | 1 | 104 / 116 ms | One flicker |

Drifter was the locked lane partner. Death 3 crossed 10:00 while the mod waited for spectator mode. Only Pocket received a request. Deaths 3–7 logged zero party contenders. All six requests targeted living allies on the first observed usable poll, with 0–1 ms of work before dispatch. Each confirmed on the first attempt. On death 6 the local marker persisted when the bar first named Pocket. The next follow sample showed both on Pocket.

All three flickers started with HUD indicators on a different living teammate. The client also logged camera pose loads for that teammate before the request and the chosen hero afterward. Clean death 3 had the same pattern. Deaths 2 and 4 had all five allies alive. No short revive hold, wipe, retry or dead teammate selection appeared. No evidence connects the pending party bug to this match.

The three flickering entries had 18–22 ms gaps between the last two polls leading into activation and 100–104 ms to the first matching bar sample. The two clean entries had gaps of 12–15 ms and a bar match at 94 ms. Five labeled transitions cannot establish a timing threshold. Keep the existing timing. An offline reconstruction varied six offsets and three frame intervals for each logged entry, supplying the HUD responses. Both v17 and revised v18 matched all 126 expected initial choices and click counts per version. This checks selection only.

### v17 baseline

**v17 diagnostic build · 20 December 2026.** The [Standard trace](testing.md#camera-behavior) records button readiness, poll gaps, the activation call, two independent HUD indicators and the first ordinary follow polls. The separate Sandbox Check package has been retired. The solo ranked observations above establish that flicker can still occur.

**Offline verification.** `auto-spectate.vpk` is 50,986 bytes, SHA-256 `1b2a5bcfd7e8c38a96ffdb2d739377d429ed2b1d1d74f15c63faebc95e797aff`. The build reproduced exactly. The two paths and decompiled layout matched Standard v16 at `e5d0141`. The packaged script matched source. All 163 HUD tests passed on each, along with ten checker tests.

A separate local comparison swept 24 scenarios at 300 offsets and 4, 8 and 16 ms frame intervals. Across 21,600 pairs, both scripts produced the same targets and times for 19,800 activations and the same 4,051,868 poll timestamps. All 2,700 manual switch cases retained the choice. With the death 7 lineup and assumed party slots 5 and 6, all 900 simulated entries from 3 made one request to 5. The mock supplies the clock, button state and HUD response. This comparison cannot quantify live performance or rendered flicker.

### Game 7 · Standard with two Steam friends · 20 December 2026

The tester continued from the v16 installation. No F7 capture was saved for this match. Version, hash, client build, party flags, activation counts, confirmation times and manual input are unverified. Times and eligibility at the exact instant of entry are unknown. The screenshot may include other HUD mods.

| Death | Player observation | What can be checked |
| --- | --- | --- |
| 1–5 | Visual outcomes unknown | No per-death evidence. |
| 6 | Definite flicker | Both heroes unknown. |
| 7 | Viscous (3) flashed before Silver (5) | At 31:05 the local portrait (4) showed seven deaths. The HUD was on Silver. Portraits 1, 3, 5 and 6 appeared alive. Silver led with 16 kills against 6 for portrait 6. Both a party comparison of 5 and 6 and a team comparison would favor 5. |
| 8 | Flicker to Silver | First hero and availability unknown. |

The screenshot supports the settled view on death 7. It cannot identify the first HUD target, the selection rule used or the source of the flash.

### Completed v16 Street Brawls · 20 December 2026

Both matches used Standard v16 on Windows, gameplay build 10932, revision 11359858. F7 confirmed the script version. Installed hashes were unverified. The solo match came first. These results are separate from Game 7.

| Match | Player observations | F7 evidence |
| --- | --- | --- |
| Game 10, solo | Clean on deaths 1, 3, 4 and 5. Death 2 flickered to Dynamo. | Ties skipped the initial click on 1 and 3. The reported sole kill lead on 1 could not be checked. On 2, both indicators showed Paige before one click to Dynamo. On 4 the camera was already on sole survivor Paige. On 5 the mod waited through a wipe for Paige to return. Seven clicks including five after target deaths. |
| Game 9, one party ally | Deaths 1, 2, 4, 8 and 9 flickered. Clean on 6 and 7. Uncertain on 3 and unknown on 5. | The party ally won all seven eligible entries. With that ally unavailable, 2 went to Ivy then Mirage, and 5 went to sole survivor Mirage. Ten clicks including three after target deaths. |

All 17 activations confirmed on the first attempt and all 14 deaths ended in a stop on local respawn. For each of the six reported flashes, both HUD indicators identified another living ally before one entry click. On party death 1 the button was blocked, then ready 13 ms later. On the other four party flickers the first spectator signal and the click decision shared a poll. This motivates tracing the transition without adding a delay or a second activation.

### v16 party memory baseline

**v16** keeps Standard party priority for the current match after a party marker disappears. Rejoining allies still have to be alive and connected. Street Brawl continues to use current party markers. The [checker](../tools/Check-AutoSpectate.ps1) recognizes both v16 packages. Windows verification of the reconnect behavior is pending.

In a local reconstruction of Game 6, the mock supplied the nine initial roster states and watched targets, compatible scores, and a 30-second disconnect followed by a missing marker. V15 reproduced the nine logged initial choices. V16 kept the same first five, then chose 1 on all four remaining entries, requiring no click on 6 or 8. Separate mock tests removed the markers across 1,024 combinations of party membership and living status. The sole party survivor won without a score read. These simulations exercise target selection and cannot establish the rendered camera.

### Ranked play on v15 · 20 December 2026

Three Windows matches with [PR 19](https://github.com/ghempy53/deadlock-spectate-friends-automatically-mod/pull/19), Standard reported, revision 11359682. The installed hash was unverified. Across 18 spectator entries, the HUD confirmed all 12 initial clicks and five later switches on the first attempt. Each later switch followed a watched teammate’s death.

| Match | Player observations and F7 evidence |
| --- | --- |
| Game 4, three entries | Death 1 was clean with no click. On death 2 the spectate bar confirmed two successive targets while the portrait marker still identified the previous dead player. On death 3 the player saw 3 flash before 1. Both indicators showed 3 before the only click to 1. The bar showed 1 after 90 ms and both agreed after 101 ms. |
| Game 5, six entries | Deaths 3 and 5 flickered from another living ally to party portrait 5. On deaths 4 and 6 both indicators initially showed the dead local player. The bar confirmed 5 after 97 and 94 ms respectively. The player was unsure about flicker on death 4 and saw it on death 6. A separate 2.9 s local Rejuvenator revival reported by the player ended before spectating began. |
| Game 6, nine entries | The first four were clean. Deaths 1–2 were already on lane partner 6. Deaths 3–4 each needed one click to party portrait 1. Both indicators initially showed the dead local player, and the bar confirmed 1 after 103 and 99 ms. On death 5 the HUD showed 4 before the click to 1. |

In Game 6 the player reported that the party ally disconnected for about 30 seconds and rejoined. The client logged a party departure after death 5. On deaths 6–9 the mod found no living `InParty` marker despite portrait 1 being alive. Scores selected 2, 2, 3 and 3 respectively. On deaths 6 and 8 the HUD was already on 1 before the mod clicked the score leader. On death 9 the mod returned to 1 only as the sole survivor. The party event alone cannot identify who disconnected or why the marker disappeared.

The similar HUD timings on clean and flickering entries cannot establish how long a different hero appeared on screen. A local revival leaves the separate question of a watched teammate’s short revival open.

### Ranked play on v14 · 19 December 2026

The first two Windows matches ran in one session, Standard reported, installed hash unverified. The logs include revision 11359682. The tester reported four visible flickers in eleven deaths. All nine button activations, including one after a target died, had first-attempt HUD confirmation. Each flicker had a single initial click in the poll that first detected spectator state.

| Match | Player observations and F7 evidence |
| --- | --- |
| First, six deaths | First four clean. Already on lane portrait 4, then party 1 when 4 died. The next three started on or switched to 1. Death 5 had two living allies and no party survivor. HUD showed 2 before the click to 5 by souls. On death 6 the player saw dead allies flash. The mod found no watched living portrait and clicked only the sole survivor, 2. Postgame followed. |
| Second, five deaths | Party portrait 1 won each time. The third death needed no click. Visual results for the first three were unreported. Both reported flickers had four living allies. Death 4 showed no prior living marker. Death 5 showed 2 before the click to 1. |

A third v14 match had 12 spectator entries. The four reported flickers each involved one initial click. On death 9 the player switched manually after confirmation and the mod made no further attempts. A separate three-second local death indicator cleared before spectating began.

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
