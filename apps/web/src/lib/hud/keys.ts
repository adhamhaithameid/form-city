import { msg } from '../i18n/msg';
/** The key that goes down. */
export const downKey = () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl');
import type { ExploreId } from '../city/camera/types';

/** How to move with a keyboard, for each way to move. The help on the screen and the list of keys show the same words. */
export const MOVES: Record<ExploreId, string> = {
  walk: msg('W A S D to walk, Shift to run, Space to jump, drag to look'),
  car: msg('W and S to drive, A and D to steer, Space to brake, Shift for more speed'),
  bird: msg('W to fly, A and D to steer, Space to go up, {down} to go down, Shift for more speed')
};
