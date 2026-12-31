# Install help and testing

For normal play, install only [auto-spectate.vpk](../README.md#install-on-windows). You can play without opening the console or running a checker. The steps below answer separate questions. Stop as soon as you find the first unexpected result.

## Which file is installed?

With the game closed, keep one copy across all loaded folders, including `game\citadel\addons` and `game\citadel\custom`. Check for doubled extensions such as `.vpk.vpk`. Move older copies outside the game folders. Keep unrelated mods in place.

- For a [manual install](https://gamebanana.com/tuts/17942), use a configured addons folder and a free numbered filename. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), choose **Mods Library → Add Local Mod** and enable one version. Check for duplicates from a prior manual install.
- To identify a renamed file, run `Get-FileHash -Algorithm SHA256 -LiteralPath '.\pak92_dir.vpk'` in its folder, substituting the actual filename. Compare the **full** hash with the [checker’s list](../tools/Check-AutoSpectate.ps1). A matching hash identifies the file. Check startup separately.
- If the file is unclear, review the optional [read-only Windows checker](../tools/Check-AutoSpectate.ps1). Choose **Copy raw file** and paste the complete block into PowerShell. Set the path at the top first for a different Steam library. It reads `gameinfo.gi`, numbered VPK indexes and relevant loose files in the two folders. The number is an example. The checker identifies Auto Spectate by its files and hash.
- Look for `One verified Standard v22.` A retired Sandbox Check or older Standard package on an active path triggers `HOLD`. On `HOLD`, identify unknown files or overlaps before changing anything. A v2 top-bar package and a v3+ base HUD package can coexist without a path collision. `OVERLAP [Base HUD]` means multiple providers. A stylesheet alone cannot replace a layout. The [expected search order](https://github.com/Slush97/grimoire/blob/e3d60e9ae40d741bc3f7048a072f8e9780e426ca/docs/multi-folder-addon-overflow.md#L49-L58) is a community reference. File inspection cannot prove what the running game loaded.

## Did the script start?

Filter F7 for `[Auto Spectate]`. The script prints its version at startup, on entering the Hideout and in the eight-second startup summary when no death is active. A paused Hideout is normal. A missing early line can mean the console scrolled.

The current package has no test panel. If the version is missing, check the installed hash and competing base HUD files above.

## Camera setting

In a v22 match, open **Esc → Settings → Game → Camera Settings**. Compare **Auto Spectate** with the neighboring switches, including the label, spacing and hover background. Turn it off, then close and reopen Settings. Stop if the row is missing, duplicated, misaligned or fails to stay off.

While off, Deadlock can still move the camera. The mod should send no new portrait activations. An earlier click can still finish. Turning it back on while dead leaves that death under manual control. The next death after respawn uses normal selection.

## Camera priority tests

**Start in the Hideout.** With Auto Spectate on, open F7 and save the single `[Auto Spectate] Camera probe hideout` line. Stop there for the first check. No match, death or console command is needed. This check briefly registers listeners and removes them without asking the camera to move.

The expected control result is `controls=ok/rejected`. Deadlock recognized a known event and rejected a made-up one. If the controls differ or neither `top` nor `slot` says `ok`, stop. Even an `ok` only means the game accepted a listener.

### Optional follow-up in a solo private bot match

Only proceed after reviewing the Hideout result. Use a **solo private bot match**. In F7, check `Camera probe match` for the same controls, a recognized event and `solo=1`. The general `bots=1` flag alone will never enable a test. If those checks fail or the switch is missing, save the line and stop.

1. While alive, open **Esc → Settings → Game → Camera Settings**. Turn on **Test top bar after entry** if available. If only the slot test is available, use **Test player slot after entry**. Close Settings. On the next death, leave the camera untouched. Deadlock picks first, then the test tries once to switch to a different living teammate. Note the two heroes and keep the `Camera test` lines. Stop unless you saw that switch and F7 reports `result=switch-confirmed`.
2. After respawning in the same match, turn on **before entry** for the same option. It reuses the same teammate and number. On the next death, note the very first hero, any visible flash and the settled hero. Save the `Camera test` lines. Stop after this death.

Each switch starts off, expires after three minutes and covers one death. Switch it off while alive to cancel. During a test death Auto Spectate skips its normal clicks and retries, even if the test stops. Manual controls remain available. Ordinary selection resumes on the next unarmed death.

| F7 result | What it establishes |
| --- | --- |
| `switch-confirmed` | The marker and bar agreed on the requested alternative for at least 400 ms after entry. |
| `first-hud-match` | The first sampled marker and bar matched the early request and stayed there. Deadlock could have picked the same hero independently. F7 can miss a visible flash between polls. |
| `late-match` | At least one indicator showed another hero before both settled on the requested target. |
| `unconfirmed` or `stopped=…` | The test could not establish a stable result. Keep the reason and stop. |

## Camera behavior

With Auto Spectate on, observe one normal death. Note the death number, the first hero you see, the settled hero and whether the view switches back after settling. Save the full `[Auto Spectate]` lines from `Death` through `Local player respawned` before clearing F7. Include a short original-speed clip if one is available. One example is enough, even if clean.

If a full team wipe happens naturally while you’re dead, watch the transition from your own model to the first teammate back. Save the corresponding `[Auto Spectate]` lines through that switch or your respawn. If the camera stays on a dead teammate, note the hero and stop there. There is no need to force a wipe.

If a party member reconnects naturally in a Standard match, check the first death after 10:00 with that ally alive. Leave the camera untouched until it settles. If the ally is the only available party member, look for `rule=remembered/only` when the party marker is gone or `rule=party/only` when it is still present. Either `already` or a single confirmed click can be correct. Stop there. There is no need to disconnect deliberately.

For a separate replay check, switch manually to another living teammate after automatic selection. If a death replay interrupts, check whether the choice holds while that ally remains alive. Leave it open if no replay occurs.

### Interpreting the trace

Times are relative to the first poll that detected the death unless indicated otherwise. The console writes each poll’s messages after that poll’s camera decision. A screenshot can establish a settled hero. Neither a console timestamp nor a single screenshot measures how long another hero appeared.

| Filtered F7 text | Interpretation |
| --- | --- |
| `Auto Spectate off.` or `Auto Spectate on.` | Off ends the current session and cancels retries. A pending click can report `Feedback` with `end=stopped`. Disabled deaths do not start a session. |
| `Death` | The session number can reset on a script reload or paused game state. Use the version and `clockSeconds` to line it up with the scoreboard. A dash means the Standard clock was unavailable. |
| `Lane partner locked`, `InParty`, `Remembered`, `Ranked by`, `Chose` | `InParty` counts living contenders marked now. `Remembered` counts additional eligible allies recognized earlier in the match. A single party contender wins without a score comparison. |
| `Waiting for lane partner button` or `Waiting for spectator mode` | The selected control has yet to become usable. A living partner gets up to 400 ms from the first usable alternative. |
| `Camera +…ms` | Milliseconds from detected death. `wait` samples the lead-in, `before` captures the poll before a click and `pending` samples the wait for feedback. `already` required no click. `match after=…ms` measures from the latest attempt to the matching HUD read. |
| `Entry` | Compare the actual start-to-start gap (`pollGapMs`) with the requested delay (`scheduledMs`, zero for next frame). `lastWait` gives the prior portrait, reason and milliseconds since that observation. `rankAgeMs` is the age of the selection in this poll. |
| `contenders` | Each item gives the slot and group, then kills and souls. For example, `5p/16/39000,6p/6/-` means two party members. `p` is current party, `r` remembered party and `t` team. A dash is unread or unused. `Brawl skip` records the first tie or incomplete comparison. |
| `Dispatch` | Poll work measures time from poll start to the call. `callMs` measures the synchronous activation call. The game can update the HUD later. |
| `Feedback` | For each of the first four clicks, check how tracking ended, the number of update polls, first poll delay and largest gap. `firstMarkMs` and `firstBarMs` measure the first sampled match for each indicator after dispatch. Compare with `before` since either indicator could already have matched. `flushMs` measures the time spent writing buffered messages at the end of the dispatch poll. A dash means no match observed within the sample. |
| `Follow` | `sample=early` identifies three read-only checks requested at 35, 75 and 115 ms after the first confirmation or already-selected target. `afterMatchMs` is the actual offset. These lines print on the next normal poll. A stale HUD can stop them early. Ordinary follow lines still report the first and changed states on up to three polls. |
| `Gap` | `kind=hud` identifies a missing parent panel. `pending` and `follow` refer to a portrait before or after confirmation. Check for recovery, expiry or replacement. `durationMs` is measured from the first missing sample. Up to six lines per death. |
| `First click attempt`, `Before activation`, `Activating` | Count actual attempts and check the earlier watched portrait. A reported delay of 0 ms can still coincide with visible flicker. |
| `Already watching` or `Confirmed` | The HUD showed that target. Only the latter follows a click on that portrait. Compare with what the camera actually showed. |
| `Unconfirmed`, `Could not confirm`, `Activation failed`, `HUD read failed` | Separate missing feedback from a thrown activation or an unreadable panel. Keep the reported stage and error type. |
| `Team wipe` | All six allied portraits in Standard or four in Street Brawl showed death. Missing, hidden or disconnected players cannot establish a wipe. |
| `wipe, self only` or `Wipe feedback` | The first line records one attempt to return to your model. The second records the observed indicators if the wipe lasts long enough. Only gameplay can confirm the view. |
| `rule=first-return` or `Chose first return` | The first living teammate observed after a wipe wins even if a party member returns later. A living camera change takes precedence. |
| `Party target died before confirmation` | The friend was alive when selected and died during the switch. The pending request ended. A late camera change to that dead friend can trigger one return to the last confirmed living teammate. |
| `rule=resume-living` | A dead portrait reappeared after a confirmed living choice. The mod can request that same living choice once. A missing marker alone cannot trigger this. |
| `Last death` | The summary measures from detected death to observed respawn, including an intervening replay when the session survives. |

Before 10:00 the mod can return from an automatic fallback when the partner becomes available. From 10:00 an available party member can take over from an automatic non-party target. A manual choice stays in place. A score change alone leaves a confirmed choice in place. Standard matches skip an incomparable stat, then keep a tied leader on screen or use the leftmost tied portrait. Street Brawl skips the click for a tied lead or missing kill counts among multiple contenders unless the HUD still shows a dead player. If several allies return on the same poll after a wipe, the mod keeps a living target already on screen or takes the leftmost eligible portrait.

### Reading one camera sample

```text
Camera +3900ms before target=2 button=ready rule=team/only row=DLDDDD marks=1,4 bar=2 mode=1 selected=1 barState=open scoreboard=0
```

This constructed example has one living ally in slot 2. Two dead portraits carry the camera marker while the visible bar names 2. Compare with the next sample and what appeared on screen.

- `row` follows all allied portraits left to right, including your own. `L` is a living teammate, `D` a dead portrait and `X` another unavailable slot. `marks` lists every marked slot, even dead ones.
- `bar` reports a unique match across the row, `ambiguous` for duplicates, `unknown` for an unmatched name, `-` for no readable target and `?` for a read error. The console never prints the names. `mode` and `selected` track the HUD's spectator and player-selection classes.
- `rule` describes the latest selection. `only` means one contender in the eligible group. `tie` includes incomplete comparisons. `button=lane` means a lane wait. `button=-` means the poll did not need to check the control.
- `gate` gives the failed check when the selected button is absent, invalid, invisible, disabled or collapsed. A hidden control outside spectator mode or a lane wait can precede those checks. `barState` distinguishes a missing, inactive, collapsed or open bar. `scoreboard` reports the HUD’s scoreboard request flag. In v20, a question mark for `selected` or `scoreboard` means that optional flag could not be read. The camera markers and bar remain independent of those flags.
- Detailed logging is bounded. Short changes can fall between polls, especially during the normal 150 ms follow interval. The respawn line counts attempts and observed switches. A switch alone cannot identify manual input.
