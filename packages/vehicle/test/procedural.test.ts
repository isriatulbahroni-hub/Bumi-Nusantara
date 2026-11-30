import { describe, expect, it } from 'vitest';
import { rigGlbScene } from '../src/model';
import { buildProceduralScene } from '../src/procedural';
import { ALL_SPECS } from '../src/specs';

describe('model prosedural', () => {
  for (const spec of ALL_SPECS) {
    if (spec.model.type !== 'procedural') continue;
    const { body, color } = spec.model;
    it(`${spec.id}: node dikenali peta GLB (roda, lampu, badan)`, () => {
      const model = rigGlbScene(buildProceduralScene(spec, body, color), { modelForward: '-z' });
      const parts = model.map.parts;
      expect(parts['wheel:FL']?.length).toBe(1);
      expect(parts['wheel:RL']?.length).toBe(1);
      if (body !== 'motorbike') {
        expect(parts['wheel:FR']?.length).toBe(1);
        expect(parts['wheel:RR']?.length).toBe(1);
      }
      expect(parts['head']?.length).toBeGreaterThan(0);
      expect(parts['brake']?.length).toBeGreaterThan(0);
      expect(parts['body']?.length).toBeGreaterThan(0);
      expect(model.report.some((l) => l.startsWith('roda FL'))).toBe(true);
      model.update(0.016, { speed: 10, steer: 0.2, brake: true, headlights: true, hazard: true, turnLeft: false, turnRight: false, doorLeft: 0, doorRight: 0, neon: false });
      model.dispose();
    });
  }
});
