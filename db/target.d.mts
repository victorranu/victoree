export function isPracticeUrl(url: string): boolean
export function databaseTarget(options: { isLive: boolean; envFile?: string }): {
  url: string
  authToken: string | undefined
}
