// One table for keyboard shortcuts and the Controls list in settings, so they cannot drift.
// Letters are matched by physical key (`event.code`) so controls stay left-handed on any layout.

export interface KeyBinding {
  /** `KeyboardEvent.code`, or '' for entries shown as a grouped row in Controls. */
  code: string
  /** Required Shift state when `code` is set; omit when Shift is ignored. */
  shift?: boolean
  /** Label shown in the Controls list (empty for extra slots grouped onto the previous row). */
  label: string
  /** Short plain-English description for Controls. */
  about: string
  /** Action id bound in `input.ts`, or '' for keys handled specially. */
  action: string
}

export const KEY_BINDINGS: readonly KeyBinding[] = [
  { code: 'Space', shift: false, label: 'Space', about: 'Main action (place on rock, keep or make, start wave)', action: 'main' },
  { code: 'KeyQ', shift: false, label: 'Q W E R', about: 'Panel actions, in order', action: 'slot0' },
  { code: 'KeyW', shift: false, label: '', about: '', action: 'slot1' },
  { code: 'KeyE', shift: false, label: '', about: '', action: 'slot2' },
  { code: 'KeyR', shift: false, label: '', about: '', action: 'slot3' },
  { code: 'KeyA', shift: false, label: 'A', about: 'Auto-start waves', action: 'auto' },
  { code: 'KeyS', shift: false, label: 'S', about: 'Forget target focus', action: 'unfocus' },
  { code: 'KeyD', shift: false, label: 'D', about: 'Remove selected rocks, or rock tool', action: 'rocks' },
  { code: 'KeyC', shift: false, label: 'C', about: 'Better chances or luck', action: 'chances' },
  { code: 'KeyC', shift: true, label: 'Shift+C', about: 'Autocast of better chances', action: 'autoRaise' },
  { code: 'KeyV', shift: false, label: 'V', about: 'Recipe book', action: 'book' },
  { code: 'KeyT', shift: false, label: 'T', about: 'Show or hide route', action: 'route' },
  { code: 'KeyG', shift: false, label: 'G', about: 'Maze guide (Off / Spiral / Zigzag)', action: 'guide' },
  { code: 'KeyZ', shift: false, label: 'Z', about: 'Pause', action: 'pause' },
  { code: 'KeyX', shift: false, label: 'X', about: 'Faster', action: 'faster' },
  { code: 'KeyX', shift: true, label: 'Shift+X', about: 'Slower', action: 'slower' },
  { code: '', label: '1–9', about: 'Select group (twice: centre)', action: '' },
  { code: '', label: 'Shift / Ctrl + 1–9', about: 'Add to or replace group', action: '' },
  { code: '', label: 'Alt', about: 'Hold for coverage view', action: '' },
  { code: 'Home', label: 'Arrows, Home', about: 'Pan, reset view', action: 'home' },
  { code: 'Escape', label: 'Esc', about: 'Cancel or clear selection', action: 'escape' },
  { code: '', label: '`', about: 'Dev mode', action: '' },
]

export const MOUSE_CONTROLS: readonly [string, string][] = [
  ['Click / Drag', 'Place gem, select, or drag-box'],
  ['Shift+click', 'Add or remove from selection'],
  ['Double-click', 'All of kind on screen'],
  ['Ctrl+click', 'All of kind on board'],
  ['Right-click', 'Remove rocks, focus target, or autocast chances'],
  ['Middle-drag / Wheel', 'Pan / zoom'],
]
