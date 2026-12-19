/**
 * Calendário de PAREDE em folha A4 única (Tasks 39–40). Dois famílias de
 * layout (Task 40):
 *  - "topo" (Task 39): arte full-bleed no topo (80–160 mm) com o rodapé da
 *    tenda (título/ano ocultáveis + scrim) e os 12 meses em grade 4 × 3;
 *  - "esquerda" / "direita" (Task 40): arte QUADRADA fica de lado, ocupando a
 *    altura toda da folha, e os 12 meses passam para a outra metade em grade
 *    2 × 6 — cada mês fica ~25% maior. A página detecta arte quadrada
 *    (razão 0,8–1,25) e muda para "esquerda" automaticamente.
 * A arte aceita o MESMO posicionamento da tenda (arraste + zoom + Enquadrar +
 * âncora Topo/Base + Girar 90°, Tasks 30/36/39) e a folha é 2480 × 3508 px =
 * A4 a 300 DPI, impressa SÓ na frente — sem dobra, sem corte.
 *
 * Os meses do parede NÃO usam o drawMiniMonth da tenda (Task 40): ganhou um
 * desenhador próprio, mais rico e legível de longe — nome maior com régua de
 * dois tons, feriado com BOLA cheia na cor de destaque, e a legenda
 * "dd/mm nome" ~2× maior (data em negrito), quebrada por entrada inteira.
 */

import { makeCanvas } from "@/lib/print/analysis";
import { mmToPx } from "@/lib/print/constants";
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildMonthGrid,
  holidaysForYear,
  type Holiday,
} from "./dates";
import { luminance, type CalendarStyle } from "./compose";
import {
  SHEET_H_PX,
  SHEET_W_PX,
  computeArtRect,
  drawArtFooter,
  drawArtRotated,
  fitFont,
  scrimHeightPx,
  type ArtPlacement,
} from "./compose-tenda-a4";

const FONT_STACK = 'Arial, "Helvetica Neue", Helvetica, sans-serif';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Altura da banda de arte no TOPO — AJUSTÁVEL pelo slider da página, em mm.
 * Abaixo de ~80 mm o rodapé (título + ano) fica espremido; acima de ~160 mm
 * os meses murcham demais para caber 12. */
export const PAREDE_ART_H_MIN_MM = 80;
export const PAREDE_ART_H_MAX_MM = 160;
export const PAREDE_ART_H_DEFAULT_MM = 120;

/** Largura da arte DE LADO (esquerda/direita) em mm — 60 a 105 (padrão 85).
 * Mais larga = arte maior e meses menores (a área deles é o que sobra). */
export const PAREDE_SIDE_W_MIN_MM = 60;
export const PAREDE_SIDE_W_MAX_MM = 105;
export const PAREDE_SIDE_W_DEFAULT_MM = 85;

export const PAREDE_SLOT_LABELS = ["Arte do topo"] as const;

export const paredeFilename = (year: number): string => `calendario-parede-a4-${year}.pdf`;

/** Layouts da folha (Task 40) — rótulos do seletor da página. */
export type ParedeLayout = "topo" | "esquerda" | "direita";
export const PAREDE_LAYOUT_ORDER: ParedeLayout[] = ["topo", "esquerda", "direita"];
export const PAREDE_LAYOUT_LABELS: Record<ParedeLayout, string> = {
  topo: "Arte no topo",
  esquerda: "Arte à esquerda",
  direita: "Arte à direita",
};

/** Rótulo do slot de arte conforme o layout (título do editor, avisos). */
export function paredeArtLabel(layout: ParedeLayout): string {
  return layout === "topo"
    ? "Arte do topo"
    : layout === "esquerda"
      ? "Arte da lateral esquerda"
      : "Arte da lateral direita";
}

/** Razão largura/altura que caracteriza arte QUADRADA (auto-layout de lado). */
export const PAREDE_SQUARE_MIN = 0.8;
export const PAREDE_SQUARE_MAX = 1.25;

export function paredeArtIsSquare(art: { width: number; height: number }): boolean {
  const ratio = art.width / art.height;
  return ratio >= PAREDE_SQUARE_MIN && ratio <= PAREDE_SQUARE_MAX;
}

/** Altura da banda (topo) em px de impressão (300 DPI) para uma altura em mm —
 * a MESMA conversão alimenta editor e PDF: o visto é o impresso. */
export function paredeArtHeightPx(artHeightMm: number): number {
  const mm = clamp(artHeightMm, PAREDE_ART_H_MIN_MM, PAREDE_ART_H_MAX_MM);
  return Math.round(mmToPx(mm));
}

/** Largura da arte de lado em px de impressão (300 DPI). */
export function paredeSideArtWidthPx(sideArtWidthMm: number): number {
  const mm = clamp(sideArtWidthMm, PAREDE_SIDE_W_MIN_MM, PAREDE_SIDE_W_MAX_MM);
  return Math.round(mmToPx(mm));
}

export interface ParedeA4Options {
  /** Layout da folha (Task 40): arte no topo ou de lado (esquerda/direita). */
  layout: ParedeLayout;
  /** Altura da banda de arte no topo em mm — 80 a 160 (padrão 120). Só "topo". */
  artHeightMm: number;
  /** Largura da arte de lado em mm — 60 a 105 (padrão 85). Só esquerda/direita. */
  sideArtWidthMm: number;
  /** Altura da sombra na base da arte em mm — 0 a 40 (padrão 27; 0 = sem sombra). */
  scrimMm: number;
  /** Título e ano sobre a arte — ocultáveis (arte do cliente pode já trazê-los). */
  showTitle: boolean;
  showYear: boolean;
  /** Ano do calendário (grade e feriados). */
  year: number;
  /** Posicionamento da arte na banda. */
  placement: ArtPlacement;
}

// ---------------------------------------------------------------------------
// Mês do parede (Task 40): mais rico e legível de longe
// ---------------------------------------------------------------------------

interface LegendItem {
  bold: string;
  reg: string;
  boldW: number;
  regW: number;
}

/**
 * Mês do calendário de parede: nome grande com régua de dois tons, cabeçalho
 * dos dias da semana, números grandes (domingo na cor de destaque, FERIADO com
 * bola cheia) e a legenda "dd/mm nome" em corpo ~2× maior que antes, data em
 * negrito, quebrando por entrada inteira (a data nunca se separa do nome).
 * Métricas derivam da LARGURA da célula (w) com tetos por altura — as mesmas
 * fórmulas servem à grade 4 × 3 do topo e à 2 × 6 do layout de lado.
 */
function drawParedeMonth(
  ctx: CanvasRenderingContext2D,
  month: number,
  x: number,
  y: number,
  w: number,
  h: number,
  style: CalendarStyle,
  year: number,
): void {
  const grid = buildMonthGrid(year, month);
  const feriados: Holiday[] = style.showHolidayNames
    ? holidaysForYear(year).filter((f) => f.month === month)
    : [];

  // ---- Cabeçalho: nome do mês + régua de dois tons (destaque + neutro) ----
  const nameSize = Math.round(clamp(w * 0.098, 40, 62));
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `900 ${nameSize}px ${FONT_STACK}`;
  ctx.fillStyle = style.monthColor;
  ctx.fillText(MONTH_NAMES[month - 1], x + 2, y + nameSize);
  const ruleY = y + nameSize + Math.round(nameSize * 0.22);
  const ruleH = Math.max(4, Math.round(nameSize * 0.09));
  const segW = Math.round(w * 0.18);
  ctx.fillStyle = style.accentColor;
  ctx.fillRect(x + 2, ruleY, segW, ruleH);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = style.monthColor;
  ctx.fillRect(x + 2 + segW + 8, ruleY, w - segW - 12, ruleH);
  ctx.globalAlpha = 1;

  // ---- Cabeçalho dos dias da semana ----
  const headSize = Math.round(clamp(w * 0.054, 22, 33));
  const headBaseline = ruleY + ruleH + headSize + 14;
  ctx.textAlign = "center";
  ctx.font = `700 ${headSize}px ${FONT_STACK}`;
  ctx.fillStyle = style.textColor;
  ctx.globalAlpha = 0.72;
  const colW = w / 7;
  for (let c = 0; c < 7; c++) {
    ctx.fillText(WEEKDAY_LABELS[c], x + colW * (c + 0.5), headBaseline);
  }
  ctx.globalAlpha = 1;

  const daysTop = headBaseline + 17;

  // ---- Legenda de feriados: entradas atômicas, data em negrito ----
  // "01/01" (700) + " Confraternização Universal" (500). A quebra é POR
  // ENTRADA — a data nunca fica numa linha e o nome na outra. Se não couber
  // em até 2 linhas, a fonte encolhe (teto 72% do tamanho) antes de aceitar
  // a 3ª linha — que segue permitida como última instância.
  const legSize0 = Math.round(clamp(w * 0.06, 26, 38));
  const sep = "  ·  ";
  const wrapLegend = (size: number): LegendItem[][] => {
    ctx.font = `700 ${size}px ${FONT_STACK}`;
    const boldW = (t: string) => ctx.measureText(t).width;
    ctx.font = `500 ${size}px ${FONT_STACK}`;
    const regW = (t: string) => ctx.measureText(t).width;
    const sepW = regW(sep);
    const lines: LegendItem[][] = [[]];
    let used = 0;
    for (const f of feriados) {
      const item: LegendItem = {
        bold: `${String(f.day).padStart(2, "0")}/${String(f.month).padStart(2, "0")}`,
        reg: ` ${f.name}`,
        boldW: 0,
        regW: 0,
      };
      item.boldW = boldW(item.bold);
      item.regW = regW(item.reg);
      const entryW = item.boldW + item.regW;
      const line = lines[lines.length - 1];
      const need = (line.length > 0 ? sepW : 0) + entryW;
      if (used + need > w && line.length > 0) {
        lines.push([item]);
        used = entryW;
      } else {
        line.push(item);
        used += need;
      }
    }
    return lines;
  };
  const legFloor = Math.max(24, Math.round(legSize0 * 0.72));
  let legSize = legSize0;
  let legendLines = wrapLegend(legSize);
  while (legendLines.length > 2 && legSize > legFloor) {
    legSize -= 2;
    legendLines = wrapLegend(legSize);
  }
  const legendH =
    legendLines.length > 0 ? legendLines.length * (legSize + 9) + 12 : 12;

  // ---- Dias: linha adapta à altura restante; feriado ganha BOLA cheia ----
  const daysBottom = y + h - legendH;
  const rowH = (daysBottom - daysTop) / grid.length;
  const daySize = Math.round(Math.min(w * 0.086, rowH * 0.62, 54));
  const circleD = daySize + Math.max(12, Math.round(daySize * 0.34));
  const numeroClaro = luminance(style.accentColor) > 0.55;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${daySize}px ${FONT_STACK}`;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < 7; c++) {
      const cell = grid[r][c];
      if (!cell) continue;
      const cx = x + colW * (c + 0.5);
      const cy = daysTop + rowH * r + rowH / 2;
      if (cell.holiday) {
        ctx.fillStyle = style.accentColor;
        ctx.beginPath();
        ctx.arc(cx, cy, circleD / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = numeroClaro ? "#1c1917" : "#ffffff";
      } else {
        ctx.fillStyle = cell.sunday ? style.accentColor : style.dayColor;
      }
      ctx.fillText(String(cell.day), cx, cy);
    }
  }

  // ---- Legenda "dd/mm nome" sob a grade (data negrito + nome regular) ----
  if (legendLines.length > 0) {
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const step = legSize + 9;
    const lastY = y + h - 8;
    const sepW = ctx.measureText(sep).width;
    ctx.font = `500 ${legSize}px ${FONT_STACK}`;
    legendLines.forEach((line, li) => {
      const yBase = lastY - (legendLines.length - 1 - li) * step;
      let lx = x + 2;
      line.forEach((item, ii) => {
        if (ii > 0) {
          ctx.font = `500 ${legSize}px ${FONT_STACK}`;
          ctx.fillStyle = style.accentColor;
          ctx.globalAlpha = 0.6;
          ctx.fillText(sep, lx, yBase);
          ctx.globalAlpha = 1;
          lx += sepW;
        }
        ctx.font = `700 ${legSize}px ${FONT_STACK}`;
        ctx.fillStyle = style.accentColor;
        ctx.fillText(item.bold, lx, yBase);
        lx += item.boldW;
        ctx.font = `500 ${legSize}px ${FONT_STACK}`;
        ctx.fillText(item.reg, lx, yBase);
        lx += item.regW;
      });
    });
  }
}

// ---------------------------------------------------------------------------
// Bandas de arte (topo e lateral) + folha completa
// ---------------------------------------------------------------------------

/** Desenha a banda de arte `rect` (x, largura) com posicionamento manual +
 * rodapé (título/ano + scrim). Usada pelo topo (Task 39) e pelas laterais
 * (Task 40) — a lateral traduz o contexto para o rodapé sair na faixa certa. */
function drawArtBand(
  ctx: CanvasRenderingContext2D,
  art: HTMLCanvasElement | null,
  bandX: number,
  bandW: number,
  bandH: number,
  label: string,
  style: CalendarStyle,
  year: number,
  scrimPx: number,
  showTitle: boolean,
  showYear: boolean,
  placement: ArtPlacement,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(bandX, 0, bandW, bandH);
  ctx.clip();
  ctx.translate(bandX, 0);
  if (art) {
    // Clipe: em "cover" com zoom a arte transborda a banda e invadiria os
    // meses — recorta tudo à banda.
    if (placement.fitMode === "contain") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, bandW, bandH);
    }
    const rect = computeArtRect(art, { width: bandW, height: bandH }, placement);
    drawArtRotated(ctx, art, rect, placement.rot ?? 0);
  } else {
    ctx.fillStyle = "#e7e5e4";
    ctx.fillRect(0, 0, bandW, bandH);
    ctx.fillStyle = "#78716c";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    fitFont(ctx, label, 700, 64, 38, bandW - 90);
    ctx.fillText(label, bandW / 2, bandH / 2 - 16);
    ctx.font = `500 44px ${FONT_STACK}`;
    ctx.fillText("sem arte", bandW / 2, bandH / 2 + 40);
  }
  ctx.restore();

  // Rodapé sobre a arte (título + ano + scrim — Tasks 37/38) com o MESMO
  // desenho da tenda: traduz para a lateral direita, escala s = 0,9.
  ctx.save();
  ctx.translate(bandX, 0);
  drawArtFooter(ctx, bandW, bandH, bandH, 0.9, style, year, scrimPx, showTitle, showYear);
  ctx.restore();
}

/**
 * Folha A4 do calendário de parede (1 página) nos 3 layouts:
 *  - topo: banda de arte no topo (artHeightMm) + rodapé + 12 meses em 4 × 3;
 *  - esquerda/direita: arte ocupa a altura toda numa lateral (sideArtWidthMm)
 *    + rodapé na base da faixa + 12 meses na outra metade em 2 × 6.
 */
export function composeParedeA4Sheet(
  art: HTMLCanvasElement | null,
  style: CalendarStyle,
  opts: ParedeA4Options,
): HTMLCanvasElement {
  const W = SHEET_W_PX;
  const H = SHEET_H_PX;
  const scrimPx = scrimHeightPx(opts.scrimMm);
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível neste navegador.");
  const label = paredeArtLabel(opts.layout);

  // Fundo branco: a banda recebe a arte; a área dos meses fica branca.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  if (opts.layout === "topo") {
    const artH = paredeArtHeightPx(opts.artHeightMm);
    drawArtBand(ctx, art, 0, W, artH, label, style, opts.year, scrimPx, opts.showTitle, opts.showYear, opts.placement);

    // ---- 12 meses em grade 4 × 3 ----
    const sideM = 60; // margem lateral dos meses (5 mm)
    const topGap = 64; // folga entre a arte e os meses
    const bottomM = 92; // margem inferior (~7,8 mm)
    const gapX = 50;
    const gapY = 46;
    const gridX0 = sideM;
    const gridY0 = artH + topGap;
    const cellW = (W - sideM * 2 - gapX * 3) / 4;
    const cellH = (H - gridY0 - bottomM - gapY * 2) / 3;
    for (let m = 0; m < 12; m++) {
      const col = m % 4;
      const row = Math.floor(m / 4);
      drawParedeMonth(
        ctx,
        m + 1,
        gridX0 + col * (cellW + gapX),
        gridY0 + row * (cellH + gapY),
        cellW,
        cellH,
        style,
        opts.year,
      );
    }
    return canvas;
  }

  // ---- Layout de lado (Task 40): arte numa lateral, meses 2 × 6 na outra ----
  const artW = paredeSideArtWidthPx(opts.sideArtWidthMm);
  const artRight = opts.layout === "direita";
  const bandX = artRight ? W - artW : 0;
  drawArtBand(ctx, art, bandX, artW, H, label, style, opts.year, scrimPx, opts.showTitle, opts.showYear, opts.placement);

  const monthsX0 = artRight ? 60 : artW + 56;
  const monthsX1 = artRight ? W - artW - 56 : W - 60;
  const gapX = 44;
  const gapY = 30;
  const padTop = 72;
  const padBottom = 84;
  const cellW = (monthsX1 - monthsX0 - gapX) / 2;
  const cellH = (H - padTop - padBottom - gapY * 5) / 6;
  for (let m = 0; m < 12; m++) {
    const col = m % 2;
    const row = Math.floor(m / 2);
    drawParedeMonth(
      ctx,
      m + 1,
      monthsX0 + col * (cellW + gapX),
      padTop + row * (cellH + gapY),
      cellW,
      cellH,
      style,
      opts.year,
    );
  }
  return canvas;
}
