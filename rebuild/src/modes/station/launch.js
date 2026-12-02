// The Launch button (S9, S80): the one button the owner approved, at the bottom of the station. It stays dark and
// does nothing until space exists (R7); then it takes you out in your ship with your crew.
import { button } from '../../core/ui.js';

export function addLaunch(ui, onLaunch = null) {
  const node = button('🚀', () => onLaunch?.(), { class: onLaunch ? 'launch' : 'launch dark' });
  if (!onLaunch) node.setAttribute('disabled', '');
  ui.append(node);
  return node;
}
