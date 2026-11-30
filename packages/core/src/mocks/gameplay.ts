import { GAME_DAY_REAL_MINUTES } from '../constants';
import type { GameClock, IGameplayService, PlayerProfile, PoiInfo } from '../services';

const DAY_S = GAME_DAY_REAL_MINUTES * 60;

export class MockGameplayService implements IGameplayService {
  /** Detik nyata sejak mulai; awal permainan pukul 06.00. */
  private elapsedS = (6 / 24) * DAY_S;
  private readonly player: PlayerProfile = { id: 'u_mock', name: 'Pemain Contoh', cash: 1_000_000 };
  readonly interactions: PoiInfo[] = [];

  /** Majukan jam game sebanyak dt detik nyata. */
  advance(dt: number): void {
    this.elapsedS += dt;
  }

  getClock(): GameClock {
    return {
      day: Math.floor(this.elapsedS / DAY_S),
      hour: ((this.elapsedS % DAY_S) / DAY_S) * 24,
    };
  }

  getPlayer(): PlayerProfile {
    return { ...this.player };
  }

  async interact(poi: PoiInfo): Promise<void> {
    this.interactions.push(poi);
  }
}
