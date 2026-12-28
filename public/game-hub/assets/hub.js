import { createStack } from './stack.js';
import { getBest, saveBest } from './shell.js';

function showBest() {
  document.querySelectorAll('.card').forEach(c => {
    const b = getBest(c.dataset.id);
    c.querySelector('.best').textContent = b ? `${c.dataset.label}: ${b}` : '';
  });
}
showBest();
addEventListener('pageshow', showBest); // refresh after coming back from a game

const score = document.getElementById('stackScore');
const hint = document.getElementById('stackHint');
const game = createStack(document.getElementById('stack'), {
  demo: true,
  onScore: n => { score.textContent = n; hint.textContent = n ? '' : 'Tap to drop the block'; },
  onOver: n => { saveBest('stack', n); hint.textContent = 'Tap to play again'; showBest(); },
});
// click, not pointerdown, so scrolling the page past the game never drops a block
document.getElementById('drop').addEventListener('click', () => game.tap());
