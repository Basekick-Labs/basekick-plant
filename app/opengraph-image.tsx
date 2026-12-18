import { OG_SIZE, renderOgImage } from '@/lib/og'

export const alt = 'Plant control room on Basekick: the Tennessee Eastman benchmark replayed from Arc, 52 tags, 20 faults, alarms against normal operation.'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function OpengraphImage() {
  return renderOgImage()
}
