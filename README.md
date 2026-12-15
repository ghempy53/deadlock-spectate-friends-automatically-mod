# Auto Spectate Friends for Deadlock

[**Download Auto Spectate**](./auto-spectate.vpk?raw=true) · [**Download Sandbox Check**](./auto-spectate-sandbox-check.vpk?raw=true)

**Enable only one VPK at a time.** Both versions spectate teammates and log to F7. Sandbox Check also displays a live status panel below the top bar wherever that HUD is visible.

When you die, the camera follows the first living member of your party in alphabetical order. If no party member is alive, it follows the first living teammate alphabetically. When the person you're watching dies or disconnects, the mod checks your party again before choosing another teammate.

For example, if you queue with **Zoe** and **Mia** and your other teammates are **Alex**, **Ben** and **Lily**, the order is **Mia → Zoe → Alex → Ben → Lily**. Anyone dead or disconnected is skipped.

## Install

1. Close Deadlock and download the version you want to use.
2. In [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), open **Mods Library → Add Local Mod** and drop in the VPK.
3. Name it **Auto Spectate Friends** or **Auto Spectate Sandbox Check**. Disable the other version, enable the one you're testing and launch the modded game.

No keys or settings need to change. To remove it, disable the mod and restart Deadlock. Other mods that replace `panorama/layout/citadel_hud_top_bar.vxml_c` can conflict.

## Test in Sandbox without friends

Enable **Sandbox Check**, enter Hero Sandbox and look just below the top bar.

| What you see | What it means |
| --- | --- |
| No panel | Check that Sandbox Check is enabled, the top bar is visible and no other mod replaces it. |
| Amber `LAYOUT ONLY` that stays on screen | Deadlock loaded the layout, but the script hasn't updated the panel. |
| `RUNNING` with an advancing timer | The script is updating the HUD. Read the second line for its current state. |
| `HUD ready. Local player alive.` | The script found your player portrait. |
| `Waiting for…` | The script is waiting for the indicated panel, marker or game state. |

This checks loading and player detection. Testing party priority and camera switches requires living teammates and a death. Switch back to the standard VPK after testing to remove the panel.

## What to expect

- Party priority uses the game's **InParty** marker. Steam friends outside your current Deadlock party have the same priority as other teammates.
- Names come from the scoreboard. Sorting ignores case, with tied names ordered left to right on the top bar.
- You can switch players manually. A friend respawning won't interrupt a living target. If the team is wiped, the mod waits for someone to come back. It stops when you respawn.
- Deadlock can keep the death camera for a few seconds. The mod checks for the watched portrait, retries a missed switch and can step through teammates with **Next Player** if it still sees the wrong player.

## Reading the F7 console

Search the console for `[Auto Spectate]`. The script starts when Deadlock loads the top bar, which may happen after the main menu. During startup it repeats the current HUD status once after eight seconds so you can find it after other loading messages.

| Message | What it tells you |
| --- | --- |
| `Loaded. Diagnostics v2.` | This version of the script started. |
| `Waiting for…` | The message identifies the missing HUD panel, local player marker, names or other condition. |
| `HUD ready. Local player alive.` | The script found your portrait and is watching for a death. |
| `Living teammates 4. InParty 2.` | Of four available teammates, two have the party marker. Counts exclude you. |
| `Chose` and `Requesting` | The mod picked a portrait and asked the game to switch. |
| `Confirmed` or `Already watching` | The HUD identifies the chosen player as the current target. |
| `Could not confirm` | The message explains why the mod stopped retrying. |

If you see no startup line after the top bar appears, check that the mod is enabled and another mod hasn't replaced the same layout. For troubleshooting, copy the filtered lines from one death through respawn. The diagnostics use portrait numbers and counts and omit player names and Steam IDs.

## Compatibility and testing

Built for [Deadlock client 6913](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf). The simulated HUD tests and package checks pass. **Live match testing is still needed** to confirm party detection and camera switching during respawn.

For a private match check, join with two friends and another teammate whose name sorts before theirs. Die while all three are alive. Check the first friend's camera, then the second friend's when the first dies, then the other teammate's when both friends are dead. Check that you regain control on respawn. If the camera doesn't change, look for `[Auto Spectate]` in the F7 console.

## Run the offline tests

Run `node --test` from this directory with Node.js 20 or newer. The tests simulate the HUD, including all 243 combinations of five teammates being alive, dead or disconnected. They also check what gets logged when the HUD loads late or a camera request goes unanswered. No game, party, network access or Modlock installation is needed for these tests.

## Build from source

Use Node.js 20+, Python 3.11+ and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, put the executable in `.tools/`, or set `MODLOCK` to its path.

```sh
python3 tools/build.py
```

The build verifies the [stock top bar layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar.xml) and adds the same script to both versions. It decompiles both packages and checks that only the Sandbox Check layout contains the status panel before writing `auto-spectate.vpk` and `auto-spectate-sandbox-check.vpk`.

After a client update, compare the layout, [player states](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css) and [spectator commands](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/commands.txt). If the layout changed, update the revision and SHA-256 in `tools/build.py` and refresh the cached XML in `build/spectate/`.
