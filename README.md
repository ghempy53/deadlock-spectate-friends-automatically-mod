# Auto Spectate Friends for Deadlock

When you die, Auto Spectate uses Deadlock’s own spectator controls to follow a teammate. You can switch manually at any time. The mod stops when you respawn.

[**Download auto-spectate.vpk from main**](https://raw.githubusercontent.com/ghempy53/deadlock-spectate-friends-automatically-mod/main/auto-spectate.vpk)

## Who you’ll watch

- **Standard matches** favor your lane partner before 10:00. The mod pairs adjacent allied portraits and remembers the pair at 1:00.
- **After 10:00 or without a partner**, living party members come first, then other teammates. Most kills wins, with souls breaking ties. Steam friends outside your party count as regular teammates.
- **Street Brawl** uses the same party priority and compares kills alone. A tie for the lead leaves the camera to you and Deadlock.

With only one teammate alive, that teammate wins the selection regardless of score or party. Deadlock may briefly show another teammate first. The mod waits through short revives of up to three seconds when it can read the timer.

## Install on Windows

1. Close Deadlock. Save any older Auto Spectate VPK outside the game folders.
2. Place **one** download in your configured `Deadlock\game\citadel\addons` folder. Rename it to a free numbered filename such as `pak92_dir.vpk`. Keep unrelated files in place.
3. Start Deadlock and play normally. The standard version adds no HUD panel. Mods that replace the base HUD can conflict.

To remove it, close Deadlock and move that VPK outside the game folders. Restore your saved copy to roll back.

## Optional troubleshooting

If the camera flashes to another hero, [the F7 guide](docs/testing.md#camera-behavior) shows how to compare the first view with the final target. You can play normally without opening the console.

In the Hideout, filter F7 for `[Auto Spectate]` and look for `Loaded. Diagnostics v15.` The separate [Sandbox Check v15](https://raw.githubusercontent.com/ghempy53/deadlock-spectate-friends-automatically-mod/main/auto-spectate-sandbox-check.vpk) shows `V15 / LAYOUT ONLY` until the script updates it to `V15 / RUNNING`. Use it **in place of** the standard download.

[Install help and testing](docs/testing.md) · [Playtest history](docs/history.md) · [Development and builds](docs/development.md)
