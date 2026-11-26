<script setup>
// Small equaliser icon that switches the ambient sound on and off.
// The sound itself is started by the intro (IntroGate.vue).
import { setSound, sound } from '../fx/sound'
</script>

<template>
  <button
    class="sound"
    :class="{ playing: sound.playing }"
    :aria-pressed="sound.playing"
    :title="sound.playing ? 'Sound off' : 'Sound on'"
    @click="setSound(!sound.playing)"
  >
    <span class="sr-only">Ambient sound</span>
    <i></i><i></i><i></i><i></i>
  </button>
</template>

<style scoped>
.sound {
  position: relative;
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  width: 32px;
  height: 32px;
  padding: 9px 6px;
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
  transition: transform 0.25s ease, color 0.2s;
}
.sound:hover {
  color: var(--text);
  transform: scale(1.25);
}
i {
  width: 2px;
  height: 6px;
  background: currentColor;
  transition: height 0.3s ease;
}
i:nth-child(2) {
  height: 11px;
}
i:nth-child(3) {
  height: 8px;
}
i:nth-child(4) {
  height: 13px;
}
/* struck through while the sound is off */
.sound::after {
  content: '';
  position: absolute;
  left: 5px;
  right: 5px;
  top: 50%;
  height: 1.5px;
  background: currentColor;
  transform: rotate(-38deg);
  transition: opacity 0.2s;
}
.playing::after {
  opacity: 0;
}
.playing {
  color: var(--text);
}
.playing i {
  animation: bar 1.1s ease-in-out infinite alternate;
}
.playing i:nth-child(1) {
  animation-duration: 0.9s;
}
.playing i:nth-child(2) {
  animation-duration: 1.4s;
  animation-delay: -0.4s;
}
.playing i:nth-child(3) {
  animation-duration: 1.1s;
  animation-delay: -0.7s;
}
.playing i:nth-child(4) {
  animation-duration: 1.6s;
  animation-delay: -0.2s;
}
@keyframes bar {
  from {
    height: 3px;
  }
  to {
    height: 14px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .playing i {
    animation: none;
    height: 10px;
  }
}
</style>
