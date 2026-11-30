import type { INpcService, NpcChatRequest, NpcChatResponse } from '../services';

export class MockNpcService implements INpcService {
  async chat(req: NpcChatRequest): Promise<NpcChatResponse> {
    return { reply: `Halo, saya ${req.npcId}. Kamu bilang: "${req.message}".`, emotion: 'netral' };
  }
}
