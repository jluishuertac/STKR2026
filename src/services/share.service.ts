// ============================================================
// STKR26 — Share Service
// WhatsApp, imagen canvas, QR, clipboard
// ============================================================
import type { CollectionMap, SobresData } from '../types';
import { allCodes, codeToTeam, codeToNumber, TEAM_DATA, fwcCodes } from '../lib/album-data';
import { copyToClipboard, roundRect } from '../utils';

interface ShareData {
  col: CollectionMap;
  sob: SobresData;
  userName: string;
  totalStickers: number;
  packPriceMxn: number;
}

// ── Texto para clipboard / WhatsApp ────────────────────────
export function buildShareText(data: ShareData, markdown = false): string {
  const { col, sob, userName, totalStickers, packPriceMxn } = data;
  const codes = allCodes();

  let pegadas = 0;
  let repetidas = 0;
  const repByTeam: Record<string, { flag: string; name: string; codes: string[]; total: number }> = {};
  const faltByTeam: Record<string, { flag: string; name: string; codes: string[] }> = {};

  codes.forEach((c) => {
    const d = col[c];
    const teamId = codeToTeam(c);
    const team = TEAM_DATA[teamId] || { name: teamId, flag: '⚽' };

    if (!d) {
      if (!faltByTeam[teamId]) faltByTeam[teamId] = { flag: team.flag, name: team.name, codes: [] };
      faltByTeam[teamId].codes.push(codeToNumber(c));
    } else if (d.estado === 'p') {
      pegadas++;
    } else {
      repetidas++;
      if (!repByTeam[teamId]) repByTeam[teamId] = { flag: team.flag, name: team.name, codes: [], total: 0 };
      repByTeam[teamId].codes.push(d.cantidad > 1 ? `${codeToNumber(c)}x${d.cantidad}` : codeToNumber(c));
      repByTeam[teamId].total += d.cantidad;
    }
  });

  const pct = Math.round((pegadas / totalStickers) * 100);
  const gasto = (sob.sueltos * packPriceMxn) + (sob.cajas * packPriceMxn * 100);

  const B = markdown ? '*' : '';
  const lines: string[] = [
    `♛ ${B}STKR26 — ÁLBUM MUNDIAL 2026${B}`,
    `👤 @${userName} · ${pct}% completado`,
    `✅ ${pegadas} pegadas · ↩ ${repetidas} repetidas · 🔍 ${Math.max(0, totalStickers - pegadas)} faltantes`,
    '',
  ];

  const repKeys = Object.entries(repByTeam).sort((a, b) => b[1].total - a[1].total);
  if (repKeys.length) {
    lines.push(`✅ ${B}TENGO PARA DAR:${B}`);
    repKeys.forEach(([, d]) => {
      lines.push(`${d.flag} ${d.name}: ${d.codes.join(' ')}`);
    });
    lines.push('');
  }

  const faltKeys = Object.entries(faltByTeam)
    .sort((a, b) => b[1].codes.length - a[1].codes.length)
    .slice(0, 15);
  if (faltKeys.length) {
    lines.push(`🔍 ${B}ME FALTAN:${B}`);
    faltKeys.forEach(([, d]) => {
      const extra = d.codes.length > 10 ? ` +${d.codes.length - 10}más` : '';
      lines.push(`${d.flag} ${d.name}: ${d.codes.slice(0, 10).join(' ')}${extra}`);
    });
    lines.push('');
  }

  lines.push(`💰 $${gasto.toLocaleString('es-MX')} MXN gastados`);
  lines.push('🏆 sktr26.pages.dev');

  return lines.join('\n');
}

// ── Copiar al clipboard ─────────────────────────────────────
export async function shareClipboard(data: ShareData): Promise<boolean> {
  const text = buildShareText(data, false);
  return copyToClipboard(text);
}

// ── WhatsApp ─────────────────────────────────────────────────
export function shareWhatsApp(data: ShareData): void {
  const text = buildShareText(data, true);
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
}

// ── Generar imagen canvas (1080×1920 — historia) ───────────
export async function generateShareImage(data: ShareData): Promise<Blob | null> {
  const { col, sob, userName, totalStickers, packPriceMxn } = data;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const codes = allCodes();
  let pegadas = 0;
  let repetidas = 0;
  const repByTeam: Record<string, { name: string; codes: string[]; total: number }> = {};
  const faltByTeam: Record<string, { name: string; codes: string[] }> = {};

  codes.forEach((c) => {
    const d = col[c];
    const teamId = codeToTeam(c);
    const team = TEAM_DATA[teamId] || { name: teamId, flag: '' };
    if (!d) {
      if (!faltByTeam[teamId]) faltByTeam[teamId] = { name: team.name, codes: [] };
      faltByTeam[teamId].codes.push(codeToNumber(c));
    } else if (d.estado === 'p') {
      pegadas++;
    } else {
      repetidas++;
      if (!repByTeam[teamId]) repByTeam[teamId] = { name: team.name, codes: [], total: 0 };
      repByTeam[teamId].codes.push(codeToNumber(c));
      repByTeam[teamId].total += d.cantidad;
    }
  });

  const pct = Math.round((pegadas / totalStickers) * 100);
  const gasto = (sob.sueltos * packPriceMxn) + (sob.cajas * packPriceMxn * 100);

  // Fondo
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, 1080, 1920);

  // Gradiente decorativo
  const gr = ctx.createRadialGradient(540, 400, 0, 540, 400, 600);
  gr.addColorStop(0, 'rgba(198,255,0,0.08)');
  gr.addColorStop(1, 'transparent');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 1080, 1920);

  // Franja superior
  ctx.fillStyle = '#C6FF00';
  ctx.fillRect(0, 0, 1080, 8);

  // Logo
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 100px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STKR', 430, 140);
  ctx.fillStyle = '#C6FF00';
  ctx.fillText('26', 580, 140);

  // Usuario
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '500 36px sans-serif';
  ctx.fillText(`@${userName} · MUNDIAL 2026`, 540, 195);

  // Separador
  ctx.fillStyle = 'rgba(198,255,0,0.2)';
  ctx.fillRect(80, 225, 920, 1);

  // % grande
  ctx.fillStyle = '#C6FF00';
  ctx.font = 'bold 260px sans-serif';
  ctx.fillText(`${pct}%`, 540, 570);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '500 38px sans-serif';
  ctx.fillText('DEL ÁLBUM COMPLETADO', 540, 635);

  // Barra de progreso
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(80, 665, 920, 12, 6);
  else roundRect(ctx, 80, 665, 920, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#C6FF00';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(80, 665, Math.round(920 * pct / 100), 12, 6);
  else roundRect(ctx, 80, 665, Math.round(920 * pct / 100), 12, 6);
  ctx.fill();

  // Stats
  const stats = [
    { n: String(pegadas), l: 'PEGADAS', c: '#C6FF00' },
    { n: String(repetidas), l: 'REPETIDAS', c: '#FF4444' },
    { n: String(Math.max(0, totalStickers - pegadas)), l: 'FALTAN', c: '#ffffff' },
  ];
  stats.forEach((s, i) => {
    const x = 80 + i * 313;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, 710, 300, 160, 16); ctx.fill(); }
    else { roundRect(ctx, x, 710, 300, 160, 16); ctx.fill(); }
    ctx.fillStyle = s.c;
    ctx.font = 'bold 72px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.n, x + 150, 805);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '500 28px sans-serif';
    ctx.fillText(s.l, x + 150, 848);
  });

  // Repetidas por equipo
  const repKeys = Object.entries(repByTeam).sort((a, b) => b[1].total - a[1].total).slice(0, 5);
  if (repKeys.length) {
    ctx.fillStyle = '#C6FF00';
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('✅  TENGO PARA DAR', 80, 960);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 28px sans-serif';
    repKeys.forEach(([, d], i) => {
      ctx.fillText(`${d.name}:  ${d.codes.slice(0, 8).join('  ')}`, 80, 1005 + i * 52);
    });
  }

  // Faltantes por equipo
  const faltKeys = Object.entries(faltByTeam)
    .sort((a, b) => b[1].codes.length - a[1].codes.length)
    .slice(0, 5);
  const faltY = repKeys.length ? 1005 + repKeys.length * 52 + 30 : 960;
  if (faltKeys.length) {
    ctx.fillStyle = '#FF4444';
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🔍  ME FALTAN', 80, faltY);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 28px sans-serif';
    faltKeys.forEach(([, d], i) => {
      const extra = d.codes.length > 8 ? ` +${d.codes.length - 8}más` : '';
      ctx.fillText(`${d.name}:  ${d.codes.slice(0, 8).join('  ')}${extra}`, 80, faltY + 48 + i * 52);
    });
  }

  // Gasto
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(80, 1700, 920, 100, 16); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '500 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`💰  $${gasto.toLocaleString('es-MX')} MXN gastados`, 540, 1762);

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.font = '500 28px sans-serif';
  ctx.fillText('sktr26.pages.dev · Álbum Mundial 2026', 540, 1860);
  ctx.fillStyle = '#C6FF00';
  ctx.fillRect(0, 1912, 1080, 8);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

// ── Compartir imagen (nativo o descarga) ────────────────────
export async function shareImage(data: ShareData): Promise<void> {
  const blob = await generateShareImage(data);
  if (!blob) return;

  const file = new File([blob], 'stkr26-album.png', { type: 'image/png' });

  if (navigator.share && navigator.canShare({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: 'Mi álbum STKR26',
      text: 'Mira mi progreso — sktr26.pages.dev',
    });
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'stkr26-album.png';
    a.click();
    URL.revokeObjectURL(url);
  }
}

// ── QR de la app ─────────────────────────────────────────────
export function getQRUrl(): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent('https://sktr26.pages.dev')}&bgcolor=0a0a0a&color=C6FF00`;
}
