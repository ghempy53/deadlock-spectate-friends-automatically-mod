# Auto Spectate Friends for Deadlock

[**Download auto-spectate.vpk**](./auto-spectate.vpk?raw=true)

When you die, the camera follows the first living member of your party in alphabetical order. If no party member is alive, it follows the first living teammate alphabetically. When the person you're watching dies or disconnects, the mod checks your party again before choosing another teammate.

For example, if you queue with **Zoe** and **Mia** and your other teammates are **Alex**, **Ben** and **Lily**, the order is **Mia → Zoe → Alex → Ben → Lily**. Anyone dead or disconnected is skipped.

## Install

1. Close Deadlock and download the VPK above.
2. In [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), open **Mods Library → Add Local Mod** and drop in the VPK.
3. Name it **Auto Spectate Friends**, enable it and launch the modded game.

No keys or settings need to change. To remove it, disable the mod and restart Deadlock. Other mods that replace `panorama/layout/citadel_hud_top_bar.vxml_c` can conflict.

## What to expect

- Party priority uses the game's **InParty** marker. Steam friends outside your current Deadlock party have the same priority as other teammates.
- Names come from the scoreboard. Sorting ignores case, with tied names ordered left to right on the top bar.
- You can switch players manually. A friend respawning won't interrupt a living target. If the team is wiped, the mod waits for someone to come back. It stops when you respawn.
- Deadlock can keep the death camera for a few seconds. The mod checks for the watched portrait, retries a missed switch and can step through teammates with **Next Player** if it still sees the wrong player.

## Compatibility and testing

Built for [Deadlock client 6913](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf). The simulated HUD tests and package checks pass. **Live match testing is still needed** to confirm party detection and camera switching during respawn.

For a private match check, join with two friends and another teammate whose name sorts before theirs. Die while all three are alive. Check the first friend's camera, then the second friend's when the first dies, then the other teammate's when both friends are dead. Check that you regain control on respawn. If the camera doesn't change, look for `[Auto Spectate]` in the F7 console.

## Build from source

Use Node.js 20+, Python 3.11+ and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, put the executable in `.tools/`, or set `MODLOCK` to its path.

```sh
node --test
python3 tools/build.py
```

The build downloads and verifies the [stock top bar layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar.xml), adds a single script include, compiles the two resources and checks both by decompiling them. The output is `auto-spectate.vpk`.

After a client update, compare the layout, [player states](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css) and [spectator commands](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/DumpSource2/commands.txt). If the layout changed, update the revision and SHA-256 in `tools/build.py` and refresh the cached XML in `build/spectate/`.
