/** Opens the phone's share sheet, or copies the text where there is none. */
export async function shareText(
  text: string | undefined,
  url?: string,
): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text, url })
      return 'shared'
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard.writeText([text, url].filter(Boolean).join('\n'))
  return 'copied'
}
