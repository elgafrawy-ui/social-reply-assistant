import { EventEmitter } from 'node:events';

export interface RealtimeEvent {
  type: 'message.created' | 'conversation.updated' | 'settings.updated' | 'knowledge.updated' | 'channel.updated' | 'webhook.logged';
  payload: unknown;
  timestamp: string;
}

export class RealtimeHub {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  public emit(type: RealtimeEvent['type'], payload: unknown): void {
    const event: RealtimeEvent = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };
    this.emitter.emit('event', event);
  }

  public subscribe(listener: (event: RealtimeEvent) => void): () => void {
    this.emitter.on('event', listener);
    return () => this.emitter.off('event', listener);
  }
}
