// Sound on / off for the whole site, shared by the intro and the icon in the
// header. The sound itself is in audio.js. Browsers only allow sound after a
// click, tap or key press, so setSound(true) has to be called from one.
import { reactive } from 'vue'
import * as audio from './audio'

export const sound = reactive({ playing: false })

export function setSound(on) {
  if (on === sound.playing) return
  try {
    if (on) audio.start()
    else audio.stop()
    sound.playing = on
  } catch (err) {
    console.warn('Sound is off:', err)
  }
}

// quiet while the tab is in the background
let paused = false
document.addEventListener('visibilitychange', () => {
  if (document.hidden && sound.playing) {
    paused = true
    audio.stop()
  } else if (!document.hidden && paused) {
    paused = false
    if (sound.playing) audio.start()
  }
})
