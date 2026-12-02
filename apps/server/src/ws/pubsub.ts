/**
 * ws/pubsub.ts — Single-node in-memory pub/sub with optional Redis adapter.
 *
 * When REDIS_URL is set, uses ioredis for fan-out (multi-node support).
 * Otherwise uses a simple in-memory EventEmitter.
 *
 * Design: tech.md § Realtime
 */

import { EventEmitter } from 'node:events';
import { logger } from '../logger.js';

type Listener = (message: string) => void;

export interface PubSub {
  publish(channel: string, message: string): Promise<void>;
  subscribe(channel: string, listener: Listener): void;
  unsubscribe(channel: string, listener: Listener): void;
}

class InMemoryPubSub implements PubSub {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(1000);
  }

  async publish(channel: string, message: string): Promise<void> {
    this.emitter.emit(channel, message);
  }

  subscribe(channel: string, listener: Listener): void {
    this.emitter.on(channel, listener);
  }

  unsubscribe(channel: string, listener: Listener): void {
    this.emitter.off(channel, listener);
  }
}

class RedisPubSub implements PubSub {
  private pub: import('ioredis').Redis;
  private sub: import('ioredis').Redis;
  private listeners = new Map<string, Set<Listener>>();

  constructor(pub: import('ioredis').Redis, sub: import('ioredis').Redis) {
    this.pub = pub;
    this.sub = sub;
    sub.on('message', (channel: string, message: string) => {
      const set = this.listeners.get(channel);
      if (set) {
        for (const fn of set) fn(message);
      }
    });
  }

  async publish(channel: string, message: string): Promise<void> {
    await this.pub.publish(channel, message);
  }

  subscribe(channel: string, listener: Listener): void {
    if (!this.listeners.has(channel)) {
      this.listeners.set(channel, new Set());
      this.sub.subscribe(channel);
    }
    this.listeners.get(channel)!.add(listener);
  }

  unsubscribe(channel: string, listener: Listener): void {
    const set = this.listeners.get(channel);
    if (set) {
      set.delete(listener);
      if (set.size === 0) {
        this.listeners.delete(channel);
        this.sub.unsubscribe(channel);
      }
    }
  }
}

let _pubsub: PubSub | null = null;

export async function getPubSub(): Promise<PubSub> {
  if (_pubsub) return _pubsub;

  if (process.env['REDIS_URL']) {
    logger.info('Using Redis pub/sub');
    const ioredis = await import('ioredis');
    const Redis = ioredis.default ?? ioredis;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pub = new (Redis as any)(process.env['REDIS_URL']) as import('ioredis').Redis;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sub = new (Redis as any)(process.env['REDIS_URL']) as import('ioredis').Redis;
    _pubsub = new RedisPubSub(pub, sub);
  } else {
    logger.info('Using in-memory pub/sub');
    _pubsub = new InMemoryPubSub();
  }

  return _pubsub;
}

/** For testing — replace pub/sub instance */
export function setPubSub(ps: PubSub): void {
  _pubsub = ps;
}
