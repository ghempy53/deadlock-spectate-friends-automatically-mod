# Auto Spectate Friends for Deadlock

When you die, Auto Spectate uses Deadlock’s own spectator controls to follow a teammate. You can switch manually at any time. The mod stops when you respawn.

[**Download auto-spectate.vpk from main**](https://raw.githubusercontent.com/ghempy53/deadlock-spectate-friends-automatically-mod/main/auto-spectate.vpk)

## Who you’ll watch

- **Standard matches** favor your lane partner before 10:00. The mod pairs adjacent allied portraits and remembers the pair at 1:00.
- **From 10:00 or when your lane partner is unavailable**, the mod picks a living party member. If several are alive, it compares their kills and breaks ties by souls. If none are available, it ranks the remaining teammates the same way.
- **Street Brawl** prefers current party members and compares kills alone. A tie for the lead leaves the camera to you and Deadlock.

In Standard matches, teammates seen in your party keep priority for that match, even after a disconnect or party exit. The mod uses the in-game party marker. Steam friends who never appeared in your party count as regular teammates.

With only one teammate alive, that teammate wins the selection regardless of score or party. Deadlock may briefly show another teammate first. The mod waits through short revives of up to three seconds when it can read the timer.

## Install on Windows

1. Close Deadlock. Save any older Auto Spectate VPK outside the game folders.
2. Place **one** download in your configured `Deadlock\game\citadel\addons` folder. Rename it to a free numbered filename such as `pak92_dir.vpk`. Keep unrelated files in place.
3. Start Deadlock and play normally. The standard version adds no HUD panel. Mods that replace the base HUD can conflict.

To remove it, close Deadlock and move that VPK outside the game folders. Restore your saved copy to roll back.

## Optional troubleshooting

If the camera flashes to another hero, [the F7 guide](docs/testing.md#camera-behavior) shows how to compare the first view with the final target. You can play normally without opening the console.

In the Hideout, filter F7 for `[Auto Spectate]` and look for `Loaded. Diagnostics v16.` The separate [Sandbox Check v16](https://raw.githubusercontent.com/ghempy53/deadlock-spectate-friends-automatically-mod/main/auto-spectate-sandbox-check.vpk) shows `V16 / LAYOUT ONLY` until the script updates it to `V16 / RUNNING`. Use it **in place of** the standard download.

[Install help and testing](docs/testing.md) · [Playtest history](docs/history.md) · [Development and builds](docs/development.md)
