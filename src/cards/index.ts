import type { Object3D } from 'three';

/**
 * Interface every card must implement.
 * create()  — builds and returns the card's 3D scene (called once per pool slot)
 * update()  — called every frame while the card is active (moving toward player)
 * dispose() — called when the card is permanently removed (optional cleanup)
 */
export interface FlyingCardScene {
  create(): Object3D;
  update(root: Object3D, deltaTime: number): void;
  dispose(root: Object3D): void;
}

export type CardFactory = () => FlyingCardScene;

const registry = new Map<string, CardFactory>();

/** Called by each card file to register itself (side-effect import pattern). */
export function registerCard(name: string, factory: CardFactory): void {
  registry.set(name, factory);
}

/** Pick a random registered card and instantiate it. Returns null if none registered. */
export function createRandomCard(): FlyingCardScene | null {
  if (registry.size === 0) return null;
  const keys = [...registry.keys()];
  return registry.get(keys[Math.floor(Math.random() * keys.length)])!();
}

export function registeredCardCount(): number {
  return registry.size;
}
