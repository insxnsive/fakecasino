import type { GodModeCommand } from './types';

type Listener = (armed: ReadonlySet<GodModeCommand>) => void;

class GodModeQueue {
  private armed = new Set<GodModeCommand>();
  private listeners = new Set<Listener>();

  arm(cmd: GodModeCommand): void {
    this.armed.add(cmd);
    this.emit();
  }
  /** Returns true exactly once per arm. Call inside resolve() before rolling. */
  consume(cmd: GodModeCommand): boolean {
    const had = this.armed.delete(cmd);
    if (had) this.emit();
    return had;
  }
  isArmed(cmd: GodModeCommand): boolean {
    return this.armed.has(cmd);
  }
  anyArmed(): boolean {
    return this.armed.size > 0;
  }
  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.armed);
    return () => this.listeners.delete(fn);
  }
  private emit(): void {
    for (const fn of this.listeners) fn(this.armed);
  }
}

export const godMode = new GodModeQueue();
