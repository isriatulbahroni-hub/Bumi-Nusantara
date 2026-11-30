import { describe, expect, it } from 'vitest';
import { applyOverrides, buildNodeMap, childPath, classifyNode, sanitizeName, ROOT_PATH } from '../src/glb-map';
import type { NodeInfo } from '../src/glb-map';

// Nama di bawah SINTETIS (bukan nama asli GLB Chiron); uji ini memeriksa pola, bukan model nyata.
describe('classifyNode', () => {
  it('mengenali roda dengan berbagai gaya penamaan', () => {
    expect(classifyNode('Wheel_FL')).toBe('wheel:FL');
    expect(classifyNode('wheelrr')).toBe('wheel:RR'); // three membuang titik: wheel.rr
    expect(classifyNode('Tire_Rear_Left')).toBe('wheel:RL');
    expect(classifyNode('WheelFrontRight')).toBe('wheel:FR');
    expect(classifyNode('roda_depan_kiri')).toBe('wheel:FL');
  });
  it('setir dibedakan dari roda', () => {
    expect(classifyNode('Steering_Wheel')).toBe('steer');
    expect(classifyNode('setir')).toBe('steer');
  });
  it('pintu, sein, lampu, neon, badan', () => {
    expect(classifyNode('Door_L')).toBe('door:L');
    expect(classifyNode('doorr')).toBe('door:R');
    expect(classifyNode('pintu_kanan')).toBe('door:R');
    expect(classifyNode('Turn_L')).toBe('turn:L');
    expect(classifyNode('turnr')).toBe('turn:R');
    expect(classifyNode('Headlight_R')).toBe('head');
    expect(classifyNode('Lampu_Depan')).toBe('head');
    expect(classifyNode('Tail_Light')).toBe('brake');
    expect(classifyNode('lampu_rem')).toBe('brake');
    expect(classifyNode('Neon_Strip')).toBe('neon');
    expect(classifyNode('Body')).toBe('body');
  });
  it('mengabaikan komponen pendamping', () => {
    expect(classifyNode('Door_Handle_L')).toBeNull();
    expect(classifyNode('Brake_Caliper_FL')).toBeNull();
    expect(classifyNode('Mirror_L')).toBeNull();
    expect(classifyNode('')).toBeNull();
  });
});

describe('buildNodeMap', () => {
  const mk = (name: string, parent = ROOT_PATH, i = 0): NodeInfo => ({ name, path: childPath(parent, name, i) });

  it('hanya menyimpan node paling atas dan mencatat bagian yang hilang', () => {
    const wheel = mk('Wheel_FL');
    const tire = mk('Tire_FL', wheel.path);
    const door = mk('Door_L', ROOT_PATH, 1);
    const map = buildNodeMap([wheel, tire, door]);
    expect(map.parts['wheel:FL']).toEqual([wheel.path]);
    expect(map.parts['door:L']).toEqual([door.path]);
    expect(map.missing).toContain('wheel:RR');
    expect(map.missing).toContain('steer');
    expect(map.missing).not.toContain('door:L');
  });

  it('overrides menggantikan hasil otomatis lewat nama node persis', () => {
    const odd = mk('xyz_front_left_thing');
    const map = applyOverrides(buildNodeMap([odd]), { 'wheel:FL': ['xyz_front_left_thing'] }, [odd]);
    expect(map.parts['wheel:FL']).toEqual([odd.path]);
    expect(map.missing).not.toContain('wheel:FL');
  });
});

describe('sanitizeName', () => {
  it('meniru three.js', () => {
    expect(sanitizeName('Wheel.FL 001')).toBe('WheelFL_001');
  });
});
