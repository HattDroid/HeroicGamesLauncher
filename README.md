# Zero Game Launcher

A portable game launcher, currently for Windows, that gets out of the way when you
play.

It started as a fork of
[Heroic Games Launcher](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher)
and is now a full refactor of its code.

Same interface, same stores, same cloud save, cover art and Galaxy code.

Less memory in use while you play, TRULY portable with nothing to install and extra fixes.

**[Download the latest release](https://github.com/HattDroid/ZeroGameLauncher/releases/latest)**

> [!IMPORTANT]
> **When you update, keep the `data` folder!** It holds your logins, settings and
> library. Delete it and they are gone.

## Differences from Heroic

<dl><dd>

<details>
	<summary><b>Performance: memory and video memory are freed before your game starts</b></summary>

<dl><dd>

Some games pick their settings from the video memory that is free when they
start. Zero Game Launcher gives it back before they look and decide that your computer doesn't have enough GPU memory.

| When                            | What happens                                                        |
| ------------------------------- | ------------------------------------------------------------------- |
| You start a game                | The interface and the graphics process end **before** the game runs |
| The game ends                   | Both come back on their own                                         |
| You minimize or hide the window | Both are unloaded after about 10 seconds                            |
| You open the window again       | The interface loads again                                           |

Launches, downloads and cloud saves run in the backend, so they carry on without
the interface. Hardware acceleration stays on.

Measured on a real PC with a library of **1000+ games**:

| 1000+ games library              | Memory                  | Video memory |
| -------------------------------- | ----------------------- | ------------ |
| Heroic Game Launcher - Open      | about 1 GB              | about 650 MB |
| Zero Game Launcher - Open        | about the same, at 1 GB | about 500 MB |
| Heroic Game Launcher - Minimized | about 740 MB            | about 256 MB |
| Zero Game Launcher - Minimized   | 112 MB                  | about 40 MB  |

**Minimized, Zero uses about 85% less memory and 84% less video memory than
Heroic.** Open, it uses about the same memory and 23% less video memory.

Browser games run inside the launcher, so nothing is unloaded when you start one.

</dd></dl>

</details>

<details>
	<summary><b>Really portable: everything stays in one folder</b></summary>

<dl><dd>

- Settings, logins, caches and logs are in `data`, next to `Zero.exe`.
- New games go to `Games`, next to `Zero.exe`, unless you pick another folder.
- Move the folder or change the drive letter, and saved paths are updated at the
  next start.
- Nothing to install, and no `heroic://` registration on the computer.

`data` holds your store logins, so do not share that folder. Games can still
write their own saves and settings to the Windows profile.

</dd></dl>

</details>

<details>
	<summary><b>More room: the sidebar floats</b></summary>

<dl><dd>

Only a slim strip of icons takes up space. The sidebar opens over the page when you
point at it, or reach it with the keyboard or a controller. Click the pin at its top
to keep it open next to the page.

</dd></dl>

</details>

<details>
	<summary><b>Console mode: controller battery, and it can remember where you were</b></summary>

<dl><dd>

- The battery of your controller is shown at the top left. Bluetooth controllers
  that report a percentage show it, others only show a rough level.
- Turn on **Remember console mode** in the settings, and Zero starts in console mode
  if it was open when you quit.

</dd></dl>

</details>

<details>
	<summary><b>Fixes: .bat games, the Stop button, moving games and more</b></summary>

<dl><dd>

- Sideloaded `.bat` files start again. They stopped working in Heroic 2.22.2
  ([#5926](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/issues/5926)).
- Stop ends the game itself, not only the program that started it.
- A game can't be moved into its own folder anymore, and a move or repair that
  failed is reported as failed.
- A damaged settings file no longer keeps the app from starting.
- GOG and Epic playtime from offline sessions is no longer dropped after 6 hours.
- Search finds titles in any alphabet, with or without accents.
- Zoom, Humble and itch.io downloads and installs can be cancelled, and leave nothing
  half installed behind.
- Uninstalling with "remove settings" really removes the settings and logs of the game.
- The screen stays awake until the last running game ends, not the first one.
- Two controllers no longer repeat each other's buttons, and controllers are not read
  at all while a game has the focus.
- GOG games stay on the beta branch you chose, and can go back to the main one.
- Pausing a GOG or Epic update no longer reports it as finished, and cancelling an
  update doesn't offer to delete the installed game.
- When Steam refuses to start a game, the reason is shown instead of nothing.
- A Steam cloud save conflict you dismiss stays marked as open, and is no longer
  reported as solved.
- Removing a sideloaded game also removes its shortcuts.
- Uninstalling a game no longer complains about Steam running when the game was
  never added to it, and a failed uninstall is no longer reported as done.
- Environment variables work for GOG, Amazon and Zoom games on Windows.
- Importing a backup keeps sideloaded games in the library, and restoring a save backup
	works.
- Humble games stay in the library when Humble can't be reached for a moment.
- Quitting during a download only ends Zero's own download, no longer the one of a
	Heroic running next to it.
- The Modify window of a GOG game says when its info can't be loaded, instead of
	loading forever.
- PlayStation 5 controllers show their own button pictures.
- The Epic, itch.io and Steam login windows can be used with a controller.
- Store pages open logged in.
- Several settings described something else than what they do. All of their texts can be
  translated now.

</dd></dl>

</details>

<details>
	<summary><b>Leaner: the same features with much less code</b></summary>

<dl><dd>

- Every file was gone through: less code, fewer files and fewer dependencies.
- Texts live in one file per language instead of three, and nowhere else.
- One log viewer for games, installs and the app. It follows new lines, wraps and
  copies.
- Store commands, disk checks and launchers run directly on Windows, without starting
  PowerShell each time.
- Lists are drawn and refreshed only where something changed.

</dd></dl>

</details>

</dd></dl>

## Get started

<dl><dd>

<details>
	<summary>How to run Zero Game Launcher</summary>

<dl><dd>

1. Download `Zero-Windows-Portable.zip`.
2. Unzip it anywhere writable, a USB drive included.
3. Run `Zero.exe`. It is not signed, so Windows may show a warning.

</dd></dl>

</details>

<details>
	<summary>How to update</summary>

<dl><dd>

**To update, keep your `data` folder:**

1. Quit the launcher from the tray icon.
2. Unzip the new version over the old folder and replace the files.
3. Do not delete `data` (logins, settings, library) or `Games` (installed games).
   The zip contains neither, so both stay as they are.

If you prefer a new folder, move `data` and `Games` into it before the first start.

</dd></dl>

</details>

</dd></dl>

## Bring your data from Heroic

<dl><dd>

<details>
	<summary>One script, run once</summary>

<dl><dd>

**It is fully automated: run one script, once, and you are done.** Nothing to copy,
edit or set up by hand.

Quit Heroic from the tray icon, then double-click `import-from-heroic.bat`, next to
`Zero.exe`. It shows what it copies, from where and to where.

The script copies your Heroic logins, settings, library and playtime from
`%APPDATA%\heroic` into Zero's `data` folder, and corrects the saved paths.

- Your Heroic setup is only read. Heroic keeps working as before.
- If Zero already has data, it is renamed to `data\heroic.backup-<date>` first, so
  you can go back to it.
- Your games are not moved or downloaded again. Zero starts them from the folder
  they are already in.
- New games keep going to the folder you used in Heroic. To use Zero's `Games`
  folder instead, change the default install path in the settings.

</dd></dl>

</details>

</dd></dl>

## Removed

- Installer and auto updater
- `heroic://` links. New game shortcuts open `Zero.exe` directly.
- The Community section of the sidebar: documentation, Discord and donations
- Usage statistics, and the GOG and Humble affiliate links and their prompts
- Linux, macOS and Windows ARM builds. They are not built right now, but will be
  eventually.

## License

GPL-3.0, see [COPYING](COPYING). This is an unofficial project based on Heroic,
not affiliated with the Heroic team. Credit for Heroic goes to its contributors.
