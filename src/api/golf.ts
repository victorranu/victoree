import type { ScannedCard } from '../../shared/golf/scan'
import { sendJson } from './client'

export const scanCard = (imageBase64: string, playerNames: string[]) =>
  sendJson<ScannedCard>('/api/golf/scan', { body: { imageBase64, playerNames } })
