import type { ChatMessage, INetService, NetState } from '../services';

/** Net lokal: tanpa jaringan dan tanpa pemain jarak jauh; chat dikembalikan ke pendengar lokal. */
export class MockNetService implements INetService {
  connected = false;
  area: string | null = null;
  private readonly stateListeners = new Set<(s: NetState) => void>();
  private readonly chatListeners = new Set<(m: ChatMessage) => void>();

  async connect(): Promise<void> {
    this.connected = true;
  }

  async joinArea(areaId: string): Promise<void> {
    this.area = areaId;
  }

  sendState(_state: NetState): void {
    // Tidak ada pemain jarak jauh pada mock.
  }

  onRemote(cb: (state: NetState) => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  chat = {
    send: (text: string): void => {
      const msg: ChatMessage = { from: 'Pemain Contoh', text, t: Date.now() };
      for (const cb of [...this.chatListeners]) cb(msg);
    },
    on: (cb: (msg: ChatMessage) => void): (() => void) => {
      this.chatListeners.add(cb);
      return () => this.chatListeners.delete(cb);
    },
  };
}
