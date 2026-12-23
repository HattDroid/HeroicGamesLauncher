/** Pretends to run on another system, and returns the one before */
export function overrideProcessPlatform(platform: string): string {
  const original = process.platform
  Object.defineProperty(process, 'platform', { value: platform })
  return original
}
