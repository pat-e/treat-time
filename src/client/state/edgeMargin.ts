import { readEdgeMargin, writeEdgeMargin } from './storage';

/**
 * Whether the board keeps away from the left and right edge of the screen, where Android listens
 * for its Back gesture. On by default there, and off everywhere else.
 */
export const edgeMarginEnabled = (): boolean =>
  readEdgeMargin() ?? /Android/i.test(navigator.userAgent);

/** The layout itself is in main.css. */
export const applyEdgeMargin = (on = edgeMarginEnabled()): void =>
  void document.documentElement.classList.toggle('edge-margin', on);

export function setEdgeMargin(on: boolean): void {
  writeEdgeMargin(on);
  applyEdgeMargin(on);
}
