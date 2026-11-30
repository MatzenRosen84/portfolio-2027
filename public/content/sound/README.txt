Sound files for the site
========================

Drop the files in here with exactly these names. So far the two music
files are played: music/ambient.mp3 on the site and music/game.mp3 in the
game, fading into each other. All effects are generated in the browser, in
the key of the track that is playing (site: G minor, game: C minor). If a
track is replaced by one in another key, its key note in src/fx/audio.js
(TRACKS) has to follow.

Format: MP3 (or M4A), 44.1 kHz. Music in stereo at about 128 kbit/s,
effects in mono at about 96 kbit/s. Trim silence at the start of every
effect, otherwise it plays late.

music/
  ambient.mp3      Background of the main page. Should loop without a click;
                   1 to 2 minutes is enough.
  theme.mp3        The overall theme (slow organ, long swells). Loops as well.
  game.mp3         Optional: its own music for the game. Without it the theme
                   keeps playing.

site/
  planet.mp3       Swoosh when the camera flies to a planet (about 1 s).
  dive.mp3         Longer swoosh for the dive into a project (about 1.5 s).
  back.mp3         Optional: flying back out to the overview.
  enter.mp3        Optional: pressing Enter at the very beginning.
  hover.mp3        Optional: very short and quiet, for planets and thumbnails.

game/
  engine.mp3       Ship engine, a steady hum that loops.
  boost.mp3        Boost (Shift) kicking in.
  laser.mp3        Own shot. Short, it plays several times a second.
  enemy-laser.mp3  Optional: shot of an enemy fighter.
  hit.mp3          Own ship is hit, a shield is lost.
  boom.mp3         An enemy or asteroid is destroyed.
  ship-lost.mp3    Own ship is destroyed.
  hole-near.mp3    Black hole pulling, a low rumble that loops while close.
  hole-fall.mp3    Being torn into the black hole (about 1.3 s).
  scan.mp3         The scan beam running over a planet, loops while scanning.
  discovered.mp3   Planet found.
  pickup.mp3       Repair cell collected.
  start.mp3        Optional: Start pressed, the dark layer is sucked in.

Keep a line here for every file that needs a credit (CC BY), with title,
author, source and licence. The credits go on the imprint page.

Credits
-------
music/ambient.mp3: "Vast Interstellar Atmosphere" (artist, source and licence: to be filled in)
music/game.mp3: "Deep Space Drones" (artist, source and licence: to be filled in)
