// Runs inside YouTube's page, right after mixer.js: scripts/extension.mjs puts both into the extension as one script.
// page.js passes on what the pop-out wants; a page nobody mixes anything for is never touched.
import { attachMixer, cleanSettings, NEUTRAL } from './mixer.js'

let settings = NEUTRAL
let mixed = false
const neutral = (s) => Object.keys(NEUTRAL).every((k) => s[k] === NEUTRAL[k])
function apply() {
  if (!mixed && neutral(settings)) return
  const video = document.getElementById(location.pathname.startsWith('/shorts/') ? 'shorts-player' : 'movie_player')?.querySelector('video')
  if (!video) return
  mixed = true
  attachMixer(video).set(settings)
}
addEventListener('popout-mix', (e) => {
  try { settings = cleanSettings(JSON.parse(e.detail)) } catch { return }
  apply()
})
addEventListener('loadeddata', apply, true) // also a page that made its video only now
