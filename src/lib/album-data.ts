// ============================================================
// STKR26 — Datos del álbum Mundial 2026
// Preparado para multi-álbum (STKR NBA, Pokémon, TCG…)
// ============================================================

export const ALBUM_ID = 'wc2026';

export const TOTAL_STICKERS = 980;
export const STICKERS_PER_PACK = 7;
export const PACK_PRICE_MXN = 25;
export const BOX_PACKS = 100;
export const BOX_PRICE_MXN = 2500;

// ── Grupos ──────────────────────────────────────────────────
export const GROUPS = [
  { id: 'A', teams: ['MEX', 'RSA', 'KOR', 'CZE'] },
  { id: 'B', teams: ['CAN', 'SUI', 'QAT', 'BIH'] },
  { id: 'C', teams: ['BRA', 'MAR', 'HAI', 'SCO'] },
  { id: 'D', teams: ['USA', 'PAR', 'AUS', 'TUR'] },
  { id: 'E', teams: ['GER', 'CUW', 'CIV', 'ECU'] },
  { id: 'F', teams: ['NED', 'JPN', 'SWE', 'TUN'] },
  { id: 'G', teams: ['BEL', 'EGY', 'IRN', 'NZL'] },
  { id: 'H', teams: ['ESP', 'CPV', 'KSA', 'URU'] },
  { id: 'I', teams: ['FRA', 'SEN', 'NOR', 'IRQ'] },
  { id: 'J', teams: ['ARG', 'ALG', 'AUT', 'JOR'] },
  { id: 'K', teams: ['POR', 'COD', 'UZB', 'COL'] },
  { id: 'L', teams: ['ENG', 'CRO', 'GHA', 'PAN'] },
] as const;

// ── Datos de países ─────────────────────────────────────────
export const TEAM_DATA: Record<string, { name: string; flag: string }> = {
  MEX: { name: 'México', flag: '🇲🇽' },
  RSA: { name: 'Sudáfrica', flag: '🇿🇦' },
  KOR: { name: 'Corea del Sur', flag: '🇰🇷' },
  CZE: { name: 'Chequia', flag: '🇨🇿' },
  CAN: { name: 'Canadá', flag: '🇨🇦' },
  SUI: { name: 'Suiza', flag: '🇨🇭' },
  QAT: { name: 'Qatar', flag: '🇶🇦' },
  BIH: { name: 'Bosnia', flag: '🇧🇦' },
  BRA: { name: 'Brasil', flag: '🇧🇷' },
  MAR: { name: 'Marruecos', flag: '🇲🇦' },
  HAI: { name: 'Haití', flag: '🇭🇹' },
  SCO: { name: 'Escocia', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  USA: { name: 'EE.UU.', flag: '🇺🇸' },
  PAR: { name: 'Paraguay', flag: '🇵🇾' },
  AUS: { name: 'Australia', flag: '🇦🇺' },
  TUR: { name: 'Turquía', flag: '🇹🇷' },
  GER: { name: 'Alemania', flag: '🇩🇪' },
  CUW: { name: 'Curazao', flag: '🇨🇼' },
  CIV: { name: 'C.Marfil', flag: '🇨🇮' },
  ECU: { name: 'Ecuador', flag: '🇪🇨' },
  NED: { name: 'P.Bajos', flag: '🇳🇱' },
  JPN: { name: 'Japón', flag: '🇯🇵' },
  SWE: { name: 'Suecia', flag: '🇸🇪' },
  TUN: { name: 'Túnez', flag: '🇹🇳' },
  BEL: { name: 'Bélgica', flag: '🇧🇪' },
  EGY: { name: 'Egipto', flag: '🇪🇬' },
  IRN: { name: 'Irán', flag: '🇮🇷' },
  NZL: { name: 'N.Zelanda', flag: '🇳🇿' },
  ESP: { name: 'España', flag: '🇪🇸' },
  CPV: { name: 'Cabo Verde', flag: '🇨🇻' },
  KSA: { name: 'Arabia Saudita', flag: '🇸🇦' },
  URU: { name: 'Uruguay', flag: '🇺🇾' },
  FRA: { name: 'Francia', flag: '🇫🇷' },
  SEN: { name: 'Senegal', flag: '🇸🇳' },
  NOR: { name: 'Noruega', flag: '🇳🇴' },
  IRQ: { name: 'Iraq', flag: '🇮🇶' },
  ARG: { name: 'Argentina', flag: '🇦🇷' },
  ALG: { name: 'Argelia', flag: '🇩🇿' },
  AUT: { name: 'Austria', flag: '🇦🇹' },
  JOR: { name: 'Jordania', flag: '🇯🇴' },
  POR: { name: 'Portugal', flag: '🇵🇹' },
  COD: { name: 'Congo DR', flag: '🇨🇩' },
  UZB: { name: 'Uzbekistán', flag: '🇺🇿' },
  COL: { name: 'Colombia', flag: '🇨🇴' },
  ENG: { name: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  CRO: { name: 'Croacia', flag: '🇭🇷' },
  GHA: { name: 'Ghana', flag: '🇬🇭' },
  PAN: { name: 'Panamá', flag: '🇵🇦' },
  FWC: { name: 'FIFA WC', flag: '🌟' },
};

// ── Posiciones por número ───────────────────────────────────
export const POSITION_NAMES: Record<string, string> = {
  '01': 'Escudo',
  '02': 'Foto Equipo',
  '03': 'Portero',
  '04': 'Portero',
  '05': 'Defensa',
  '06': 'Defensa',
  '07': 'Defensa',
  '08': 'Defensa',
  '09': 'Defensa',
  '10': 'Mediocampista',
  '11': 'Mediocampista',
  '12': 'Mediocampista',
  '13': 'Mediocampista',
  '14': 'Mediocampista',
  '15': 'Delantero',
  '16': 'Delantero',
  '17': 'Delantero',
  '18': 'Delantero',
  '19': 'Delantero',
  '20': 'Holograma',
};

// ── Tipo de posición (para SVG jugador) ─────────────────────
export const POSITION_TYPE: Record<string, string> = {
  '01': 'special',
  '02': 'team',
  '03': 'gk',
  '04': 'gk',
  '05': 'def',
  '06': 'def',
  '07': 'def',
  '08': 'def',
  '09': 'def',
  '10': 'mid',
  '11': 'mid',
  '12': 'mid',
  '13': 'mid',
  '14': 'mid',
  '15': 'fwd',
  '16': 'fwd',
  '17': 'fwd',
  '18': 'fwd',
  '19': 'fwd',
  '20': 'special',
};

// ── Equivalencias de gasto ─────────────────────────────────
export const EQUIVALENCIAS = [
  { icon: '🌮', name: 'Tacos', unitPrice: 30 },
  { icon: '🎬', name: 'Cine', unitPrice: 200 },
  { icon: '🎮', name: 'Nintendo', unitPrice: 6000 },
  { icon: '☕', name: 'Cafés', unitPrice: 90 },
] as const;

// ── Fecha del mundial ──────────────────────────────────────
export const MUNDIAL_DATE = new Date('2026-06-11T20:00:00-06:00');

// ── Trial ───────────────────────────────────────────────────
export const TRIAL_DAYS = 1;

// ── Precio acceso ───────────────────────────────────────────
export const PRICE_MXN = 25;

// ── Utils ────────────────────────────────────────────────────
export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function teamCodes(teamCode: string): string[] {
  return Array.from({ length: 20 }, (_, i) => `${teamCode}-${pad(i + 1)}`);
}

export function fwcCodes(): string[] {
  return Array.from({ length: 20 }, (_, i) => `FWC-${pad(i + 1)}`);
}

export function allCodes(): string[] {
  const codes: string[] = [...fwcCodes()];
  GROUPS.forEach((g) => g.teams.forEach((t) => codes.push(...teamCodes(t))));
  return codes;
}

export function codeToTeam(code: string): string {
  return code.startsWith('FWC') ? 'FWC' : code.split('-')[0];
}

export function codeToNumber(code: string): string {
  return code.split('-')[1];
}

export function teamGroupMap(): Record<string, string> {
  const map: Record<string, string> = {};
  GROUPS.forEach((g) => g.teams.forEach((t) => (map[t] = g.id)));
  return map;
}
