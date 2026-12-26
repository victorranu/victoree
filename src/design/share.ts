export interface Shared {
  /** Leave out to send only the link, so chat apps show its preview. */
  text?: string
  url?: string
  /** Sent along with the text where the phone can share pictures. */
  drawPicture?: () => Promise<File>
}

async function pictureFiles(drawPicture: Shared['drawPicture']): Promise<File[] | undefined> {
  if (!drawPicture) return undefined
  try {
    const files = [await drawPicture()]
    return navigator.canShare?.({ files }) ? files : undefined
  } catch (error) {
    console.warn('Sharing without the picture', error) // the text still says everything
    return undefined
  }
}

/** Opens the phone's share sheet, or copies the text where there is none. */
export async function share({
  text,
  url,
  drawPicture,
}: Shared): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text, url, files: await pictureFiles(drawPicture) })
      return 'shared'
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard.writeText([text, url].filter(Boolean).join('\n'))
  return 'copied'
}
