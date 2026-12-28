import { shell } from '../assets/shell.js';
import { createStack } from '../assets/stack.js';

const g = shell({ id: 'stack', name: 'Qbix Stack', help: 'Tap to drop the block. Line it up to keep the tower wide.' });
const c = document.createElement('canvas');
c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
g.stage.append(c);
const game = createStack(c, {
  onScore: n => g.setScore(n),
  onOver: n => g.over('Tower down', `You stacked ${n} ${n === 1 ? 'block' : 'blocks'}.`),
});
g.onRestart(game.restart);
g.stage.addEventListener('pointerdown', () => { if (!g.isOver) game.tap(); });
addEventListener('keydown', e => {
  if (e.code === 'Space' && !e.repeat && !g.isOver && !e.target.closest('button,a')) { e.preventDefault(); game.tap(); }
});
