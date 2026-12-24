import { msg } from '../i18n/msg';
import type { ExploreId } from '../city/camera/types';

/** How to move with a keyboard, for each way to move. The help on the screen and the list of keys show the same words. */
export const MOVES: Record<ExploreId, string> = {
  walk: msg('W A S D to walk, Shift to run, arrows or drag to look'),
  bike: msg('W and S to ride, A and D to steer'),
  car: msg('W and S to drive, A and D to steer'),
  drone: msg('W A S D to fly, E and Q for up and down, arrows to turn'),
  bird: msg('A and D to steer, drag to climb or dive')
};
