# Auto Spectate Friends for Deadlock

When you die, Auto Spectate uses Deadlock’s own spectator controls to follow a teammate. You can switch manually at any time. The mod stops when you respawn.

[**Download auto-spectate.vpk from main**](https://raw.githubusercontent.com/ghempy53/deadlock-spectate-friends-automatically-mod/main/auto-spectate.vpk)

## Turn Auto Spectate on or off

Press **Esc** in a match and click **Auto Spectate · On** beside Quick Mute on the Settings row. The label shows the current setting. Auto Spectate starts **On** by default.

**Off** stops new camera requests and retries immediately. You keep control of the current view. Click again to turn it back on. If you’re already dead, automatic selection resumes on your next death.

The setting survives closing and reopening the menu. A new HUD or game restart may reset it to **On** if Deadlock doesn’t provide local storage.

## Who you’ll watch

- **Standard matches** favor your lane partner before 10:00. The mod pairs adjacent allied portraits and remembers the pair at 1:00.
- **From 10:00 or when your lane partner is unavailable**, the mod picks a living party member. If several are alive, it compares their kills and breaks ties by souls. If none are available, it ranks the remaining teammates the same way.
- **Street Brawl** prefers current party members and compares kills alone. A tie leaves your camera alone unless it still shows a dead player.

In Standard matches, teammates seen in your party keep priority for that match, even after a disconnect or party exit. The mod uses the in-game party marker. Steam friends who never appeared in your party count as regular teammates.

The mod only picks living teammates, even when you’re in a party. When the person you’re watching dies, it looks for someone alive right away, even during a short revive. Deadlock may briefly show another hero first.

If the HUD briefly disappears, the mod remembers your camera choice. A short portrait gap while a switch is underway also gives Deadlock time to finish the original request. You can still switch manually.

If your whole team dies, the mod tries to keep the camera on your own model until it sees the first teammate return. Deadlock controls whether it can show your model. The first teammate back takes priority over scores, lane and party.

## Install on Windows

1. Close Deadlock. Save any older Auto Spectate VPK outside the game folders.
2. Place **one** download in your configured `Deadlock\game\citadel\addons` folder. Rename it to a free numbered filename such as `pak92_dir.vpk`. Keep unrelated files in place.
3. Start Deadlock and play normally. Mods that replace the base HUD can conflict.

To remove it, close Deadlock and move that VPK outside the game folders. Restore your saved copy to roll back.

## Optional troubleshooting

If the camera flashes to another hero, [the F7 guide](docs/testing.md#camera-behavior) shows how to compare the first view with the final target. You can play normally without opening the console.

This test build writes extra camera details to F7. Filter for `[Auto Spectate]` and look for `Loaded. Diagnostics v21.` If you previously used Sandbox Check, move that copy outside the game folders. Only the standard download is needed.

[Install help and testing](docs/testing.md) · [Playtest history](docs/history.md) · [Development and builds](docs/development.md)
