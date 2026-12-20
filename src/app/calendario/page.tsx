"use client";

/**
 * Calendário de Mesa Tenda (Tasks 28–31) — fluxo próprio, fora da imposição.
 *
 * Dois formatos no mesmo fluxo:
 *  - "Tenda A4 única" (padrão): UM calendário completo por folha A4 impressa
 *    FRENTE-E-VERSO (virar pela borda longa) — verso (Jul–Dez, de cabeça para
 *    baixo) + frente (Jan–Jun) + aba do pé, em 1 página. Dobra na cumeeira,
 *    dobra no pé, cola a aba por dentro → triângulo com pé firme na mesa.
 *    Pé ajustável (45–80 mm) e largura da faixa da arte ajustável (45–100 mm,
 *    Task 33). Sem marcas de dobra e sem página de instruções
 *    (a DMS entrega as tendas já dobradas).
 *  - "13 cartões": capa + 12 meses, 1 tenda por folha (mês seguinte no verso).
 *
 * Nos dois: arte do cliente + grade gerada automaticamente (feriados nacionais
 * BR, domingos destacados), cores de texto separadas — nome dos meses, números
 * dos dias e textos gerais, extraídas da arte no upload, com paleta da arte e
 * conta-gotas no editor —, prévia ao vivo, PDF 300 DPI e envio à Nuvem DMS. No A4 único a arte de cada face tem
 * editor de posicionamento (arrastar/zoom/preencher/enquadrar) com a mesma
 * matemática do PDF.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CloudUpload,
  Loader2,
  Printer,
  Upload,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useDeviceCode } from "@/hooks/use-nuvem";
import { ensureDeviceCode } from "@/lib/nuvem/device-code";
import { friendlyFirebaseError, uploadNuvemPdf } from "@/lib/nuvem/store";
import {
  DEFAULT_STYLE,
  PANEL_COUNT,
  composeFace,
  extractArtPalette,
  extractDominantColor,
  luminance,
  panelLabel,
  type CalendarStyle,
} from "@/lib/calendar/compose";
import { exportCalendarPdf, exportParedeA4Pdf, exportTendaA4Pdf } from "@/lib/calendar/pdf";
import {
  A4_SLOT_LABELS,
  ART_W_DEFAULT_MM,
  ART_W_MAX_MM,
  ART_W_MIN_MM,
  DEFAULT_PLACEMENT,
  FOOT_DEFAULT_MM,
  FOOT_MAX_MM,
  FOOT_MIN_MM,
  SCRIM_DEFAULT_MM,
  SCRIM_MAX_MM,
  SCRIM_MIN_MM,
  SHEET_H_PX,
  SHEET_W_PX,
  a4Filename,
  artWidthPx,
  composeTendaA4Sheet,
  legHeightPx,
  type ArtPlacement,
} from "@/lib/calendar/compose-tenda-a4";
import {
  PAREDE_ART_H_DEFAULT_MM,
  PAREDE_ART_H_MAX_MM,
  PAREDE_ART_H_MIN_MM,
  PAREDE_CURVE_MAX_MM,
  PAREDE_LAYOUT_LABELS,
  PAREDE_LAYOUT_ORDER,
  PAREDE_SIDE_W_DEFAULT_MM,
  PAREDE_SIDE_W_MAX_MM,
  PAREDE_SIDE_W_MIN_MM,
  type ParedeLayout,
  PAREDE_SLOT_LABELS,
  composeParedeA4Sheet,
  paredeArtHeightPx,
  paredeArtIsSquare,
  paredeArtLabel,
  paredeFilename,
  paredeSideArtWidthPx,
} from "@/lib/calendar/compose-parede-a4";
import { CALENDAR_YEAR } from "@/lib/calendar/dates";
import { ArtPlacementEditor } from "./art-placement-editor";

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Anos disponíveis no seletor — a grade e os feriados são recalculados por ano. */
const YEARS = [2026, 2027, 2028, 2029, 2030];

/** Formata mm aceitando meios (108,5). */
const fmtMm = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));

/** Formatos do calendário: folha única completa, 13 cartões (1 por mês) ou
 * parede A4 (arte no topo + 12 meses, Task 39). */
type CalFormat = "a4" | "cartoes" | "parede";

/** Campos de cor de texto, na ordem da UI. A paleta da arte e o conta-gotas
 *  aplicam ao último campo tocado (colorTarget); a extração da arte pinta os
 *  três de uma vez ("arte nova, cor nova"). */
const COLOR_FIELDS = [
  {
    key: "text",
    styleKey: "textColor",
    id: "text-color",
    label: "Cor dos textos gerais",
    hint: "Dias da semana, título da capa e ano.",
  },
  {
    key: "month",
    styleKey: "monthColor",
    id: "month-color",
    label: "Cor dos meses",
    hint: "Nome de cada mês no calendário.",
  },
  {
    key: "day",
    styleKey: "dayColor",
    id: "day-color",
    label: "Cor dos números",
    hint: "Dias do mês — domingos e feriados ficam na cor de destaque.",
  },
] as const;

type ColorTarget = (typeof COLOR_FIELDS)[number]["key"];

/** Parcial do estilo com os TRÊS campos de cor de texto = `hex` — usado quando
 *  uma cor única deve dominar tudo (extração da arte no upload/botão). */
const artColorsAll = (hex: string): Pick<CalendarStyle, "textColor" | "monthColor" | "dayColor"> => ({
  textColor: hex,
  monthColor: hex,
  dayColor: hex,
});

/** Decodifica o arquivo enviado em um canvas no tamanho natural. */
async function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Falha ao decodificar ${file.name}.`));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d")!.drawImage(img, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Quality = { level: "ok" | "warn" | "bad"; text: string };

/** DPI efetivo da arte na largura em que ela é impressa — aviso de qualidade. */
function qualityNote(art: HTMLCanvasElement | null, widthMm: number): Quality | null {
  if (!art) return null;
  const dpi = Math.round(art.width / (widthMm / 25.4));
  if (dpi < 100) return { level: "bad", text: `≈${dpi} DPI — ficará granulado no impresso. Prefira uma imagem maior.` };
  if (dpi < 150) return { level: "warn", text: `≈${dpi} DPI — aceitável, mas o ideal é 150 DPI ou mais.` };
  return { level: "ok", text: `≈${dpi} DPI — boa para impressão.` };
}

export default function CalendarioPage() {
  const { toast } = useToast();
  const { code } = useDeviceCode();

  /** Formato escolhido: folha A4 única completa (padrão) ou 13 cartões. */
  const [format, setFormat] = useState<CalFormat>("a4");

  /** Artes decodificadas por slot — ref para não irar re-render a cada upload. */
  const artsRef = useRef<(HTMLCanvasElement | null)[]>(Array(PANEL_COUNT).fill(null));
  const [thumbs, setThumbs] = useState<(string | null)[]>(Array(PANEL_COUNT).fill(null));
  const [selected, setSelected] = useState(0);
  const [version, setVersion] = useState(0);

  const [style, setStyle] = useState<CalendarStyle>(DEFAULT_STYLE);
  /** Campo de cor ativo: paleta da arte e conta-gotas aplicam a ele. */
  const [colorTarget, setColorTarget] = useState<ColorTarget>("text");
  const colorStyleKey = COLOR_FIELDS.find((f) => f.key === colorTarget)!.styleKey;
  const colorTargetLabel = COLOR_FIELDS.find((f) => f.key === colorTarget)!.label;
  const setTextColor = (key: (typeof COLOR_FIELDS)[number]["styleKey"], hex: string) =>
    setStyle((s) => ({ ...s, [key]: hex }) as CalendarStyle);
  /** Paleta extraída da arte principal (frente/capa) — swatches do seletor rápido. */
  const [palette, setPalette] = useState<string[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  /** Ano do calendário (grade e feriados recalculados). */
  const [year, setYear] = useState(CALENDAR_YEAR);
  /** Pé da tenda (aba de colagem) em mm — o resto da altura vira as 2 faces. */
  const [footMm, setFootMm] = useState(FOOT_DEFAULT_MM);
  /** Largura da faixa de arte em mm — os mini-meses ocupam o que sobra na face. */
  const [artWidthMm, setArtWidthMm] = useState(ART_W_DEFAULT_MM);
  /** Altura da sombra na base da faixa em mm — 0 desliga (arte fica inteira). */
  const [scrimMm, setScrimMm] = useState(SCRIM_DEFAULT_MM);
  /** Título/ano sobre a arte ocultáveis — arte do cliente pode já trazê-los. */
  const [showTitle, setShowTitle] = useState(true);
  const [showYear, setShowYear] = useState(true);
  /** Altura da banda de arte do parede no topo em mm — os meses ocupam o resto. */
  const [artHeightMm, setArtHeightMm] = useState(PAREDE_ART_H_DEFAULT_MM);
  /** Layout da folha do parede (Task 40): arte no topo ou de lado. */
  const [paredeLayout, setParedeLayout] = useState<ParedeLayout>("topo");
  /** Largura da arte DE LADO em mm — os meses 2 × 6 ocupam o resto da largura. */
  const [sideArtWidthMm, setSideArtWidthMm] = useState(PAREDE_SIDE_W_DEFAULT_MM);
  /** Arte do cabeçalho (Task 42): no layout de canto, uma SEGUNDA arte
   * quadrada pode substituir o bloco de ano/título do canto oposto. */
  const [useHeaderArt, setUseHeaderArt] = useState(false);
  /** Cor própria do ano no bloco de cabeçalho (Task 42) — null usa a cor de
   * destaque (comportamento padrão). */
  const [yearColor, setYearColor] = useState<string | null>(null);
  /** Envergadura da curva no rodapé da arte (Task 43) em mm — 0 = borda reta. */
  const [curveMm, setCurveMm] = useState(0);
  /** Posicionamento da arte por slot (editor arrastar/zoom). */
  const [placements, setPlacements] = useState<ArtPlacement[]>([
    DEFAULT_PLACEMENT,
    DEFAULT_PLACEMENT,
  ]);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const singleInputRef = useRef<HTMLInputElement>(null);
  const multiInputRef = useRef<HTMLInputElement>(null);

  const isA4 = format === "a4";
  const isParede = format === "parede";
  const legH = legHeightPx(footMm).leg;
  const faceMm = (297 - footMm) / 2;
  /** Largura da faixa de arte em px de impressão — editor e PDF usam a mesma. */
  const artW = artWidthPx(artWidthMm);
  /** Altura da banda de arte do parede em px — editor e PDF usam a mesma. */
  const paredeArtH = paredeArtHeightPx(artHeightMm);
  /** Layout de lado (esquerda/direita) — arte ocupa a altura toda da folha. */
  const isParedeLado = isParede && (paredeLayout === "esquerda" || paredeLayout === "direita");
  /** Layout de canto (Task 41) — arte quadrada num canto superior, bloco de
   * cabeçalho no canto oposto e meses em grade 3 × 4. */
  const isParedeCanto =
    isParede && (paredeLayout === "canto-esquerda" || paredeLayout === "canto-direita");
  /** Largura da arte de lado em px de impressão — editor e PDF usam a mesma. */
  const paredeSideArtW = paredeSideArtWidthPx(sideArtWidthMm);
  /** 2º slot do cabeçalho (Task 42): canto + "arte no lugar do ano" ligado. */
  const paredeHeaderSlot = isParedeCanto && useHeaderArt;
  const slotCount = isA4
    ? A4_SLOT_LABELS.length
    : isParede
      ? paredeHeaderSlot
        ? 2
        : PAREDE_SLOT_LABELS.length
      : PANEL_COUNT;
  const slotLabel = (i: number) =>
    isA4
      ? A4_SLOT_LABELS[i]
      : isParede
        ? i === 0 || !paredeHeaderSlot
          ? paredeArtLabel(paredeLayout)
          : "Arte do cabeçalho"
        : panelLabel(i);
  const filled = thumbs.slice(0, slotCount).filter(Boolean).length;
  const allFilled = filled === slotCount;
  const note = qualityNote(artsRef.current[selected], isA4 ? artWidthMm : 210);
  /** No A4 único e no parede, só a arte principal é obrigatória (no A4, o
   * verso repete a frente; no parede há uma arte só). */
  const canExport = isA4 || isParede ? Boolean(thumbs[0]) : allFilled;

  const switchFormat = (next: CalFormat) => {
    setFormat(next);
    setSelected(0);
    if (next === "parede") {
      // O parede só usa o slot 0 por padrão: limpa qualquer arte herdada de
      // outro formato para o 2º slot do cabeçalho (Task 42) começar vazio —
      // sem fazer uma arte antiga aparecer de surpresa no bloco.
      artsRef.current[1] = null;
      setThumbs((prev) => {
        const copy = [...prev];
        copy[1] = null;
        return copy;
      });
      setPlacements((prev) => [prev[0], DEFAULT_PLACEMENT]);
    }
  };

  /** Troca o ano; se o título ainda é o automático "Calendário AAAA", acompanha. */
  const changeYear = (next: number) => {
    setYear(next);
    setStyle((s) =>
      /^Calendário \d{4}$/.test(s.coverTitle) ? { ...s, coverTitle: `Calendário ${next}` } : s,
    );
  };

  /** No A4 único: copia a arte da frente para o verso (mesma arte nos dois lados). */
  const reuseArtBothSides = () => {
    const art = artsRef.current[0];
    if (!art) return;
    artsRef.current[1] = art;
    setThumbs((prev) => {
      const next = [...prev];
      next[1] = art.toDataURL("image/jpeg", 0.55);
      return next;
    });
    setPlacements((prev) => [prev[0], prev[0]]);
    setVersion((v) => v + 1);
  };

  /** Arte nova no slot principal (frente/capa): paleta e cores acompanham —
   *  "arte nova, cor nova" nos TRÊS campos (o usuário depois afina um a um). */
  const applyArtColors = (art: HTMLCanvasElement) => {
    setPalette(extractArtPalette(art));
    setStyle((s) => ({ ...s, ...artColorsAll(extractDominantColor(art)) }));
  };

  /** Arte QUADRADA no parede (Task 40): muda o layout para a arte de lado
   * (esquerda) automaticamente — os 12 meses passam para a grade 2 × 6 e
   * ficam ~25% maiores. Só troca partindo do topo (não sobrescreve escolha
   * manual do usuário); dá um aviso explicando onde desfazer. */
  const maybeSideLayout = (art: HTMLCanvasElement) => {
    if (isParede && paredeLayout === "topo" && paredeArtIsSquare(art)) {
      setParedeLayout("esquerda");
      toast({
        title: "Arte quadrada — folha mudou para a arte à esquerda",
        description:
          "No layout de lado os 12 meses ficam maiores (grade 2 × 6). Escolha entre os 5 layouts no card Layout da folha.",
      });
    }
  };

  const handleFiles = useCallback(
    async (files: FileList, replaceSlot: number | null) => {
      const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
      if (list.length === 0) return;
      if (list.length > 1) list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      try {
        if (list.length === 1 && replaceSlot !== null) {
          const art = await fileToCanvas(list[0]);
          artsRef.current[replaceSlot] = art;
          setThumbs((prev) => {
            const next = [...prev];
            next[replaceSlot] = art.toDataURL("image/jpeg", 0.55);
            return next;
          });
          // Arte nova, enquadramento novo: zera o posicionamento deste slot.
          setPlacements((prev) =>
            prev.map((p, i) => (i === replaceSlot ? DEFAULT_PLACEMENT : p)),
          );
          if (replaceSlot === 0) {
            applyArtColors(art);
            maybeSideLayout(art);
          }
          setSelected(replaceSlot);
          setVersion((v) => v + 1);
          return;
        }
        let slot = 0;
        let count = 0;
        for (const file of list) {
          while (slot < slotCount && artsRef.current[slot]) slot++;
          if (slot >= slotCount) break;
          const art = await fileToCanvas(file);
          artsRef.current[slot] = art;
          if (slot === 0) {
            applyArtColors(art);
            maybeSideLayout(art);
          }
          const idx = slot;
          setThumbs((prev) => {
            const next = [...prev];
            next[idx] = art.toDataURL("image/jpeg", 0.55);
            return next;
          });
          slot++;
          count++;
        }
        setPlacements([DEFAULT_PLACEMENT, DEFAULT_PLACEMENT]);
        setVersion((v) => v + 1);
        toast({
          title: `${count} arte${count > 1 ? "s" : ""} importada${count > 1 ? "s" : ""}`,
          description:
            count < list.length
              ? `Só havia espaço para ${count} — os painéis restantes já tinham arte.`
              : isA4
                ? "Preenchidos em ordem: frente (Jan–Jun) e verso (Jul–Dez)."
                : "Preenchidos em ordem: capa, janeiro a dezembro (ordem alfabética dos arquivos).",
        });
      } catch (err) {
        toast({
          title: "Falha ao importar arte",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        });
      }
    },
    [toast, isA4, isParede, paredeLayout, slotCount],
  );

  // Prévia — recomposta ao trocar arte, painel, formato, estilo, ano, pé ou
  // posicionamento da arte. No A4 único gera a folha completa (1 página); nos
  // 13 cartões mostra a face selecionada.
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      try {
        if (isA4) {
          const sheet = composeTendaA4Sheet(
            artsRef.current[0],
            artsRef.current[1],
            style,
            {
              footMm,
              artWidthMm,
              scrimMm,
              showTitle,
              showYear,
              year,
              placementFront: placements[0],
              placementBack: placements[1],
            },
          );
          const url = sheet.toDataURL("image/jpeg", 0.9);
          if (alive) {
            setPreview(url);
            setPreviewError(null);
          }
        } else if (isParede) {
          const sheet = composeParedeA4Sheet(artsRef.current[0], style, {
            layout: paredeLayout,
            artHeightMm,
            sideArtWidthMm,
            scrimMm,
            showTitle,
            showYear,
            year,
            placement: placements[0],
            yearColor,
            headerArt: paredeHeaderSlot ? (artsRef.current[1] ?? null) : null,
            headerPlacement: placements[1],
            curveMm,
          });
          const url = sheet.toDataURL("image/jpeg", 0.9);
          if (alive) {
            setPreview(url);
            setPreviewError(null);
          }
        } else {
          const face = composeFace(selected, artsRef.current[selected], style);
          const url = face.toDataURL("image/jpeg", 0.9);
          if (alive) {
            setPreview(url);
            setPreviewError(null);
          }
        }
      } catch (err) {
        if (alive) setPreviewError(err instanceof Error ? err.message : String(err));
      }
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [selected, style, version, isA4, isParede, footMm, artWidthMm, artHeightMm, paredeLayout, sideArtWidthMm, scrimMm, showTitle, showYear, year, placements, paredeHeaderSlot, yearColor, curveMm]);

  const handleExtractColor = () => {
    // No A4 único a referência é a arte da frente; nos 13 cartões, a do painel aberto.
    const art = isA4
      ? (artsRef.current[0] ?? artsRef.current[1] ?? null)
      : (artsRef.current[selected] ?? artsRef.current.find(Boolean) ?? null);
    if (!art) {
      toast({
        title: "Sem arte para analisar",
        description: "Envie a arte de um painel primeiro — a cor é extraída dela.",
        variant: "destructive",
      });
      return;
    }
    const color = extractDominantColor(art);
    setStyle((s) => ({ ...s, ...artColorsAll(color) }));
    toast({
      title: "Cor extraída da arte",
      description: `${color.toUpperCase()} aplicado a meses, números e textos gerais — afine cada campo se quiser variar.`,
    });
  };

  const handleExport = async () => {
    if (exporting) return;
    if (isA4) {
      if (!artsRef.current[0]) {
        toast({
          title: "Falta a arte da frente",
          description: "Envie a arte da frente (Jan–Jun). Se não enviar outra, o verso repete a mesma arte.",
          variant: "destructive",
        });
        return;
      }
    } else if (isParede) {
      if (!artsRef.current[0]) {
        toast({
          title: `Falta a ${paredeArtLabel(paredeLayout).toLowerCase()}`,
          description: "Envie a arte da folha — os 12 meses são gerados pelo app.",
          variant: "destructive",
        });
        return;
      }
    } else {
      const missing = artsRef.current.findIndex((a) => !a);
      if (missing >= 0) {
        setSelected(missing);
        toast({
          title: "Faltam artes",
          description: `Preencha os 13 painéis — o primeiro vazio é "${panelLabel(missing)}".`,
          variant: "destructive",
        });
        return;
      }
    }
    setExporting(true);
    setExportProgress(0);
    try {
      if (isA4) {
        const sheet = composeTendaA4Sheet(
          artsRef.current[0],
          artsRef.current[1],
          style,
          { footMm, artWidthMm, scrimMm, showTitle, showYear, year, placementFront: placements[0], placementBack: placements[1] },
        );
        setExportProgress(60);
        await tick();
        const result = await exportTendaA4Pdf(sheet, {
          filename: a4Filename(year),
          quality: 0.95,
        });
        setPdfBlob(result.blob);
        setExportProgress(100);
        toast({
          title: "PDF gerado com sucesso",
          description:
            "1 página A4 (folha frente-e-verso) — o download começou. Imprima frente-e-verso (virar pela borda longa) e mande vincar nas medidas do card Como imprimir.",
        });
      } else if (isParede) {
        const sheet = composeParedeA4Sheet(artsRef.current[0], style, {
          layout: paredeLayout,
          artHeightMm,
          sideArtWidthMm,
          scrimMm,
          showTitle,
          showYear,
          year,
          placement: placements[0],
          yearColor,
          headerArt: paredeHeaderSlot ? (artsRef.current[1] ?? null) : null,
          headerPlacement: placements[1],
          curveMm,
        });
        setExportProgress(60);
        await tick();
        const result = await exportParedeA4Pdf(sheet, {
          filename: paredeFilename(year),
          quality: 0.95,
        });
        setPdfBlob(result.blob);
        setExportProgress(100);
        toast({
          title: "PDF gerado com sucesso",
          description:
            "1 página A4 — o download começou. Imprima só a frente (250–300 g), sem dobra e sem corte: a folha inteira é o calendário.",
        });
      } else {
        const faces: HTMLCanvasElement[] = [];
        for (let i = 0; i < PANEL_COUNT; i++) {
          faces.push(composeFace(i, artsRef.current[i], style));
          setExportProgress(Math.round(((i + 1) / PANEL_COUNT) * 85));
          await tick();
        }
        const result = await exportCalendarPdf(faces, {
          filename: "calendario-tenda-2027.pdf",
          quality: 0.95,
        });
        setPdfBlob(result.blob);
        setExportProgress(100);
        toast({
          title: "PDF gerado com sucesso",
          description: `${result.pages} folhas tenda — o download começou. Dobre UMA folha de teste antes de rodar tudo.`,
        });
      }
    } catch (err) {
      toast({
        title: "Falha ao gerar o PDF",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  const handleNuvem = async () => {
    if (!pdfBlob || uploading) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const deviceCode = ensureDeviceCode();
      await uploadNuvemPdf(
        deviceCode,
        pdfBlob,
        isA4
          ? {
              name: a4Filename(year),
              product: "calendario-tenda-a4",
              productName: "Calendário Tenda A4 (com pé)",
            }
          : isParede
            ? {
                name: paredeFilename(year),
                product: "calendario-parede-a4",
                productName: "Calendário de Parede A4",
              }
            : {
                name: "calendario-tenda-2027.pdf",
                product: "calendario-tenda",
                productName: "Calendário de Mesa Tenda",
              },
        setUploadProgress,
      );
      toast({
        title: "Enviado para a nuvem",
        description: "No PC, abra a Nuvem DMS (ícone de nuvem no topo) — o PDF já está na fila.",
      });
    } catch (err) {
      toast({
        title: "Falha ao enviar para a nuvem",
        description: friendlyFirebaseError(err),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const setFit = (fitMode: CalendarStyle["fitMode"]) => setStyle((s) => ({ ...s, fitMode }));

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" asChild>
              <Link href="/" aria-label="Voltar ao início">
                <ArrowLeft className="h-5 w-5" />
              </Link>
            </Button>
            <h1 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
              <CalendarDays className="h-5 w-5 text-primary" />
              Calendário {isParede ? "de Parede" : "de Mesa Tenda"} {year}
            </h1>
          </div>
          <p className="hidden text-xs text-muted-foreground sm:block">
            {isA4
              ? "1 folha A4 frente-e-verso · tenda com pé · 2 vincos"
              : isParede
                ? "1 folha A4 · arte no topo + 12 meses · sem dobra"
                : "Tenda A5 · 1 por folha A4 · dobra no meio"}
          </p>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-4 px-4 py-6 lg:grid-cols-[330px_1fr]">
        {/* ---- Coluna esquerda: formato, artes e instruções ---- */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Formato</CardTitle>
              <CardDescription>
                Três produtos, um só fluxo: envie a arte e personalize tudo.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              <button
                type="button"
                onClick={() => switchFormat("a4")}
                aria-pressed={isA4}
                className={`rounded-md border-2 p-3 text-left transition ${
                  isA4 ? "border-primary bg-primary/5" : "border-border hover:border-ring"
                }`}
              >
                <span className="block text-sm font-semibold">Tenda A4 única</span>
                <span className="block text-xs text-muted-foreground">
                  1 folha com o calendário completo: frente com arte + Jan–Jun, verso com arte +
                  Jul–Dez. Imprima frente-e-verso, dobre a cumeeira e o pé e cole a aba — tenda
                  triangular firme na mesa.
                </span>
              </button>
              <button
                type="button"
                onClick={() => switchFormat("parede")}
                aria-pressed={isParede}
                className={`rounded-md border-2 p-3 text-left transition ${
                  isParede ? "border-primary bg-primary/5" : "border-border hover:border-ring"
                }`}
              >
                <span className="block text-sm font-semibold">Parede A4</span>
                <span className="block text-xs text-muted-foreground">
                  1 folha com a arte do cliente no topo e os 12 meses abaixo em grade — imprima
                  só a frente, sem dobra e sem corte: a folha inteira é o calendário de parede.
                </span>
              </button>
              <button
                type="button"
                onClick={() => switchFormat("cartoes")}
                aria-pressed={format === "cartoes"}
                className={`rounded-md border-2 p-3 text-left transition ${
                  format === "cartoes" ? "border-primary bg-primary/5" : "border-border hover:border-ring"
                }`}
              >
                <span className="block text-sm font-semibold">13 cartões</span>
                <span className="block text-xs text-muted-foreground">
                  Capa + 12 meses, 1 tenda por folha (o verso de cada cartão é o mês seguinte).
                </span>
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Artes ({filled}/{slotCount})</CardTitle>
              <CardDescription>
                {isA4
                  ? "Frente e verso. Sem arte no verso, a frente é repetida automaticamente."
                  : isParede
                    ? paredeHeaderSlot
                      ? "As duas artes da folha (canto e cabeçalho) — os 12 meses são gerados pelo app."
                      : isParedeCanto
                        ? "A arte do canto da folha — os 12 meses são gerados pelo app."
                        : "A arte do topo da folha — os 12 meses são gerados pelo app."
                    : "Capa + 12 meses. \u0022Enviar várias\u0022 preenche em ordem alfabética dos arquivos."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className={isA4 ? "grid grid-cols-2 gap-2" : isParede ? (isParedeCanto ? "grid grid-cols-2 gap-2" : "grid grid-cols-1 gap-2") : "grid grid-cols-3 gap-2"}>
                {Array.from({ length: slotCount }, (_, i) => {
                  const thumb = thumbs[i];
                  const active = selected === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelected(i)}
                      className={`group relative overflow-hidden rounded-md border-2 transition ${
                        active ? "border-primary" : "border-transparent hover:border-border"
                      }`}
                      aria-label={`Painel ${slotLabel(i)}${thumb ? " — preenchido" : " — vazio"}`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          className={
                            isA4
                              ? "aspect-[3/4] w-full object-cover"
                              : isParede
                                ? isParedeCanto
                                  ? "aspect-square w-full object-cover"
                                  : "aspect-[210/120] w-full object-cover"
                                : "aspect-[210/148.5] w-full object-cover"
                          }
                        />
                      ) : (
                        <span
                          className={`flex ${
                            isA4
                              ? "aspect-[3/4]"
                              : isParede
                                ? isParedeCanto
                                  ? "aspect-square"
                                  : "aspect-[210/120]"
                                : "aspect-[210/148.5]"
                          } w-full items-center justify-center border-dashed bg-muted/50 text-muted-foreground`}
                        >
                          <Upload className="h-4 w-4" />
                        </span>
                      )}
                      <span className="block truncate bg-background/85 px-1 py-0.5 text-center text-[10px] font-medium">
                        {slotLabel(i)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => singleInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" /> Este painel
                </Button>
                <Button variant="outline" size="sm" onClick={() => multiInputRef.current?.click()}>
                  <Upload className="h-4 w-4" /> Enviar várias
                </Button>
              </div>
              {isA4 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={reuseArtBothSides}
                  disabled={!thumbs[0] || Boolean(thumbs[1])}
                >
                  Usar a mesma arte nos dois lados
                </Button>
              )}
              <input
                ref={singleInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleFiles(e.target.files, selected);
                  e.target.value = "";
                }}
              />
              <input
                ref={multiInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleFiles(e.target.files, null);
                  e.target.value = "";
                }}
              />
            </CardContent>
          </Card>

          {(isA4 || isParede) && thumbs[selected] && artsRef.current[selected] && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Ajuste da arte — {slotLabel(selected)}</CardTitle>
                <CardDescription>
                  Posicione, recorte, dê zoom e gire a arte exatamente onde ela vai imprimir.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ArtPlacementEditor
                  art={artsRef.current[selected]}
                  bandW={isParede ? (isParedeLado || isParedeCanto ? paredeSideArtW : SHEET_W_PX) : artW}
                  bandH={isParede ? (isParedeLado ? SHEET_H_PX : isParedeCanto ? paredeSideArtW : paredeArtH) : legH}
                  placement={placements[selected] ?? DEFAULT_PLACEMENT}
                  onChange={(p) =>
                    setPlacements((prev) => prev.map((x, i) => (i === selected ? p : x)))
                  }
                  onPickColor={(hex) => setTextColor(colorStyleKey, hex)}
                />
              </CardContent>
            </Card>
          )}

          {isA4 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Pé da tenda (aba de colagem)</CardTitle>
                <CardDescription>
                  A aba dobra para dentro e cola na face de trás — vira o assoalho do triângulo.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                <input
                  id="foot-range"
                  type="range"
                  min={FOOT_MIN_MM}
                  max={FOOT_MAX_MM}
                  step={1}
                  value={footMm}
                  onChange={(e) => setFootMm(Number(e.target.value))}
                  className="w-full accent-primary"
                  aria-label="Largura do pé da tenda em milímetros"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{FOOT_MIN_MM} mm</span>
                  <span className="text-sm font-semibold text-foreground">{footMm} mm</span>
                  <span>{FOOT_MAX_MM} mm</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Faces com {fmtMm(faceMm)} mm de altura cada. Pé maior = tenda mais aberta e
                  estável; menor = tenda mais fechada. A folha fecha exata em 297 mm — mande
                  vincar nas posições indicadas no card "Como imprimir".
                </p>
              </CardContent>
            </Card>
          )}

          {isA4 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Largura da área da arte</CardTitle>
                <CardDescription>
                  A faixa vertical que leva a arte e o título nas duas faces — os 6 mini-meses de
                  cada lado ocupam o que sobra.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                <input
                  id="art-width-range"
                  type="range"
                  min={ART_W_MIN_MM}
                  max={ART_W_MAX_MM}
                  step={0.5}
                  value={artWidthMm}
                  onChange={(e) => setArtWidthMm(Number(e.target.value))}
                  className="w-full accent-primary"
                  aria-label="Largura da área da arte em milímetros"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{ART_W_MIN_MM} mm</span>
                  <span className="text-sm font-semibold text-foreground">
                    {fmtMm(artWidthMm)} mm
                  </span>
                  <span>{ART_W_MAX_MM} mm</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Padrão de {fmtMm(ART_W_DEFAULT_MM)} mm. Mais larga = mais arte e menos espaço
                  para os meses; mais estreita = o contrário. Vale para frente e verso, e o
                  recorte da arte se adapta ao novo formato da faixa.
                </p>
              </CardContent>
            </Card>
          )}

          {isParede && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Layout da folha</CardTitle>
                <CardDescription>
                  Arte quadrada fica melhor de lado ou no canto superior: de lado os 12 meses
                  passam para a grade 2 × 6; no canto eles descem para a grade 3 × 4 de largura
                  total, com o bloco de ano e título no canto oposto. Ao enviar uma arte quadrada
                  o app muda para a esquerda sozinho — daí é só escolher aqui entre os 5 layouts.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2">
                {PAREDE_LAYOUT_ORDER.map((l) => (
                  <button
                    key={l}
                    type="button"
                    data-testid={`layout-${l}`}
                    aria-pressed={paredeLayout === l}
                    onClick={() => setParedeLayout(l)}
                    className={`rounded-md border-2 p-3 text-left transition ${
                      paredeLayout === l ? "border-primary bg-primary/5" : "border-border hover:border-ring"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{PAREDE_LAYOUT_LABELS[l]}</span>
                  </button>
                ))}
              </CardContent>
            </Card>
          )}

          {isParede && paredeLayout === "topo" && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Altura da área da arte</CardTitle>
                <CardDescription>
                  A faixa do topo que leva a arte — os 12 meses abaixo ocupam o resto da folha.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                <input
                  id="art-height-range"
                  type="range"
                  min={PAREDE_ART_H_MIN_MM}
                  max={PAREDE_ART_H_MAX_MM}
                  step={1}
                  value={artHeightMm}
                  onChange={(e) => setArtHeightMm(Number(e.target.value))}
                  className="w-full accent-primary"
                  aria-label="Altura da área da arte em milímetros"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{PAREDE_ART_H_MIN_MM} mm</span>
                  <span className="text-sm font-semibold text-foreground">
                    {fmtMm(artHeightMm)} mm
                  </span>
                  <span>{PAREDE_ART_H_MAX_MM} mm</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Padrão de {PAREDE_ART_H_DEFAULT_MM} mm. Mais alta = mais destaque para a arte e
                  meses menores; mais baixa = meses maiores e mais legíveis de longe.
                </p>
              </CardContent>
            </Card>
          )}

          {(isParedeLado || isParedeCanto) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {isParedeCanto ? "Tamanho da arte do canto" : "Largura da área da arte"}
                </CardTitle>
                <CardDescription>
                  {isParedeCanto
                    ? "A arte quadrada ocupa o canto superior e o bloco com o ano e o título fica no canto oposto — os 12 meses passam para a grade 3 × 4 de largura total."
                    : "A faixa vertical leva a arte pela altura toda da folha — os 12 meses em grade 2 × 6 ocupam o resto da largura."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                <input
                  id="art-side-width-range"
                  type="range"
                  min={PAREDE_SIDE_W_MIN_MM}
                  max={PAREDE_SIDE_W_MAX_MM}
                  step={1}
                  value={sideArtWidthMm}
                  onChange={(e) => setSideArtWidthMm(Number(e.target.value))}
                  className="w-full accent-primary"
                  aria-label="Largura da área da arte em milímetros"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{PAREDE_SIDE_W_MIN_MM} mm</span>
                  <span className="text-sm font-semibold text-foreground">
                    {fmtMm(sideArtWidthMm)} mm
                  </span>
                  <span>{PAREDE_SIDE_W_MAX_MM} mm</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Padrão de {PAREDE_SIDE_W_DEFAULT_MM} mm. Mais larga = mais arte e meses menores;
                  mais estreita = meses maiores e mais legíveis de longe.
                </p>
              </CardContent>
            </Card>
          )}

          {isParede && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Envergadura da curva no rodapé da arte</CardTitle>
                <CardDescription>
                  A borda da arte que enfrenta os meses desce no centro, em arco suave — como no
                  modelo de açaíteria. Vale para todos os layouts do parede.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                <input
                  id="curve-range"
                  type="range"
                  min={0}
                  max={PAREDE_CURVE_MAX_MM}
                  step={1}
                  value={curveMm}
                  onChange={(e) => setCurveMm(Number(e.target.value))}
                  className="w-full accent-primary"
                  aria-label="Envergadura da curva no rodapé da arte em milímetros"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>0 mm (borda reta)</span>
                  <span className="text-sm font-semibold text-foreground">
                    {fmtMm(curveMm)} mm
                  </span>
                  <span>{PAREDE_CURVE_MAX_MM} mm</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Padrão de 0 mm = borda reta, como sempre. Os 12 meses descem junto com o arco —
                  nada da arte invade a grade em nenhuma regulagem.
                </p>
              </CardContent>
            </Card>
          )}

          {(isA4 || isParede) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {isParedeCanto ? "Ano e título" : "Rodapé da arte"}
                </CardTitle>
                <CardDescription>
                  {isParedeCanto
                    ? "O ano e o título compõem o bloco ao lado da arte — com cor própria para o ano, ou trocados por uma segunda arte quadrada se quiser."
                    : "O título e o ano impressos sobre a arte na base da faixa, e a sombra que dá contraste a eles — desligue quando a arte já traz esses textos."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="show-title"
                      data-testid="show-title-switch"
                      checked={showTitle}
                      onCheckedChange={setShowTitle}
                    />
                    <Label htmlFor="show-title" className="text-sm font-normal">
                      Mostrar título
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      id="show-year"
                      data-testid="show-year-switch"
                      checked={showYear}
                      onCheckedChange={setShowYear}
                    />
                    <Label htmlFor="show-year" className="text-sm font-normal">
                      Mostrar ano
                    </Label>
                  </div>
                </div>
                {isParedeCanto && (
                  <>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                      <div className="flex items-center gap-2">
                        <Switch
                          id="header-art"
                          data-testid="header-art-switch"
                          checked={useHeaderArt}
                          onCheckedChange={setUseHeaderArt}
                        />
                        <Label htmlFor="header-art" className="text-sm font-normal">
                          Arte no lugar do ano e título
                        </Label>
                      </div>
                    </div>
                    {!useHeaderArt && (
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            id="year-color"
                            type="color"
                            data-testid="year-color-input"
                            value={yearColor ?? style.accentColor}
                            onChange={(e) => setYearColor(e.target.value)}
                            className="h-9 w-14 cursor-pointer rounded-md border bg-background p-1"
                            aria-label="Cor do ano no bloco de cabeçalho"
                          />
                          <Label htmlFor="year-color" className="text-sm font-normal">
                            Cor do ano
                          </Label>
                        </div>
                        {yearColor && (
                          <button
                            type="button"
                            data-testid="year-color-reset"
                            onClick={() => setYearColor(null)}
                            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                          >
                            voltar à cor de destaque
                          </button>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {useHeaderArt
                        ? "O bloco do canto oposto vira um segundo espaço de arte quadrada (do mesmo tamanho da arte do canto) — envie a arte no 2º slot da seção Artes e ajuste com o mesmo editor de posicionamento."
                        : "O ano usa a cor de destaque por padrão; escolha uma cor própria acima se quiser. Com a arte do cabeçalho ligada, ela substitui o ano, a régua e o título."}
                    </p>
                  </>
                )}
                {!isParedeCanto && (
                  <>
                    <input
                      id="scrim-range"
                      type="range"
                      min={SCRIM_MIN_MM}
                      max={SCRIM_MAX_MM}
                      step={1}
                      value={scrimMm}
                      onChange={(e) => setScrimMm(Number(e.target.value))}
                      className="w-full accent-primary"
                      aria-label="Altura da sombra em milímetros"
                    />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>0 mm (sem sombra)</span>
                      <span className="text-sm font-semibold text-foreground">
                        {fmtMm(scrimMm)} mm
                      </span>
                      <span>{SCRIM_MAX_MM} mm</span>
                    </div>
                  </>
                )}
                <p className="text-xs text-muted-foreground">
                  {!isParedeCanto && (
                    <>
                      Sombra padrão de {SCRIM_DEFAULT_MM} mm; em 0 mm ela some. Sem título e ano, a
                      sombra não é aplicada — a arte aparece inteira, do jeito que o cliente mandou.
                      Se os textos ficarem difíceis de ler, ajuste a cor dos textos gerais na seção
                      Estilo.{" "}
                    </>
                  )}
                  {isA4
                    ? "Vale para frente e verso."
                    : isParedeCanto
                      ? "No layout de canto a arte aparece inteira — a sombra não é usada."
                      : isParedeLado
                        ? "Vale para a arte de lado."
                        : "Vale para a arte do topo."}
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Como imprimir</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              {isA4 ? (
                <>
                  <p>
                    1. Imprima <strong>frente e verso</strong> (virar pela borda LONGA), escala
                    100%, em papel de 250–300 g.
                  </p>
                  <p>
                    2. A metade de cima sai <strong>de cabeça para baixo</strong> — é a traseira
                    da tenda (Jul–Dez). É assim mesmo.
                  </p>
                  <p>
                    3. Dobre na cumeeira (a {fmtMm(faceMm)} mm da borda) e no pé (a{" "}
                    {fmtMm(faceMm * 2)} mm); a aba de {footMm} mm cola por dentro.
                  </p>
                  <p>
                    4. Dobre UMA folha de teste antes da tiragem. Na tenda montada: frente com
                    Jan–Jun, traseira com Jul–Dez, pé firme na mesa.
                  </p>
                </>
              ) : isParede ? (
                <>
                  <p>
                    1. Imprima em escala 100%, <strong>só a frente</strong>, em papel de 250–300 g
                    (ou mande plastificar para durar o ano na parede).
                  </p>
                  <p>
                    2. Sem dobra e sem corte: a folha inteira é o calendário — um furo no topo e
                    um cordão, ou fita dupla-face, e está na parede.
                  </p>
                  <p>3. Faça UMA folha de teste antes de rodar a tiragem.</p>
                </>
              ) : (
                <>
                  <p>1. Imprima em escala 100% (sem ajustar à página), só a frente do papel.</p>
                  <p>
                    2. A metade de cima do PDF sai <strong>de cabeça para baixo</strong> — é o verso
                    da tenda (mês seguinte). É assim mesmo.
                  </p>
                  <p>3. Dobre no meio (a 148,5 mm da borda) com vinco — em 250–300 g o vinco evita rachadura.</p>
                  <p>4. Dobre UMA folha de teste antes de rodar a tiragem.</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ---- Coluna direita: estilo, prévia e exportação ---- */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Estilo</CardTitle>
              <CardDescription>
                A grade de dias, feriados e a capa são geradas pelo app — você só manda a arte.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="cover-title">
                  {isA4 || isParede ? "Título (sobre a arte)" : "Título da capa"}
                </Label>
                <Input
                  id="cover-title"
                  value={style.coverTitle}
                  onChange={(e) => setStyle((s) => ({ ...s, coverTitle: e.target.value }))}
                  maxLength={40}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="cal-year">Ano do calendário</Label>
                <select
                  id="cal-year"
                  data-testid="year-select"
                  value={year}
                  onChange={(e) => changeYear(Number(e.target.value))}
                  className="h-9 rounded-md border bg-background px-3 text-sm shadow-sm"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  A grade e os feriados nacionais são recalculados para o ano escolhido.
                </p>
              </div>
              {format === "cartoes" && (
                <div className="grid gap-2">
                  <Label>Enquadramento da arte</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={style.fitMode === "cover" ? "default" : "outline"}
                      onClick={() => setFit("cover")}
                    >
                      Preencher
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={style.fitMode === "contain" ? "default" : "outline"}
                      onClick={() => setFit("contain")}
                    >
                      Conter
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    No formato A4 único, o ajuste fino da arte fica em
                    &quot;Ajuste da arte&quot; (arrastar e zoom por face).
                  </p>
                </div>
              )}
              <div className="grid gap-3 sm:col-span-2" data-testid="text-colors">
                <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                  {COLOR_FIELDS.map((f) => (
                    <div
                      key={f.key}
                      data-color-target={f.key}
                      className={`grid gap-1.5 rounded-lg p-2 -m-2 transition ${
                        colorTarget === f.key ? "bg-primary/5 ring-2 ring-primary/50" : ""
                      }`}
                    >
                      <Label htmlFor={f.id}>{f.label}</Label>
                      <input
                        id={f.id}
                        type="color"
                        value={style[f.styleKey]}
                        onFocus={() => setColorTarget(f.key)}
                        onChange={(e) => {
                          setColorTarget(f.key);
                          setTextColor(f.styleKey, e.target.value);
                        }}
                        className="h-9 w-14 cursor-pointer rounded-md border bg-background p-1"
                      />
                      <p className="max-w-44 text-xs text-muted-foreground">{f.hint}</p>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExtractColor}
                    className="self-center"
                  >
                    <Wand2 className="h-4 w-4" /> Extrair da arte
                  </Button>
                </div>
                {palette.length > 0 && (
                  <div className="grid gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5" data-testid="art-palette">
                      {palette.map((c) => (
                        <button
                          key={c}
                          type="button"
                          data-color={c}
                          aria-label={`Aplicar a cor ${c} a "${colorTargetLabel}"`}
                          onClick={() => setTextColor(colorStyleKey, c)}
                          className={`h-6 w-6 rounded-full border shadow-sm transition ${
                            style[colorStyleKey].toLowerCase() === c.toLowerCase()
                              ? "ring-2 ring-primary ring-offset-2"
                              : "hover:scale-110"
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Cores extraídas da arte principal (frente/capa) — aplicam ao campo em
                      destaque. Arte nova, cores novas.
                    </p>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  A paleta e o conta-gotas aplicam ao último campo de cor tocado (em destaque). A
                  faixa atrás da grade se adapta (clara ou escura) pela cor dos números para o
                  texto sempre ficar legível.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="accent-color">Cor de domingos e feriados</Label>
                <input
                  id="accent-color"
                  type="color"
                  value={style.accentColor}
                  onChange={(e) => setStyle((s) => ({ ...s, accentColor: e.target.value }))}
                  className="h-9 w-14 cursor-pointer rounded-md border bg-background p-1"
                />
                <div className="flex items-center gap-2 pt-1">
                  <Switch
                    id="holiday-names"
                    checked={style.showHolidayNames}
                    onCheckedChange={(v) => setStyle((s) => ({ ...s, showHolidayNames: v }))}
                  />
                  <Label htmlFor="holiday-names" className="text-sm font-normal">
                    Legenda com nomes dos feriados
                  </Label>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {isA4 || isParede ? "Prévia — folha completa" : `Prévia — ${panelLabel(selected)}`}
            </CardTitle>
            <CardDescription>
              {isA4
                ? "A folha sai com a metade de cima de cabeça para baixo (o verso da tenda) — é assim mesmo, é impressa frente-e-verso."
                : isParede
                  ? isParedeLado
                    ? "A arte de lado e os 12 meses na outra metade em grade 2 × 6 — a folha sai exatamente assim: sem dobra e sem corte."
                    : isParedeCanto
                      ? "A arte no canto, o bloco de ano e título no canto oposto e os 12 meses em grade 3 × 4 — a folha sai exatamente assim: sem dobra e sem corte."
                      : "A arte no topo e os 12 meses em grade — a folha sai exatamente assim: sem dobra e sem corte."
                  : selected === 0
                    ? `Capa com o título e o ano ${CALENDAR_YEAR}.`
                    : selected < PANEL_COUNT
                      ? `Verso deste cartão: ${panelLabel((selected + 1) % PANEL_COUNT)} (sai invertido no PDF).`
                      : ""}
            </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {previewError ? (
                <p className="text-sm text-destructive">{previewError}</p>
              ) : preview ? (
                <img
                  src={preview as string}
                  alt={`Prévia ${isA4 || isParede ? "da folha completa" : `do painel ${panelLabel(selected)}`}`}
                  className={
                    isA4 || isParede
                      ? "mx-auto w-full max-w-sm rounded-md border shadow-sm"
                      : "w-full rounded-md border shadow-sm"
                  }
                />
              ) : (
                <div
                  className={`${
                    isA4 || isParede ? "aspect-[210/297] max-w-sm mx-auto" : "aspect-[210/148.5]"
                  } flex w-full items-center justify-center rounded-md border bg-muted/50`}
                >
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}
              {note && (
                <p
                  className={`text-sm ${
                    note.level === "bad"
                      ? "text-destructive"
                      : note.level === "warn"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-muted-foreground"
                  }`}
                >
                  {note.text}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Gerar PDF</CardTitle>
              <CardDescription>
                {isA4
                  ? "1 página A4 (300 DPI): a folha completa — frente Jan–Jun, verso Jul–Dez de cabeça para baixo e aba do pé. Imprima frente-e-verso, virar pela borda longa."
                  : isParede
                    ? "1 página A4 (300 DPI): arte no topo ou de lado + os 12 meses em grade. Imprima só a frente — sem dobra e sem corte."
                    : "13 folhas A4 (300 DPI): capa + 12 meses, cada uma com o mês seguinte no verso."}
                {!canExport &&
                  (isA4
                    ? " Falta a arte da frente."
                    : isParede
                      ? ` Falta a ${paredeArtLabel(paredeLayout).toLowerCase()}.`
                      : ` Faltam ${slotCount - filled} artes.`)}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleExport} disabled={exporting || !canExport}>
                  {exporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  {exporting ? "Gerando…" : "Gerar PDF e baixar"}
                </Button>
                {pdfBlob && !exporting && (
                  <span className="flex items-center gap-1 text-sm text-green-700 dark:text-green-400">
                    <CheckCircle2 className="h-4 w-4" /> PDF pronto para envio
                  </span>
                )}
              </div>
              {(exporting || uploading) && (
                <Progress value={exporting ? exportProgress : uploadProgress} />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={handleNuvem} disabled={!pdfBlob || uploading}>
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CloudUpload className="h-4 w-4" />
                  )}
                  Enviar para a nuvem{code ? ` (${code})` : ""}
                </Button>
                <p className="text-xs text-muted-foreground">
                  No PC da gráfica, abra a Nuvem DMS e baixe — o celular não precisa de cabo.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
