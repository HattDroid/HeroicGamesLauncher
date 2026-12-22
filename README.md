# Her

A small portable Windows launcher for Epic, GOG, Amazon and your own games.
Native window, no Electron, no browser engine, no installer, no background service.

## Use

1. Unzip anywhere writable, a USB drive included.
2. Run `Her.exe`. It needs .NET Framework 4.8, which is part of Windows 10 1903 and later and of Windows 11.
3. Use Accounts to log in, or Add game for an exe, bat, cmd, lnk or url file.

## Portable means portable

- Settings, logins, logs and helper data are in `data` next to the exe.
- Games install to `games` next to the exe unless you pick another folder.
- After a drive letter change or a folder move, stored game paths are found again at the next start.
- `data` contains your store logins. Do not share that folder.
- Games themselves can still write saves and settings to the Windows profile.

## Not included

- Cloud saves, achievements, overlays, cover art and Galaxy multiplayer.
- Automatic setup of redistributables such as Visual C++ or DirectX. Install them once if a game asks.
- GOG language choice. GOG games install in English.

## Release

Push a tag that starts with `v`. The workflow builds, tests and publishes the zip.

## Helpers

The zip contains unmodified builds of these separate programs, under their own licenses:

- https://github.com/legendary-gl/legendary
- https://github.com/Heroic-Games-Launcher/heroic-gogdl
- https://github.com/imLinguin/nile
