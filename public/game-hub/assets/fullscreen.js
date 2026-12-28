// Full screen for the games. iPhone browsers may not allow it for pages; then every
// call here does nothing and the game simply plays in the normal window.
const root = document.documentElement;
export const canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);
export const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

export async function enterFullscreen(el = root) {
  if (!canFullscreen || isFullscreen()) return;
  try { await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen()); } catch { /* refused: keep playing in the window */ }
}
export async function exitFullscreen() {
  if (!isFullscreen()) return;
  try { await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()); } catch { /* already closed */ }
}
export function onFullscreenChange(fn) {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
}

// Browsers only allow full screen from a tap or key press, so use the first one.
// Only once per visit: a player who leaves full screen is not forced back.
export function fullscreenOnFirstPlay() {
  const go = e => {
    if (e.target.closest?.('a, .full')) return;
    if (e.type === 'keydown' && !/^(Arrow|[ wasd]$)/i.test(e.key)) return;
    removeEventListener('pointerup', go, true);
    removeEventListener('keydown', go, true);
    enterFullscreen();
  };
  addEventListener('pointerup', go, true);
  addEventListener('keydown', go, true);
}
