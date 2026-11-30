/**
 * Peta node GLB -> fungsi kendaraan. Murni logika nama (tanpa three), jadi bisa diuji.
 * Nama node di GLB dikenali lewat pola (Inggris dan Indonesia). Bila pola meleset untuk model nyata,
 * pakai `NodeOverrides` (nama node persis seperti yang dilihat three.js) tanpa mengubah kode.
 */

export type Side = 'L' | 'R';
export type Axle = 'F' | 'R';
export type WheelSlot = 'FL' | 'FR' | 'RL' | 'RR';

export type BucketKey =
  | `wheel:${WheelSlot}`
  | `door:${Side}`
  | `turn:${Side}`
  | 'steer'
  | 'head'
  | 'brake'
  | 'neon'
  | 'body';

export interface NodeInfo {
  /** Jalur unik node (lihat `childPath`). */
  path: string;
  name: string;
}

/** Kunci bagian -> nama node persis (setelah disanitasi three.js). */
export type NodeOverrides = Partial<Record<BucketKey, string[]>>;

export interface NodeMap {
  /** Kunci bagian -> jalur node. Hanya node paling atas; keturunannya ikut. */
  parts: Partial<Record<BucketKey, string[]>>;
  /** Bagian wajib yang tidak ditemukan. */
  missing: BucketKey[];
}

export const ROOT_PATH = '';

export function childPath(parent: string, name: string, index: number): string {
  return `${parent}/${name === '' ? 'node' : name}#${index}`;
}

/** Meniru PropertyBinding.sanitizeNodeName milik three.js: spasi jadi _, karakter [ ] . : / dibuang. */
export function sanitizeName(name: string): string {
  return name.replace(/\s/g, '_').replace(/[[\].:/]/g, '');
}

export function tokenize(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t !== '');
}

const CODES = new Map<string, [Axle, Side]>([
  ['fl', ['F', 'L']],
  ['fr', ['F', 'R']],
  ['rl', ['R', 'L']],
  ['rr', ['R', 'R']],
  ['bl', ['R', 'L']],
  ['br', ['R', 'R']],
  ['lf', ['F', 'L']],
  ['rf', ['F', 'R']],
  ['lr', ['R', 'L']],
  ['lb', ['R', 'L']],
  ['rb', ['R', 'R']],
]);

/** Token "menempel", mis. `wheelfl` atau `doorl` (hasil three menghapus titik dari `wheel.FL`). */
const GLUE =
  /^(?:wheel|tire|tyre|rim|roda|velg|door|pintu|turn|indicator|blinker|sein|signal|winker)\d*(fl|fr|rl|rr|bl|br|lf|rf|lr|rb|lb|l|r|kiri|kanan|left|right)\d*$/;

function decodeTokens(tokens: string[]): { axle: Axle | null; side: Side | null } {
  let axle: Axle | null = null;
  let side: Side | null = null;
  for (const t of tokens) {
    const glued = GLUE.exec(t);
    const code = glued?.[1] ?? t;
    const two = CODES.get(code);
    if (two) {
      axle = two[0];
      side = two[1];
    } else if (/^(front|fwd|depan|f)$/.test(code)) axle = 'F';
    else if (/^(rear|back|belakang|b)$/.test(code)) axle = 'R';
    else if (/^(l|left|lh|kiri)$/.test(code)) side = 'L';
    else if (/^(r|right|rh|kanan)$/.test(code)) side = 'R';
  }
  return { axle, side };
}

const WHEEL_WORD = /^(wheel|wheels|tire|tyre|rim|roda|velg)/;

/** Kelas nama node, atau null bila bukan bagian yang dikenal. */
export function classifyNode(name: string): BucketKey | null {
  const tokens = tokenize(name);
  if (tokens.length === 0) return null;
  const has = (re: RegExp): boolean => tokens.some((t) => re.test(t));
  const { axle, side } = decodeTokens(tokens);
  const slot: WheelSlot | null = axle && side ? (`${axle}${side}` as WheelSlot) : null;

  if (has(/^(steer|steering|setir|kemudi)$/) && !slot) return 'steer';
  if (has(/^(neon|underglow|halo)$/)) return 'neon';
  if (has(/^(turn|indicator|blinker|sein|signal|winker)/) && side) return `turn:${side}`;
  if (has(WHEEL_WORD) && !has(/^(caliper|calliper)$/) && slot) return `wheel:${slot}`;
  if (has(/^(door|doors|pintu)/) && !has(/^(handle|glass|window|kaca|mirror|spion|speaker|lock|sill)$/) && side) {
    return `door:${side}`;
  }
  const lightWord = /^(light|lights|lamp|lamps|lampu|led)$/;
  if (has(/^(headlight|headlights|headlamp|headlamps|drl)$/) || (has(/^(head|front|depan)$/) && has(lightWord))) {
    return 'head';
  }
  if (
    has(/^(taillight|taillights|taillamp|brakelight|brakelights|stoplight)$/) ||
    (has(/^(brake|tail|stop|rear|rem|belakang)$/) && has(lightWord))
  ) {
    return 'brake';
  }
  if (has(/^(body|bodywork|paint|carpaint|bodi|cat)$/)) return 'body';
  return null;
}

export const REQUIRED_KEYS: readonly BucketKey[] = [
  'wheel:FL',
  'wheel:FR',
  'wheel:RL',
  'wheel:RR',
  'door:L',
  'door:R',
  'turn:L',
  'turn:R',
  'steer',
  'head',
  'brake',
  'body',
];

/** Buang node yang leluhurnya sudah ada di daftar (leluhur membawa keturunan). */
export function pruneDescendants(paths: readonly string[]): string[] {
  return paths.filter((p) => !paths.some((q) => q !== p && p.startsWith(`${q}/`)));
}

function withMissing(parts: NodeMap['parts']): NodeMap {
  return { parts, missing: REQUIRED_KEYS.filter((k) => (parts[k]?.length ?? 0) === 0) };
}

export function buildNodeMap(nodes: readonly NodeInfo[]): NodeMap {
  const buckets = new Map<BucketKey, string[]>();
  for (const n of nodes) {
    const key = classifyNode(n.name);
    if (!key) continue;
    const list = buckets.get(key) ?? [];
    list.push(n.path);
    buckets.set(key, list);
  }
  const parts: NodeMap['parts'] = {};
  for (const [key, paths] of buckets) parts[key] = pruneDescendants(paths);
  return withMissing(parts);
}

/** Ganti hasil otomatis per kunci dengan nama node persis dari `overrides`. */
export function applyOverrides(map: NodeMap, overrides: NodeOverrides, nodes: readonly NodeInfo[]): NodeMap {
  const parts: NodeMap['parts'] = { ...map.parts };
  for (const key of Object.keys(overrides) as BucketKey[]) {
    const names = overrides[key] ?? [];
    const paths = nodes.filter((n) => names.includes(n.name)).map((n) => n.path);
    parts[key] = pruneDescendants(paths);
  }
  return withMissing(parts);
}
