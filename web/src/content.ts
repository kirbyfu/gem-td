// Names, colours and words for what the simulation knows by number. No rules here.

export const FAMILIES = [
  { name: 'Garnet', color: '#ff4d3d', about: 'Bursts on impact and hurts everything close by.' },
  { name: 'Moonstone', color: '#9fd4ff', about: 'Chills what it hits. Looks for creatures not yet slowed.' },
  { name: 'Malachite', color: '#35d97c', about: 'Venom that stacks and ignores armour.' },
  { name: 'Citrine', color: '#ffc933', about: 'Strikes at once and jumps to creatures nearby.' },
  { name: 'Obsidian', color: '#a06bff', about: 'Slow and heavy. Goes straight through armour.' },
  { name: 'Fluorite', color: '#ff7ad9', about: 'Very long range. Aims at fliers first and hits them harder.' },
] as const

export const CUTS = ['Rough', 'Cut', 'Polished', 'Brilliant', 'Radiant'] as const

export const CREATURES = [
  { name: 'Wisp', plural: 'Wisps', trait: '', color: '#b9c4ee' },
  { name: 'Dart', plural: 'Darts', trait: 'fast', color: '#ffb48a' },
  { name: 'Husk', plural: 'Husks', trait: 'armoured', color: '#a8adb8' },
  { name: 'Mote', plural: 'Motes', trait: 'swarm', color: '#d9a7ff' },
  { name: 'Drifter', plural: 'Drifters', trait: 'flies over the maze', color: '#8fefff' },
  { name: 'Warden', plural: 'Wardens', trait: 'boss', color: '#ff8f9c' },
] as const

/** One colour per leg of the route. */
export const LEGS = ['#4f9dff', '#35dccb', '#8fe04a', '#ffe14d', '#ff9a3d', '#ff6470', '#ff86dc', '#b18cff'] as const

export const STOP_NAMES = [
  'the breach', 'waystone 1', 'waystone 2', 'waystone 3', 'waystone 4', 'waystone 5', 'waystone 6', 'waystone 7', 'the lantern',
] as const

/** Why the simulation refused, by answer code. */
export function refusal(code: number): string {
  switch (code & 255) {
    case 1: return "You can't do that right now"
    case 2: return "That's off the board"
    case 3: return "Nothing can be built there"
    case 4: return "There's already a gem there"
    case 5: {
      const leg = code >> 8
      return `That would cut off ${STOP_NAMES[leg]} from ${STOP_NAMES[leg + 1]}`
    }
    case 6: return 'Pick one of the gems you just placed'
    case 7: return 'No matching gem to merge'
    case 8: return "There's no slag there"
    case 9: return 'Not enough gold'
    case 10: return 'The draft is already at its best'
    default: return "That didn't work"
  }
}
