// Sound effects of the game. They are synthesised in src/fx/audio.js, in the
// key of the music, and follow the site's sound switch.
//   playSound(name): laser | enemy | boom | hit | pickup | found | fall | lost | win | start
//   gameSound(state): engine, black hole and scan, see gameState() in audio.js
export { game as playSound, gameState as gameSound } from '../fx/audio'
