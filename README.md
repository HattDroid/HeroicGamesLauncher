# Heroic, portable for Windows

A fork of [Heroic Games Launcher](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher)
reduced to one thing: a Windows x64 build that lives entirely in its own folder.

## Use

1. Download `Heroic-Windows-Portable.zip` from the releases page.
2. Unzip it anywhere writable, a USB drive included.
3. Run `Heroic.exe`.

To keep an existing setup, quit Heroic and run [`import-config.bat`](import-config.bat)
next to the portable `Heroic.exe`. It copies `%APPDATA%\heroic` and leaves the
original untouched.

## What is different

- Settings, logins, caches and logs are in `data`, new games go to `Games`,
  both next to `Heroic.exe`. Stored paths follow when the folder moves or the
  drive letter changes.
- Sideloaded `.bat` files start again
  ([#5926](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/issues/5926)).
- The interface is unloaded about 10 seconds after the window is hidden or
  minimized, and loads again when you open it. Games, downloads and cloud
  saves keep running.
- Starting a game minimizes Heroic and unloads the interface before the game
  runs. It comes back when the game ends.
- Heroic draws without the graphics card, so it leaves video memory to games.
  Start `Heroic.exe --gpu` to turn hardware acceleration back on.
- Desktop shortcuts start `Heroic.exe` directly. The `heroic://` protocol is
  not registered on the computer.
- No installer, no auto updater, no Linux or macOS builds.

`data` holds your store logins, so do not share that folder. Games can still
write their own saves and settings to the Windows profile.

## Release

Push a tag starting with `v`. The workflow builds, tests the packaged app and
publishes the zip.

## License

GPL-3.0, see [COPYING](COPYING). All credit goes to the Heroic Games Launcher
contributors.
