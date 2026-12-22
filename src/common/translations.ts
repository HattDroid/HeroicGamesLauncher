import type { BackendModule, ResourceKey } from 'i18next'

/** Gives i18next the texts of a language, which are all in one file */
export function translationsFrom(
  readFile: (name: string) => Promise<string>
): BackendModule {
  const files = new Map<string, Promise<Record<string, ResourceKey>>>()

  const load = async (language: string) =>
    JSON.parse(await readFile(`${language}.json`)) as Record<
      string,
      ResourceKey
    >

  return {
    type: 'backend',
    init: () => undefined,
    read: (language, namespace, callback) => {
      const file = files.get(language) ?? load(language)
      files.set(language, file)
      file.then(
        (texts) => callback(null, texts[namespace]),
        (error: Error) => callback(error, null)
      )
    }
  }
}
