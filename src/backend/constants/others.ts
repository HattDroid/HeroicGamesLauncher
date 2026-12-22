import { GameConfigVersion, GlobalConfigVersion } from 'common/types'

export const currentGameConfigVersion: GameConfigVersion = 'v0'
export const currentGlobalConfigVersion: GlobalConfigVersion = 'v0'

/**
 * Get shell for different os
 * @returns Windows: powershell
 * @returns unix: $SHELL or /usr/bin/bash
 */
function getShell() {
  // Dont change this logic since Heroic will break when using SH or FISH
  switch (process.platform) {
    case 'win32':
      return 'powershell.exe'
    case 'linux':
      return '/bin/bash'
    case 'darwin':
      return '/bin/zsh'
    default:
      return '/bin/bash'
  }
}

const MAX_BUFFER = 25 * 1024 * 1024 // 25MB should be safe enough for big installations even on really slow internet

export const execOptions = {
  maxBuffer: MAX_BUFFER,
  shell: getShell()
}

export const epicLoginUrl = 'https://legendary.gl/epiclogin'
export const sidInfoUrl =
  'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/How-To:-Epic-Alternative-Login'
export const GITHUB_API =
  'https://api.github.com/repos/Heroic-Games-Launcher/HeroicGamesLauncher/releases'
export const discordLink = 'https://discord.gg/rHJ2uqdquK'
export const weblateUrl =
  'https://hosted.weblate.org/projects/heroic-games-launcher'
export const wineprefixFAQ = 'https://wiki.winehq.org/FAQ#Wineprefixes'
export const customThemesWikiLink =
  'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/Custom-Themes'
