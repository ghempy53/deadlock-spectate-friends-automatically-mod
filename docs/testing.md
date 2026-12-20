# Install help and testing

For normal play, install only [auto-spectate.vpk](../README.md#install-on-windows). You can play without opening the console or running a checker. The steps below answer separate questions. Stop as soon as you find the first unexpected result.

## Which file is installed?

With the game closed, keep one copy across all loaded folders, including `game\citadel\addons` and `game\citadel\custom`. Check for doubled extensions such as `.vpk.vpk`. Move older copies outside the game folders. Keep unrelated mods in place.

- For a [manual install](https://gamebanana.com/tuts/17942), use a configured addons folder and a free numbered filename. If you already use [Deadlock Mod Manager](https://docs.deadlockmods.app/using-mod-manager/library#add-local-mods), choose **Mods Library → Add Local Mod** and enable one version. Check for duplicates from a prior manual install.
- To identify a renamed file, run `Get-FileHash -Algorithm SHA256 -LiteralPath '.\pak92_dir.vpk'` in its folder, substituting the actual filename. Compare the **full** hash with the [checker’s list](../tools/Check-AutoSpectate.ps1). A matching hash identifies the file. Check startup separately.
- If the file is unclear, review the optional [read-only Windows checker](../tools/Check-AutoSpectate.ps1). Choose **Copy raw file** and paste the complete block into PowerShell. Set the path at the top first for a different Steam library. It reads `gameinfo.gi`, numbered VPK indexes and relevant loose files in the two folders. It checks slot 92 specially, even if someone else uses that number.
- `No verified Sandbox Check` is expected with Standard. On `HOLD`, identify unknown files or overlaps before changing anything. A v2 top-bar package and a v3+ base HUD package can coexist without a path collision. `OVERLAP [Base HUD]` means multiple providers. A stylesheet alone cannot replace a layout. The [expected search order](https://github.com/Slush97/grimoire/blob/e3d60e9ae40d741bc3f7048a072f8e9780e426ca/docs/multi-folder-addon-overflow.md#L49-L58) is a community reference. File inspection cannot prove what the running game loaded.

## Did the script start?

Filter F7 for `[Auto Spectate]`. The script prints its version at startup, on entering the Hideout and in the eight-second startup summary when no death is active. A paused Hideout is normal. A missing early line can mean the console scrolled.

For a HUD loading issue, temporarily replace Standard with [Sandbox Check](../README.md#optional-troubleshooting). Enter Hero Sandbox and look below the top center of the HUD.

| What you see | What it establishes |
| --- | --- |
| No panel | Check the variant, installed file and base HUD providers first. |
| Persistent amber `LAYOUT ONLY` | The layout appeared. The script has yet to update this panel. |
| `RUNNING` with advancing seconds | The script updates the panel. A separate match clock shows it read the top bar. |
| `Waiting for…` | The second line identifies the missing element or state. |
| `HUD ready. Local player alive.` | The script found your portrait. A friendly bot should increase the portrait count. |

To test the button without friends, add a friendly hero bot and allow an enemy bot to kill you once. Leave the camera alone and read **Last death** after respawning. A friendly bot cannot test party membership. Switch back to Standard after diagnosis.

## Camera behavior

With **Standard alone**, use one natural death. After the camera settles, switch manually to another living teammate. If a death replay interrupts, check who you are watching when it ends. Did your choice hold while that ally stayed alive? If the replay never occurred, leave that part open.

For an unexpected switch, report the mode, what appeared on screen and only the relevant `[Auto Spectate]` lines from `Local death detected` through respawn. Omit names and unrelated logs. Compare these stages before changing a setting.

| Filtered F7 text | Interpretation |
| --- | --- |
| `Lane partner locked`, `InParty`, `Ranked by`, `Chose` | The mod read the roster or selected a target. Compare the six positions at 1:00. To check scores, leave Tab closed until the camera settles, then compare with the scoreboard. |
| `Waiting for lane partner button` or `Waiting for spectator mode` | The selected control has yet to become usable. A living partner gets up to 400 ms from the first usable alternative. |
| `First click attempt`, `Before activation`, `Activating` | Count actual attempts and check the earlier watched portrait. A reported delay of 0 ms can still coincide with visible flicker. |
| `Already watching` or `Confirmed` | The HUD showed that target. Only the latter follows a click on that portrait. Compare with what the camera actually showed. |
| `Unconfirmed`, `Could not confirm`, `Activation failed`, `HUD read failed` | Separate missing feedback from a thrown activation or an unreadable panel. Keep the reported stage and error type. |
| `Keeping watched teammate` or `Last death` | A watched countdown of 0–3 seconds can pause selection for at most four seconds. The summary measures from detected death to observed respawn, including an intervening replay when the session survives. |

Before 10:00 the mod can return from an automatic fallback when the partner becomes available. A score change alone leaves a confirmed choice in place. Standard matches skip an incomparable stat, then keep a tied leader on screen or use the leftmost tied portrait. Street Brawl skips the click for a tied lead or missing kill counts among multiple contenders. After a team wipe the mod waits for someone to return.
