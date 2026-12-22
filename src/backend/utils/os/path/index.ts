import { extname, join } from 'path'
import { stat } from 'fs/promises'

const isWindows = process.platform === 'win32'
const separator = isWindows ? ';' : ':'

/**
 * Windows executables carry an extension that is usually left out when
 * referring to them (`powershell` is `powershell.exe` on disk)
 */
function possibleNames(executable: string): string[] {
  if (!isWindows || extname(executable)) return [executable]
  const extensions = process.env['PATHEXT'] || '.COM;.EXE;.BAT;.CMD'
  return extensions
    .split(';')
    .filter(Boolean)
    .map((extension) => executable + extension)
}

/**
 * Finds an executable on %PATH%/$PATH
 * @param executable The executable to find
 * @returns The full path to the executable, or null if it was not found
 */
async function searchForExecutableOnPath(
  executable: string
): Promise<string | null> {
  const pathVar = process.env['PATH'] ?? ''
  const names = possibleNames(executable)
  for (const path of pathVar.split(separator).filter(Boolean)) {
    for (const name of names) {
      const execPath = join(path, name)
      const stats = await stat(execPath).catch(() => null)
      if (stats?.isFile()) return execPath
    }
  }
  return null
}

/**
 * Helper function; useful if you just need to know whether an executable
 * exists and don't need its path
 */
const hasExecutable = async (executable: string) =>
  searchForExecutableOnPath(executable).then((res) => res !== null)

export { searchForExecutableOnPath, hasExecutable }
