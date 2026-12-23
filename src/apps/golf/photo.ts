const LONGEST_EDGE_PX = 1600
const JPEG_QUALITY = 0.82

/**
 * Shrinks a photo before it is sent, which also strips its location data.
 * @returns JPEG as base64, without the data: prefix
 * @throws when the browser cannot open the file as a picture
 */
export async function photoToBase64(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, LONGEST_EDGE_PX / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY).split(',')[1]
}
