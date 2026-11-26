// One ambient sound for the whole site, shared by the intro and the icon in
// the header. Browsers only allow sound after a click, tap or key press, so
// setSound(true) has to be called from one of those.
import { reactive } from 'vue'
import { Ambient } from './ambient'

const ambient = new Ambient()

export const sound = reactive({ playing: false })

export function setSound(on) {
  if (on === sound.playing) return
  try {
    if (on) ambient.start()
    else ambient.stop()
    sound.playing = on
  } catch (err) {
    console.warn('Ambient sound is off:', err)
  }
}

// quiet while the tab is in the background
let paused = false
document.addEventListener('visibilitychange', () => {
  if (document.hidden && sound.playing) {
    paused = true
    ambient.stop()
  } else if (!document.hidden && paused) {
    paused = false
    if (sound.playing) ambient.start()
  }
})
