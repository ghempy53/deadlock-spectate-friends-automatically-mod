# Auto Spectate Friends for Deadlock

[**Download Auto Spectate**](./auto-spectate.vpk?raw=true) · [**Download Sandbox Check**](./auto-spectate-sandbox-check.vpk?raw=true)

**Use only `auto-spectate.vpk` for normal play.** It logs to F7 automatically without adding anything to the HUD. Sandbox Check is an optional alternative that shows a status panel. Enable only one VPK at a time.

When you die, the mod looks at **living party members first**. If none are alive, it considers your other living teammates. Within either group, **most kills** wins and **most souls** breaks a tie. If the player you're watching dies or disconnects, the mod checks your party again.

For example, a party member with 8 kills and 12k souls takes priority over a party member with 7 kills and 20k souls. If both have 8 kills, the player with 20k souls wins. A teammate outside the party waits even with 15 kills.

## Check an existing manual install

If an earlier Sandbox Check showed no panel, **leave Deadlock closed or running as it is**. First open the [read-only Windows checker](./tools/Check-AutoSpectate.ps1), review the script, use GitHub's **Copy raw file** button and paste the whole block into PowerShell. It defaults to the usual Steam folder on C:. Edit the path at the top for other Steam libraries.

The checker reads the search order from `gameinfo.gi`, scans the numbered VPK indexes and relevant loose files in `game/citadel/custom` and `game/citadel/addons`, and checks Auto Spectate against known SHA-256 hashes. It also checks slot 92 for a wrong file or double extension. It does not modify anything, contact a server or inspect the running game.

- **Sandbox Check v2** used the top bar. An earlier provider under `OVERLAP [Top bar]` can explain a missing badge and startup message. A stylesheet alone cannot replace a layout.
- **Sandbox Check v3–v9** use `base_hud.vxml_c`. If you see **HOLD**, an unknown build or an unexpected filename, resolve the reported issue before launching. Keep any unrelated VPKs intact.
- The checker lists numbered providers by [expected search order](https://github.com/Slush97/grimoire/blob/e3d60e9ae40d741bc3f7048a072f8e9780e426ca/docs/multi-folder-addon-overflow.md#L49-L58). This reports disk contents. Only a running game can establish which resources it loaded.

## Install one version

1. Close Deadlock before moving files. Back up any existing Auto Spectate version **outside** the game folders, including v2. The old and new packages can run at the same time if both are installed.
2. For a [manual install](https://gamebanana.com/tuts/17942), place one VPK directly in your configured mod folder. Use a free numbered name such as `pak92_dir.vpk`, with exactly one extension. Preserve any existing file until you have identified it. Never replace files in the stock game directory.
3. If you use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods) instead, use **Mods Library → Add Local Mod** and enable only one version.
4. To remove the mod, move its VPK outside the game folders or disable it, then restart. No key bindings change.

## Test in Sandbox without friends

With **Sandbox Check v9** installed, enter Hero Sandbox and look below the top center of the HUD. You can check startup without dying.

| What you see | What it means |
| --- | --- |
| No panel | Stop here. Check the installed hash, search paths and base HUD conflicts. |
| Amber `V9 / LAYOUT ONLY` persists | The layout appeared but the script hasn't updated the panel. |
| `V9 / RUNNING` with advancing seconds | The script is updating the display. An additional match clock confirms it read the top bar. |
| `Waiting for…` | The second line identifies the missing panel or state, even if the top bar is absent. |
| `HUD ready. Local player alive.` | The script found your portrait. |

Add a friendly hero bot using Testing Tools. When the team portrait count increases, let a bot kill you once. Leave the camera alone. After respawning, read **Last death** for the time the HUD showed you dead and the result.

- **Confirmed** or **Already watching** means the HUD reported the chosen portrait. Check that the camera actually followed it.
- **Unconfirmed** means the mod sent the click but saw no matching watched portrait. **Waiting for spectator mode** means the HUD never exposed a usable button before respawn.
- **HUD read failed** includes the step and error type. **Activation failed** means the click event threw an error. For troubleshooting, share that one line and whether the camera moved.

A friendly bot tests teammate selection. Party priority needs a party marker. Switch back to the standard VPK after testing to remove the panel.

## What to expect

- Party priority uses the game's **InParty** marker. Steam friends outside your current Deadlock party have the same priority as other teammates.
- If anyone in the comparison has an unreadable kill count, the mod compares souls instead. If souls are missing or tied among the remaining candidates, it uses alphabetical order, ignoring case, then portrait position from left to right. An unnamed teammate outside the party needs a numeric souls value to qualify.
- Changes to kills or souls never interrupt a living target. The mod reads the top bar without opening the scoreboard. Abbreviated souls totals can produce ties.
- You can switch players manually. A friend respawning won't interrupt a living target. If the team is wiped, the mod waits for someone to come back. It stops when you respawn.
- The mod sends a [Panorama mouse activation](https://github.com/UnExploration/deadlock-ai-mod-kit/blob/7979fd937b268aeac51b7f9fbbb393cbfb81cfbe/docs/11-panorama-api.md#L63) to the selected ally's [spectate button](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L122) when available. It checks the HUD for confirmation and retries once after a second if needed. It never moves the cursor, opens the scoreboard or sends a console command.

## Reading the F7 console

After the match, open F7 and search for `[Auto Spectate]`. Both versions record the same events. Each completed death ends with one `Last death` summary when the HUD shows you alive again.

| Message | What it tells you |
| --- | --- |
| `Loaded. Diagnostics v9.` | This version of the script started. |
| `Waiting for…` | The message identifies the missing HUD panel, local player marker, names or other condition. |
| `HUD ready. Local player alive.` | The script found your portrait and is watching for a death. |
| `Living teammates 4. InParty 2.` | Of four available teammates, two have the party marker. Counts exclude you. |
| `Ranked by kills. Kills 10. Souls 21500.` | The deciding stat and selected teammate's displayed scores. Missing values show as `unavailable`. |
| `Chose` | The mod picked a party member or teammate. |
| `Before activation / 4.2s / Watching portrait 2.` | The HUD showed portrait 2 just before a click, 4.2 seconds after death detection. A missing marker is reported separately. |
| `Activating` | The mod tried to click the selected portrait. |
| `Confirmed` or `Already watching` | The HUD identifies the chosen player as the current target. |
| `Could not confirm` | The message explains why the mod stopped retrying. |

For example, `Last death / 10.5s / Confirmed portrait 4 via SpectatorTarget.` means the HUD showed you dead for 10.5 seconds and confirmed portrait 4. If the camera behaved unexpectedly, share the filtered lines from `Local death detected` through respawn. The mod omits player names and Steam IDs.

## Compatibility and testing

Built for [Deadlock client 6913](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/steam.inf). The [base HUD](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/base_hud.xml) contains the game HUD, which [owns the top bar](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud.xml#L244). A [community playtest on an earlier client](https://github.com/Hantu-Raya/Deadlock-mods-collection/blob/37754dee28d941ace51008c214e3cd10aa25ed30/observer_hud/docs/research/spike-injection.md#L1-L18) found that map loads rebuild the top bar. The mod discards pending camera actions when the bar changes. Mods that replace the base HUD can still conflict. A Street Brawl test of v5 confirmed teammate selection and switching after the watched teammate died. V6 ignores names left on a [collapsed spectator bar](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/hud.css#L2264-L2274) between deaths. V7 playtests confirmed party priority, fallback after the party member died and manual switching. One Street Brawl death briefly showed a different teammate before the switch.

V9 checks the [portrait button](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css#L461-L471) every [HUD frame](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/scripts/async.js#L5-L17) from 3 to 5 seconds after death detection while waiting to spectate. It also checks each frame for up to a second after a click so it can recognize a quick manual switch. Deadlock controls when the button becomes available and may already have displayed another player. The visible transition still needs a live check.

V9 reads [kills](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L86-L98) and [souls](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml#L29-L32) from each portrait. The game can hide those labels. To check live values, leave Tab closed until the camera settles, then compare the scoreboard with the `Ranked by` line in F7.

## Run the offline tests

Run `node --test` from this directory with Node.js 20 or newer. The tests simulate the HUD, including all 243 combinations of five teammates being alive, dead or disconnected. They also simulate a short death with a late spectator button at every millisecond offset in the 300 ms polling interval, missing name and spectator data, manual changes, ignored clicks and recovery after HUD errors. The entry test covers 150 timing offsets at each of three simulated frame intervals (4, 8 and 16 ms). The mock supplies the clock, HUD states and click responses. No game, party, network access or Modlock installation is needed for these tests.

Run `python3 tests/test_install_check.py -v` with Windows PowerShell or PowerShell 7 available to test the checker against temporary game folders and packaged VPKs. These tests verify that the checker leaves files unchanged.

## Build from source

Use Node.js 20+, Python 3.11+ and [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150). Put Modlock on your PATH, put the executable in `.tools/`, or set `MODLOCK` to its path.

```sh
python3 tools/build.py
```

The build verifies the [stock base HUD layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/base_hud.xml) and adds the same script to both versions. It decompiles both packages and checks that only the Sandbox Check layout contains the status panel before writing `auto-spectate.vpk` and `auto-spectate-sandbox-check.vpk`.

After a client update, compare the layout, [player states](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/citadel_hud_top_bar.css) and [portrait controls](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_hud_top_bar_player.xml). If the layout changed, update the revision and SHA-256 in `tools/build.py` and refresh the cached XML in `build/spectate/`.

When publishing new VPKs, add their printed SHA-256 hashes to the checker and rerun its tests. Keep the prior hashes so the checker can identify older installs.
