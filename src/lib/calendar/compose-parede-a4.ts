/**
 * Calendário de PAREDE em folha A4 única (Task 39): arte no topo (full-bleed,
 * com o mesmo rodapé ajustável da tenda — título/ano ocultáveis + scrim) e os
 * 12 meses abaixo em grade 4 × 3. A arte aceita o MESMO posicionamento da
 * tenda (arraste + zoom + Enquadrar + âncora Topo/Base + Girar 90°, Tasks
 * 30/36/39) e a folha é 2480 × 3508 px = A4 a 300 DPI, impressa SÓ na frente —
 * sem dobra, sem corte, sem aba: a folha inteira é o calendário.
 */

import { makeCanvas } from "@/lib/print/analysis";
import { mmToPx } from "@/lib/print/constants";
import type { CalendarStyle } from "./compose";
import {
  SHEET_H_PX,
  SHEET_W_PX,
  computeArtRect,
  drawArtFooter,
  drawArtRotated,
  drawMiniMonth,
  scrimHeightPx,
  type ArtPlacement,
} from "./compose-tenda-a4";

const FONT_STACK = 'Arial, "Helvetica Neue", Helvetica, sans-serif';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Altura da banda de arte no topo — AJUSTÁVEL pelo slider da página, em mm.
 * Abaixo de ~80 mm o rodapé (título + ano) fica espremido; acima de ~160 mm
 * os meses murcham demais para caber 12. */
export const PAREDE_ART_H_MIN_MM = 80;
export const PAREDE_ART_H_MAX_MM = 160;
export const PAREDE_ART_H_DEFAULT_MM = 120;

export const PAREDE_SLOT_LABELS = ["Arte do topo"] as const;

export const paredeFilename = (year: number): string => `calendario-parede-a4-${year}.pdf`;

/** Altura da banda em px de impressão (300 DPI) para uma altura em mm —
 * a MESMA conversão alimenta editor e PDF: o visto é o impresso. */
export function paredeArtHeightPx(artHeightMm: number): number {
  const mm = clamp(artHeightMm, PAREDE_ART_H_MIN_MM, PAREDE_ART_H_MAX_MM);
  return Math.round(mmToPx(mm));
}

export interface ParedeA4Options {
  /** Altura da banda de arte no topo em mm — 80 a 160 (padrão 120). */
  artHeightMm: number;
  /** Altura da sombra na base da arte em mm — 0 a 40 (padrão 27; 0 = sem sombra). */
  scrimMm: number;
  /** Título e ano sobre a arte — ocultáveis (arte do cliente pode já trazê-los). */
  showTitle: boolean;
  showYear: boolean;
  /** Ano do calendário (grade e feriados). */
  year: number;
  /** Posicionamento da arte na banda do topo. */
  placement: ArtPlacement;
}

/**
 * Folha A4 do calendário de parede (1 página): banda de arte no topo com
 * posicionamento manual + rodapé (título/ano + scrim), e os 12 meses em
 * grade 4 × 3 logo abaixo, com margens e folgas fixas.
 */
export function composeParedeA4Sheet(
  art: HTMLCanvasElement | null,
  style: CalendarStyle,
  opts: ParedeA4Options,
): HTMLCanvasElement {
  const W = SHEET_W_PX;
  const H = SHEET_H_PX;
  const artH = paredeArtHeightPx(opts.artHeightMm);
  const scrimPx = scrimHeightPx(opts.scrimMm);
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível neste navegador.");

  // Fundo branco: a banda recebe a arte; a área dos meses fica branca.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // ---- Banda de arte no topo (full-bleed, com posicionamento manual + girar) ----
  if (art) {
    // Clipe: em "cover" com zoom a arte transborda e invadiria os meses —
    // recorta tudo à altura da banda.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, artH);
    ctx.clip();
    if (opts.placement.fitMode === "contain") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, artH);
    }
    const rect = computeArtRect(art, { width: W, height: artH }, opts.placement);
    drawArtRotated(ctx, art, rect, opts.placement.rot ?? 0);
    ctx.restore();
  } else {
    ctx.fillStyle = "#e7e5e4";
    ctx.fillRect(0, 0, W, artH);
    ctx.fillStyle = "#78716c";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 ${Math.round(64)}px ${FONT_STACK}`;
    ctx.fillText("Arte do topo", W / 2, artH / 2 - 16);
    ctx.font = `500 ${Math.round(44)}px ${FONT_STACK}`;
    ctx.fillText("sem arte", W / 2, artH / 2 + 40);
  }

  // ---- Rodapé sobre a arte (título + ano + scrim — Tasks 37/38) ----
  // s = 0,9: ano ≈ 16 mm e título ≈ 6,5 mm — o scrim padrão (27 mm) cobre os
  // dois; na parede a arte é a protagonista, o rodapé é discreto (e ocultável).
  drawArtFooter(ctx, W, artH, artH, 0.9, style, opts.year, scrimPx, opts.showTitle, opts.showYear);

  // ---- 12 meses em grade 4 × 3 ----
  // Margens menores que as do texto (a arte é full-bleed): os meses precisam
  // de respiro lateral, mas a folha tem de parecer cheia.
  const sideM = 60; // margem lateral dos meses (5 mm)
  const topGap = 70; // folga entre a arte e os meses
  const bottomM = 100; // margem inferior (8,5 mm)
  const gapX = 50;
  const gapY = 50;
  const gridX0 = sideM;
  const gridY0 = artH + topGap;
  const cellW = (W - sideM * 2 - gapX * 3) / 4;
  const cellH = (H - gridY0 - bottomM - gapY * 2) / 3;
  // A escala das métricas do mini-mês acompanha a largura da célula (na tenda,
  // a célula desenhada mede ~950 px com s = 1): mesma proporção aqui.
  const s = cellW / 950;
  for (let m = 0; m < 12; m++) {
    const col = m % 4;
    const row = Math.floor(m / 4);
    drawMiniMonth(
      ctx,
      m + 1,
      gridX0 + col * (cellW + gapX),
      gridY0 + row * (cellH + gapY),
      cellW,
      cellH,
      style,
      opts.year,
      s,
    );
  }
  return canvas;
}
