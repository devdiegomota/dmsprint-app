# Worklog

---
Task ID: 1
Agent: main (Z.ai)
Task: Build "ImpressA4" — print-shop web app (React/Next.js 16 + Tailwind + Canvas + jsPDF) that enhances customer artwork and imposes A4 sheets at 300 DPI.

Work Log:
- Initialized fullstack environment via init script (Next.js 16, shadcn/ui, Tailwind 4).
- Installed jspdf and pdf-lib (required for high-res PDF export, user-specified libraries).
- Implemented modular client-side libs under src/lib/print:
  - constants.ts: product specs (card 90×54mm, flyer 100×144mm), A4 2480×3508px @300DPI, mm↔px math.
  - analysis.ts: effective DPI, Laplacian-variance sharpness score, thin-text heuristic (gradient attenuation after 1px blur), mean luminance; pure-JS separable box blur (no ctx.filter dependency).
  - enhance.ts: preparePrintCanvas (resample to exact cut size, white bg), unsharpMaskInPlace (amount/radius/threshold), reinforceThinTextInPlace (separable 3×3 min/max morphology + edge mask blend, dark-on-light vs light-on-dark), recommendSettings.
  - imposition.ts: integer-position grid (Bresenham-style gap distribution), cards 2×5 glued centered; flyer 2×2 with computed max white border (≈3.3mm lat × 3mm vert), renderImposedSheet, describeLayout.
  - pdf.ts: JPEG path via jsPDF (DCTDecode), PNG path via pdf-lib (FlateDecode, truly lossless — jsPDF v4 re-encodes PNG to JPEG), A4 exact 595.28×841.89pt, metadata, blob download.
- UI: 4-step flow (UploadPanel, EnhancePanel, PreviewPanel, ExportPanel) + StepNav + CanvasView (copies canvas to avoid prop mutation), page.tsx orchestrator with debounced re-enhancement, layout.tsx pt-BR metadata + next-themes dark mode. Amber accent, no blue/indigo, sticky footer, responsive.
- Fixed lint errors (react-hooks/set-state-in-effect, react-hooks/immutability) and a className={false} console warning.
- E2E verified with agent-browser + generated test art (blurry, low-res, thin text):
  - Analysis correctly reported 14/100 sharpness, 198 DPI effective, background light.
  - Card PDF: page 210.0×297.0mm, image 2480×3508 (exactly 300 DPI), 10 glued cards 2×5 centered (visual render check).
  - Flyer PDF: gutters measured pixel-exact: 3.39mm lateral / 3.05mm vertical white borders, cut size 100.0×143.9mm per piece.
  - PNG export verified as FlateDecode (lossless).
  - Mobile 390px + dark mode + sticky footer verified; console clean after fixes.

Stage Summary:
- App fully functional and verified end-to-end. Deliverable: Next.js app in /home/z/my-project (src/lib/print + src/components/print + src/app/page.tsx). All processing client-side; no database needed.

---
Task ID: 2
Agent: main (Z.ai)
Task: Alterar a dimensão do Cartão de Visita de 90×54 mm para 95×56 mm, a pedido do usuário.

Work Log:
- Editado src/lib/print/constants.ts: cartao-visita widthMm 90→95, heightMm 54→56 (fonte única da matemática do app).
- Editado src/components/print/export-panel.tsx: instrução de guilhotina agora dinâmica via fmtMm(spec.heightMm) em vez de "54 mm" fixo.
- Novo layout derivado automaticamente: célula 1122×661 px @300DPI, grade 2×5 colada centralizada, margem externa 118px (10,0 mm lat.) × 102px (8,6 mm vert.).
- E2E verificado com agent-browser + arte de teste 1122×661 px (scripts/make_test_card.py): UI exibe 95×56 mm, diagnóstico "300 DPI efetivos", preview 10 unidades com margens corretas, checklist "corte cada tira a cada 56 mm".
- PDF exportado e validado (scripts/verify_pdf.py): página 210,00×297,00 mm exata, imagem 2480×3508 px = 300,0×300,0 DPI, DCTDecode (JPEG q95), 924 KB. Lint limpo, console sem erros.

Stage Summary:
- Cartão de Visita agora 9,5 × 5,6 cm, 10 por folha A4 (2×5, coladas). Panfleto inalterado (100×144 mm). Nenhuma outra parte do pipeline exigiu ajuste — arquitetura centralizada em constants.ts funcionou como projetado.

---
Task ID: 3
Agent: main (Z.ai)
Task: Responder dúvida do usuário sobre distorção ao dimensionar para cartão/panfleto e corrigir o comportamento.

Work Log:
- Diagnóstico: preparePrintCanvas usava drawImage(source, 0, 0, w, h) — esticava artes com proporção diferente do produto.
- enhance.ts: adicionado FitMode (cover/contain/stretch), framingInfo() comparando proporção da arte vs produto, preparePrintCanvas com recorte central (cover) ou margens brancas (contain) — ambos sem distorção; stretch mantido como legado explícito.
- page.tsx: sourceRef com canvas-fonte, estado fitMode (default cover), handleFitModeChange re-prepara geometria (efeito com debounce re-trata pixels e remonta a folha).
- enhance-panel.tsx: métrica "Proporção da arte" (1.00:1 vs 1.70:1, nível Crítico/Atenção/OK), RadioGroup de enquadramento com 3 opções e aviso contextual dinâmico (recorte ≈X% da altura/largura; bordas brancas; vermelho + role=alert no stretch).
- Bug interno corrigido durante E2E: eixos do cover em framingInfo estavam invertidos (arte quadrada no cartão recorta altura, não largura) — validado contra a matemática real do drawImage e contra o preview.
- E2E com arte quadrada 800×800 (scripts/make_test_square.py): diagnóstico correto, avisos por modo corretos (cover 41% altura, contain barras laterais, stretch ≈70% com alerta vermelho), círculos perfeitamente redondos no preview (prova anti-distorção), PDF exportado e validado (A4 exato, 2480×3508 px, 300.0 DPI). Lint limpo, console sem erros.

Stage Summary:
- Resposta à dúvida: arte na proporção correta nunca distorceu; proporção diferente distorcia (stretch legado) — agora o padrão é cover (recorte central sem distorção), com contain e stretch opcionais e avisos quantificados na UI.

---
Task ID: 4
Agent: main (Z.ai)
Task: Layout do panfleto exato para 2 cortes de guilhotina (1 vertical + 1 horizontal no centro do A4), mantendo 3,5 mm de borda branca por peça na linha de corte.

Work Log:
- Geometria: 3,5 mm em TODOS os lados das 4 peças exigiria 214×302 mm (não cabe no A4). Solução: folga crítica garantida nas linhas de corte (centro da folha: 105 × 148,5 mm); folga restante nas bordas externas (sem lâmina): 1,5 mm lat / 1,0 mm vert.
- constants.ts: gapMode ganhou "two-cut"; panfleto atualizado com spacingNote explicando o fluxo de 2 cortes.
- imposition.ts: CUT_CLEARANCE_PX = mmToPx(3.5); twoCutPositions() posiciona cada peça a 3,5 mm do centro do eixo; computeLayout com branch two-cut (glued e auto-border mantidos); gapX/gapY agora = vão total entre peças; describeLayout com texto de 2 cortes.
- preview-panel.tsx: texto de espaçamento do two-cut (corte no centro + branco por peça); export-panel.tsx: instrução de corte "apenas 2 cortes... 105 mm e 148,5 mm das bordas".
- E2E: panfleto com arte de teste — UI correta; medição pixel-exata via eval no canvas 2480×3508: vão lateral [101.44→108.47 mm] centrado em 104.96 (≈3.5 mm/lado), vão vertical centrado em 148.5 mm exato (3.47 mm/lado), margens externas 1.0–1.6 mm. PDF do panfleto validado (A4 exato, 2480×3508 px, 300.0 DPI, 405 KB). Lint limpo, console sem erros.

Stage Summary:
- Panfleto agora sai pronto para o fluxo de 2 cortes na guilhotina com 3,5 mm de borda por peça na linha de corte. Cartão (colado 2×5) inalterado.

---
Task ID: 5
Agent: main (Z.ai)
Task: Explicar por que a impressão caseira corta o rodapé da arte (observação do usuário sobre 214×302 mm) e avisar isso na UI.

Work Log:
- Diagnóstico confirmado com os números: quem apara o rodapé não é o app/guilhotina — é a margem não imprimível da impressora. PDF íntegro (arte completa 1:1 no arquivo). Layout antigo (auto-border) tinha ~3,0–3,4 mm de branco externo: absorvia margens laterais/superiores (3–5 mm) mas a base da impressora tem margem maior (5 mm+) e invadia a arte. Layout novo (two-cut): folga vertical total de 9 mm → 7 mm vão para a faixa central do corte (3,5+3,5 mm), sobrando só 1,0 mm externo topo/base (e 1,5 mm lateral) — sem "sem margens" na impressora, as bordas externas da arte podem ser aparadas.
- export-panel.tsx: novo item condicional (gapMode === "two-cut") no checklist: ativar "Sem margens" (borda a borda); sem ela a margem não imprimível (maior na base) apara as bordas externas — rodapé dos panfletos de baixo é o mais afetado; cortes centrais seguros com 3,5 mm garantidos.
- E2E agent-browser: fluxo completo panfleto (upload test-flyer.png → análise → folha → exportação); novo aviso visível no checklist; PDF exportado e validado (210,00×297,00 mm, 2480×3508 px = 300,0 DPI, DCTDecode, 496 KB); console sem erros. Lint limpo. Screenshot scripts/shot-12-printer-tip.png.

Stage Summary:
- Observação do usuário explicada e materializada na UI: o app não corta a arte; a margem não imprimível da impressora apara as bordas externas (base pior), e o checklist agora orienta ativar "Sem margens" + manter escala 100%.

---
Task ID: 6
Agent: main (Z.ai)
Task: Usuário imprimiu com escala 100% + borderless e ainda perdeu ~2 mm na base da folha; sugeriu reduzir a borda de corte de 3,5 para 3,4 mm. Responder com a matemática e corrigir de verdade.

Work Log:
- Matemática da proposta do usuário: reduzir a folga de corte de 3,5 para 3,4 mm libera só (9−6,8)/2 = 1,1 mm externo vertical (+0,1 mm) — não cobre a mordida de ~2 mm. A alavanca real é a DISTRIBUIÇÃO: a mordida é só na base, então a folga vertical deve se concentrar lá.
- imposition.ts: CUT_CLEARANCE_Y_PX = mmToPx(3) (35 px ≈ 3,0 mm, eixo Y) e PRINTER_BOTTOM_GUARD_PX = mmToPx(2) (24 px ≈ 2,0 mm de branco extra na base); nova twoCutRows() posiciona topo com folga normal e base com a guarda (fallback simétrico se não couber); CUT_CLEARANCE_PX (3,5 mm) mantido no eixo X; ImpositionLayout ganhou outerBottomPx; describeLayout atualizado (linhas de corte = meio da faixa branca).
- Layout resultante (px @300 DPI): x1=18, faixa X=82, x2=1281 | y1=12, faixa Y=70, y2=1783, base=24. Corte vertical a ~105 mm da lateral; horizontal a ~148 mm do topo (0,5 mm acima do centro; cortando no 148,5 ainda sobram 2,5 mm de branco). Eixo X inalterado (3,5 mm/peça) pois laterais comprovadamente ok.
- preview-panel.tsx: cortes exibidos a partir do layout (105 mm / 148 mm, meio da faixa); margem externa agora mostra topo E base com explicação da guarda. export-panel.tsx: instrução de 2 cortes derivada de computeLayout (fonte única) e aviso de impressora atualizado ("mesmo com Sem margens, a base tem ~2 mm não imprimíveis — o layout já reserva esse branco"). constants.ts: spacingNote atualizado.
- Novo script scripts/measure_two_cut.py: extrai as 4 artes do PDF renderizado a 300 DPI (cabeçalho laranja + faixa escura) e imprime todas as margens em mm.
- E2E agent-browser: fluxo completo panfleto; medição pixel-exata no canvas 2480×3508: esq/dir 1,52 · topo 1,02 · base 2,03 · faixaX 6,94 (3,47/peça) · faixaY 5,93 (2,96/peça) · peça 99,99×144,02 · cortes em 104,94/147,95 mm. PDF validado (A4 exato, 300,0 DPI, DCTDecode, 490 KB) e remedido do PDF renderizado: mesmos valores (±0,1 mm de arredondamento do rasterizador). Lint limpo, console sem erros. Screenshot scripts/shot-13-bottom-guard.png.

Stage Summary:
- Em vez de 3,4 mm (que daria só +0,1 mm), o layout agora concentra a folga vertical na base: 2,0 mm de branco absorvem a mordida da impressora mesmo em borderless, rodapé dos panfletos de baixo protegido; tolerância de corte vertical caiu de 3,5 para ~3,0 mm por peça (ainda ±3 mm para a lâmina). Knob ajustável: PRINTER_BOTTOM_GUARD_PX.

---
Task ID: 7
Agent: main (Z.ai)
Task: Usuário testou a guarda de 2,0 mm e ainda perdeu ~1 mm de arte na base ("mordeu só um pouquinho"); pediu continuar no caminho do ajuste. Tornar a compensação definitiva (ajustável na UI) em vez de iterative hardcode.

Work Log:
- Diagnóstico: com guarda de 2,0 mm a arte ainda foi mordida ~1 mm → zona não imprimível real da impressora do usuário na base ≈ 3 mm. Novo round de hardcode ia exigir outro ciclo de teste; cada impressora tem uma margem diferente — a solução certa é EXPOVER o ajuste.
- imposition.ts: duasCutRows agora é ADAPTATIVA (prioridades: 1. guarda escolhida, clampada à folga; 2. topo mínimo de 0,5 mm — mmToPx(0.5)=6 px; 3. resto vira folga de corte, máx. 3,5 mm/peça igual ao eixo X). Removidas CUT_CLEARANCE_Y_PX e PRINTER_BOTTOM_GUARD_PX; novas exportações DEFAULT_BOTTOM_GUARD_MM = 3 e MAX_BOTTOM_GUARD_MM = 5 (limite do slider). Nova interface ImpositionOptions { bottomGuardMm?: number }; computeLayout/renderImposedSheet/describeLayout recebem options. Cabeçalho do arquivo reescrito.
- page.tsx: estado bottomGuardMm (default 3) — persiste entre resets de arte (é propriedade da impressora); renderImposedSheet e computeLayout recebem { bottomGuardMm } (deps do efeito/memo atualizadas); ExportPanel recebe valor + setter.
- export-panel.tsx: props bottomGuardMm/onBottomGuardChange; computeLayout com a opção; NOVO bloco "Ajuste para a sua impressora" (só two-cut): slider 0–5 mm passo 0,25 com valor exibido ("3,00 mm de branco na base") e explicação (subir em passos de 0,5 mm se a arte ainda for mordida; topo mantém ≥0,5 mm; linhas de corte acompanham sozinhas); aviso borderless reescrito (base tem de 1 a 3 mm não imprimíveis, varia por modelo). constants.ts: spacingNote genérico (reserva ajustável).
- Distribuição resultante com default 3,0 mm (px @300 DPI): topo 7 (0,6 mm) · folga de corte Y 2×32 (2,7 mm/peça) · base 35 (3,0 mm). Eixo X inalterado (1,5/3,5/1,5). Corte horizontal fica a 147,3 mm do topo.
- E2E agent-browser: fluxo completo panfleto; slider testado via teclado (3,00→3,75→3,00), rótulo e checklist reagem em tempo real (com 3,75: corte a 146,9 mm, folga vert. 2,4 mm/peça); PDF re-exportado e validado (1 página — contagem "2" do verify_pdf.py é artefato do regex que casa /Pages também; A4 exato, 300,0 DPI, DCTDecode, 490 KB); console sem erros; lint limpo. Screenshots scripts/shot-13-guard-default.png, shot-14-guard-slider-375.png, shot-15-guard-final.png.

Stage Summary:
- Fim do ciclo teste-e-erro: o usuário agora ajusta a reserva da base (0–5 mm) na própria tela de exportação, com feedback instantâneo nas instruções de corte; default 3,0 mm já cobre a mordida de ~3 mm medida na impressora dele. Qualquer impressora futura é caso de slider, não de código.

---
Task ID: 8
Agent: main (Z.ai)
Task: Linha de corte fina (fio cinza-claro quase invisível) na borda de cada peça, para artes com fundo branco/claro em que o operador não enxerga onde cortar na guilhotina (cartões saíam com tamanhos aleatórios).

Work Log:
- imposition.ts: novas constantes exportadas CUT_LINE_WIDTH_PX = 2 (≈0,17 mm @ 300 DPI) e CUT_LINE_COLOR = "#c8c8c8"; ImpositionOptions ganhou cutLine?: boolean; renderImposedSheet desenha strokeRect alinhado a pixels inteiros 100% DENTRO de cada peça (tamanho de corte continua exato) — em peças coladas os traços vizinhos formam fio duplo de 4 px sobre a linha de vinco; describeLayout menciona a linha quando ativa.
- page.tsx: estado cutLine (default false, persiste entre artes como bottomGuardMm/fitMode); renderImposedSheet recebe { bottomGuardMm, cutLine } (dep adicionada); props cortadas para PreviewPanel e ExportPanel.
- preview-panel.tsx: novo bloco "Linha de corte fina" com Switch abaixo da folha + NOVA AMPLIAÇÃO 1:1 (canvas 400×250 do canto da primeira peça via useEffect/drawImage) porque o fio de 0,17 mm é invisível na folha reduzida — visível só quando o switch está ON.
- export-panel.tsx: bloco "Linha de corte para fundos claros" (Switch, todos os produtos) + item dinâmico no checklist: variante glued ("corte exatamente sobre a linha — cartão sai com 95 × 56 mm; linhas também marcam o limite do bloco para aparar bordas externas") e variante two-cut ("siga no meio da faixa branca — linhas marcam a borda exata da arte").
- E2E agent-browser com nova arte branca upload/test-card-branco.png (scripts/make_test_card_white.py, conteúdo no miolo, cantos brancos):
  - Switch OFF: 0 px cinza nas janelas sondadas (baseline limpa).
  - Switch ON (cartão): fio #c8c8c8 pixel-exato em x{118,119}, x{1238..1241} (fio duplo), y{102,103}, y{761..764}, base y{3405,3406}; interior da arte e margens externas 255 branco; ampliação 1:1 mostra o fio (px 30-31 = 200,200,200).
  - Sincronia: switch ON/OFF no export reflete no preview (estado único no page.tsx); OFF volta a 0 px cinza.
  - Panfleto two-cut: fio presente na borda direita da peça 1 (x 1197-1198) e topo (y 7-8) — layout não colado também suportado; checklist com texto da variante two-cut correto.
  - PDF exportado validado (scripts/verify_cutline_pdf.py): página 210,00 × 297,00 mm; render 300 DPI; fio presente nas 4 bordas das 10 peças (janela ±3 px, ≥2 px cinza cada), interiores/margens brancos, amostra (202,202,202) ≈ alvo.
  - Console sem erros; lint limpo. Screenshots scripts/shot-16-cutline-preview.png, shot-17-cutline-export.png.

Stage Summary:
- Novo recurso "Linha de corte fina": fio cinza-claro de ≈0,17 mm na borda de cada peça, ativável no preview e na exportação (estado compartilhado), com ampliação 1:1 para conferência. Resolve o corte aleatório de cartões de fundo branco na guilhotina; o tamanho de corte permanece exato (o fio é impresso dentro da medida) e some quase totalmente no produto final.

---
Task ID: 9
Agent: main (Z.ai)
Task: Usuário reportou que a função de recorte ("Recortar a arte") sumiu após a atualização da linha de corte. Investigação: o código do recorte + rotação NÃO existia mais no repositório nem no histórico do git (só sobrou o ícone Crop no enhance-panel) — as mudanças da sessão anterior se perderam. Reconstrução completa da feature com todas as melhorias pedidas.

Work Log:
- Diagnóstico: grep por recortar/crop/girar/rotate em src/ só encontrou ícones lucide; git log (9 commits) não contém nenhuma alteração de recorte — a feature foi perdida entre sessões (nunca commitada). Reportado ao usuário como "ficou para trás" e reconstruída.
- NOVO src/lib/print/crop.ts: funções puras rotateCanvas90 (cw/ccw, sem interpolação), rotateRect (remapeia o quadro junto com a rotação), cropCanvas (cópia 1:1), isFullRect, sessionHasCrop, sessionsEqual, effectiveDpi; tipos CropRect/CropSession.
- NOVO src/components/print/crop-panel.tsx (Etapa 2 — "Recortar a arte"): visualização fit-to-view (max-w/max-h, a arte INTEIRA sempre visível — corrige o feedback antigo do quadro pequeno); quadro arrastável (mover) com 8 alças (cantos+bordas) posicionadas em % (acompanham o CSS); drag por listeners na window (mouse/toque/eventos sintéticos); botões 90° à esquerda/direita (a rotação remapeia o quadro para o mesmo conteúdo); Resetar; feedback ao vivo (área px, DPI efetivos min-axe com badge OK/Atenção/Crítico, aviso de proporção ≠ produto); botão contextual "Aplicar recorte e continuar" / "Continuar sem recortar".
- page.tsx: fluxo agora tem 5 ETAPAS (Upload → Recorte & Rotação → Tratamento → Pré-visualização → Exportar); rawSourceRef (arquivo original, imutável) separado de sourceRef (fonte do pipeline); cropSession (rascunho, persiste ao navegar) + cropAppliedRef (sessão já consumida); handleCropApply aplica/reverte/reusa o recorte com comparação exata (evita re-análise redundante); recorte reaplica analyzeArtwork+recommendSettings+preparePrintCanvas sobre a arte recortada.
- step-nav.tsx: 5 etapas (ícone Crop em "Recorte & Rotação"), grid lg:grid-cols-5.
- enhance-panel.tsx: coluna Antes × Depois restaurada como sticky (self-start lg:sticky lg:top-20) — acompanha a rolagem durante os ajustes (segundo feedback antigo que também havia se perdido).
- BUG REAL encontrado no E2E: pointerdown na alça borbulhava para o quadro, registrando um segundo drag "move" que sobrescrevia o redimensionamento (o quadro não mudava). Corrigido com stopPropagation no onPointerDown das alças.
- E2E agent-browser com upload/test-card-ambiente-pe.png (cartão em pé dentro de ambiente teal, scripts/make_test_ambiente.py): giro cw → 1400×1200 "Paisagem · Girada 90°"; drags sintéticos SE+NW posicionaram o quadro em (139, 270, 1122×661) — box em % pixel-exato (9,93/22,5/80,14/55,08) e área "1122 × 661 px"; aplicar → tratamento com 0 pixels teal e laranja #b45309 exatamente no lado previsto pela rotação; Voltar 2× → sessão de recorte persistida (mesmo quadro); concluir fluxo → PDF validado (scripts/verify_crop_pdf.py): A4 exato, 10 peças = cartão girado+recortado (laranja à direita + banda escura), 0 pixels de ambiente; regressão "Continuar sem recortar" OK (arte normal segue 1:1); sticky presente; console sem erros; lint limpo.

Stage Summary:
- A tela "Recortar a arte" foi reconstruída de zero como Etapa 2 do fluxo (agora 5 etapas): recorte manual com quadro/alças, rotação 90° (cartão em pé → deitado, panfleto deitado → em pé), preview fit-to-view da arte inteira, diagnóstico de DPI do recorte e persistência ao navegar. O tratamento/preview/exportação continuam idênticos e agora consomem a arte recortada/girada. Melhoria do Antes × Depois sticky também restaurada.

---
Task ID: 10
Agent: main (Z.ai)
Task: Vistoria completa do projeto a pedido do usuário (medo de novas perdas de função) + investigação específica da memória do usuário sobre "panfleto caber certinho na A4 mesmo que precisasse diminuir o panfleto". SEM mudanças de comportamento.

Work Log:
- Git: árvore limpa, tudo commitado (10 commits, sem stash, só main). Nenhuma função em risco imediato de perda não-versionada.
- Auditoria completa dos fontes: page.tsx (5 etapas, estados fitMode/bottomGuardMm/cutLine/cropSession), constants.ts (cartão 95×56 colado; panfleto 100×144 two-cut), imposition.ts (two-cut com guarda adaptativa, CUT_LINE 2px #c8c8c8), crop.ts, enhance.ts, analysis.ts, pdf.ts, todos os painéis, step-nav, canvas-view — TODOS íntegros e alinhados ao worklog das Tasks 1–9.
- Lint limpo (eslint .); dev server saudável (HTTP 200); E2E smoke test com agent-browser no fluxo do PANFLETO: upload → recorte (botões 90° presentes) → tratamento → folha 4 peças → exportação (checklist "2 cortes: vertical a 105 mm, horizontal a 147,3 mm; ≈3,5 mm lat × 2,7 mm vert"; slider da guarda; switch linha de corte). Console sem erros.
- ACHADO 1 (fóssil): src/components/print/crop-dialog.tsx (704 linhas) é código ÓRFÃO do recorte ANTIGO — ninguém importa; referencia 9 funções que não existem mais em crop.ts (cropPresets, detectArtworkBounds, fitRectWithRatio, moveRect, resizeRect, clampRect, rotateCanvas, cropEffectiveDpi, CropHandle) → 27 erros de tsc. NÃO quebra o app nem o build (next.config tem typescript.ignoreBuildErrors: true) — só polui o type-check. Documenta recursos do recorte antigo que se perderam: trava de proporção/presets, detecção automática de bordas da arte, zoom 6× com pan e roda do mouse.
- ACHADO 2 (IA pela metade): src/lib/print/ai-restore.ts + src/app/api/enhance-ai/route.ts + scripts/test_ai_restore.ts existem e estão completos (7 tamanhos fixos, letterbox, prompt anti-alucinação), mas NENHUM componente chama restoreWithAI — não há botão "Restaurar com IA" na UI. Backend pronto, integração ausente.
- INVESTIGAÇÃO PANFLETO×A4: varrido o histórico git completo de constants.ts e imposition.ts (rg em git log -p por reduzir/diminuir/escala/shrink/scale/caber) — NUNCA existiu lógica commitada de reduzir o panfleto para caber. O panfleto sempre foi 100×144 mm; começou com gapMode "auto-border" (bordas brancas ≈3,3 mm lat × 3,0 mm vert em volta de cada peça — Task 1, "cabia certinho") e mudou para "two-cut" na Task 4 (a pedido do próprio usuário, p/ 2 cortes). Números atuais (guarda 3,0 mm): margens externas 1,5 mm lat × 0,6 mm topo / 3,0 mm base; folga de corte 3,5 mm lat × 2,7 mm vert. Interpretação mais provável da memória do usuário: (a) as bordas confortáveis da era auto-border sumiram quando o two-cut apertou as bordas externas, e/ou (b) a escolha de 100×144 (vs. ¼ A4 = 105×148,5) já ERA o "diminuir o panfleto para caber". Matemática de referência para o retorno do "encaixe certinho": com 3 mm de margem externa em todos os lados + guarda 3 mm, a peça precisa cair para ≈98×141 mm (−2%), sobrando ≈4 mm de folga de corte por peça.
- Nenhuma alteração de código nesta task (vistoria read-only). Únicos arquivos novos: tool-results/* (artefatos de leitura).

Stage Summary:
- Projeto saudável: todas as funções das Tasks 1–9 confirmadas no código e em execução E2E; git 100% commitado. Pendências identificadas para os próximos passos: (1) reimplementar o "encaixe do panfleto na A4" (redução automática da peça p/ margens externas confortáveis, integrada ao two-cut sem tocar no resto do pipeline); (2) remover o fóssil crop-dialog.tsx; (3) ligar a restauração por IA à UI (botão no tratamento) — backend já pronto.

---
Task ID: 10
Agent: main (Z.ai)
Task: Teste de redução do panfleto para impressora que morde em TODOS os lados — gerar material de teste (calibração + tamanhos decrescentes) sem afetar o resto do app.

Work Log:
- Diagnóstico no imposition.ts: panfleto 100×144 mm em 2×2 (two-cut) deixa margens externas de 1,5 mm laterais / 0,6 mm topo / 3,0 mm base — qualquer impressora com zona não imprimível de 3–6 mm morde a arte (relato do usuário confirma).
- Decisão de método: em vez de vários ciclos de impressão, UM único PDF de 12 páginas: pág. 1 = régua de calibração (1–20 mm nas 4 bordas, fortes a cada 5 mm com etiqueta) que mede a mordida exata por lado; págs. 2–12 = testes A..K com 4 panfletos cada, 10,0×14,4 → 9,0×13,4 cm (passo 1 mm), layout simétrico (folga branca da folha cresce 1 mm/lado por página, de 1,5/1,0 mm até 11,5/11,0 mm), faixa de corte 3,5 mm/peça igual ao app, réguas internas de 10 mm nas peças.
- scripts/gen_printer_margin_test.py (ReportLab vetorial) → download/teste-margem-impressora-panfleto.pdf (12 págs A4 exato, metadados ImpressA4).
- scripts/verify_margin_test_pdf.py (pypdfium2 @300 DPI): 35 verificações OK — réguas a 1/20 mm nas 4 bordas, molduras nas posições exatas (A: 1,5/1,0 · C: 3,5/3,0 · K: 11,5/11,0 mm), margem branca externa, faixa central branca, preenchimento da arte, etiquetas. Bugs corrigidos no script: acesso px do PIL e conversão dupla mm→px; renderização pypdfium2 usa origem y=TOPO.
- Zero mudanças em src/ — nenhuma regressão possível no app nesta etapa.

Stage Summary:
- Entregue: download/teste-margem-impressora-panfleto.pdf. Instrução: imprimir tudo em escala 100% (sem "ajustar à página"); pág. 1 dá a mordida exata por lado; o MAIOR teste A..K com as 4 molduras inteiras é o tamanho-alvo.
- Tabela: A 10,0×14,4 (folga 1,5/1,0) · B 9,9×14,3 (2,5/2,0) · C 9,8×14,2 (3,5/3,0) · D 9,7×14,1 (4,5/4,0) · E 9,6×14,0 (5,5/5,0) · F 9,5×13,9 (6,5/6,0) · G 9,4×13,8 (7,5/7,0) · H 9,3×13,7 (8,5/8,0) · I 9,2×13,6 (9,5/9,0) · J 9,1×13,5 (10,5/10,0) · K 9,0×13,4 (11,5/11,0) — folga em mm (laterais / topo-base).
- Próximo passo (após resultado do usuário): implementar no app a redução do panfleto no modo two-cut com distribuição simétrica (margem da impressora nos 4 lados), travando o tamanho confirmado pelo teste; manter guarda de base e linha de corte intactas.

---
Task ID: 11
Agent: main (Z.ai)
Task: Travar o tamanho do panfleto no app com o resultado do teste de impressão (usuário validou o teste C = 9,8 × 14,2 cm "certinho") — sem afetar o resto do app.

Work Log:
- constants.ts: panfleto widthMm 100→98, heightMm 144→142 + comentário do motivo (teste C validado em impressora real: mordida ≤3,5 mm lat / ≤3,0 mm topo-base) + spacingNote atualizada.
- Matemática intacta: imposition.ts deriva tudo da spec; com 98×142 + guarda 3,0 mm, a distribuição existente reproduz o teste C: margens 3,55 lat / 3,13 topo / 2,96 base; folga de corte volta a 3,5 mm completos por peça nos dois eixos (antes 3,5 lat × 2,7 vert).
- Textos de UI: export-panel (dica agora diz para imprimir no modo NORMAL, sem precisar de "Sem margens"; nota da guarda explica que o branco extra sai do topo), preview-panel (nota de margem externa genérica validada), imposition.ts (header + comentário do MAX_BOTTOM_GUARD).
- Lint OK, build OK.
- E2E agent-browser (upload injetado via fetch+DataTransfer porque o upload nativo do daemon travava 3×; botões clicados via eval por texto): fluxo completo de 5 etapas; UI mostra "Panfleto / Encarte 98 × 142 mm · 4 por folha · 2×2"; recorte/rotação 90° presentes na etapa 2; canvas da folha medido por pixel: margens 3,56/3,56/3,13/2,96 mm, grade 202,86×290,91 mm.
- PDF exportado capturado no browser (monkey-patch URL.createObjectURL → blob → base64 em 4 blocos → scripts/exported.pdf, 294.746 bytes) e validado com pypdfium2 (scripts/verify_pdf_98x142.py, 14 checks OK): 1 página A4 exata, margens 3,56/3,56/3,05/2,96 mm, peças 97,93×141,96 mm (= 98×142 nominal), faixas brancas centrais em x=105/y=148,5 mm, 4 peças com arte.
- Nota técnica: raster do PDF usa JPEG (DCTDecode) — verificação pixel precisa threshold imune a ruído (conteúdo < 240; branco ≥ 246); com threshold estrito (>250) artefatos de ±6 níveis falsam o bounding box (causa dos primeiros 7 FAILs, todos falsos positivos).
- Limpeza: arte de teste removida de public/, daemon do browser fechado.

Stage Summary:
- Panfleto agora sai 98×142 mm com 3,5 mm (lat.) e ≈3,0 mm (topo/base) de branco nas bordas da folha — exatamente a geometria que o usuário imprimiu e aprovou. Impressão no modo normal (sem borderless) é segura; guarda de base padrão 3,0 mm mantida (slider continua para impressoras diferentes); recorte, rotação, tratamento, linha de corte e exportação intactos.
- Pendências herdadas da vistoria (Task 10): remover fóssil crop-dialog.tsx; ligar a restauração por IA à UI (backend pronto).

---
Task ID: 12
Agent: main (Z.ai)
Task: Auditoria geral do código (pós-validação do usuário: "deu certinho, saiu perfeito panfleto na A4 sem morder nada") — verificar estado atual do app.

Work Log:
- Validação de campo registrada: o usuário imprimiu o panfleto do app (geometria Task 11) e saiu perfeito na A4, sem mordida em nenhum lado — a geometria 98×142 mm com margens ≈3,5 lat / ≈3,0 topo-base está HOMOLOGADA na impressora real.
- Revisão de todos os módulos src/ (leitura completa): constants.ts (panfleto 98×142 + comentários), imposition.ts (two-cut/glued/guarda/cutLine íntegros), crop.ts (puro, rotação 90° + remapeamento de retângulo), pdf.ts (jsPDF DCTDecode + pdf-lib FlateDecode), ai-restore.ts (plan→letterbox→restore→recrop), page.tsx (orquestração, debounce 140 ms, sessão de recorte persistente), export-panel.tsx (slider guarda 0–5 mm passo 0,25, checklist "modo normal validado"), preview-panel.tsx (zoom 1:1 do fio de corte).
- Saúde: build Next.js 16.1.3 OK (13,1 s, rotas /, /api, /api/enhance-ai); ESLint 0 erros 0 warnings; zero TODO/FIXME; git limpo (apenas tool-results/ não trackeado).
- Grafo de dependências: nenhum arquivo importa crop-dialog.tsx (704 linhas — fóssil substituído pelo CropPanel); nenhum arquivo importa ai-restore.ts (backend completo + API /api/enhance-ai pronta, falta UI); db.ts (Prisma) e api/route.ts ("Hello world") são scaffolding do template, sem uso no fluxo.
- API /api/enhance-ai revisada: prompt anti-alucinação de texto, whitelist de 7 tamanhos, erros 400/502/500 tratados — pronta para produção.

Stage Summary:
- App 100% funcional e homologado em impressora real; Tasks 1–11 confirmadas no código. Dívida técnica mapeada: (1) remover crop-dialog.tsx (−704 linhas mortas); (2) ligar "Restaurar com IA" à UI da etapa 3 (backend 100% pronto, ~40 linhas de integração); (3) opcional: limpar scaffolding Prisma/api raiz. Nenhuma mudança de código nesta task (auditoria read-only).

---
Task ID: 13
Agent: main (Z.ai)
Task: Transplante das melhores ideias do fossil crop-dialog.tsx para o CropPanel atual (tela mantida) — zoom 6×, mãozinha, Ctrl+roda, "Detectar bordas" e setas do teclado; deletar o fossil; auditar e commitar.

Work Log:
- crop.ts: novo núcleo puro detectBoundsFromPixels (fundão estimado por MAIORIA de cantos ≥3 mutuamente próximos — tolera a peça ocupar um canto; máscara de conteúdo vs. cor de fundo com tolerância 30; supressão de ruído por contagem mínima por linha/coluna; salvaguardas: razão de conteúdo 0,4–97%, caixa ≥5% por eixo, caixa ≈folha → null) + detectArtworkBounds (wrapper com downsample ≤1000 px, folga de 1 px, coords no espaço do canvas de entrada — funciona sobre a arte girada).
- crop-panel.tsx (tela visual intacta): stage medido por ResizeObserver (h-62vh), wrapper com width/height = fit×zoom e translate(pan); zoom 1–6× (botões flutuantes +/−, %, Ctrl+roda centrado no cursor, "Ajustar", modo mãozinha com pan clampado); dica "arraste fora do quadro para navegar" quando zoom>1; botão "Detectar bordas" (spinner + aviso âmbar quando sem confiança); setas do teclado movem o quadro 1 px (Shift=10 px) ignorando inputs; frame stopPropagation para conviver com o pan do stage; zoom/pan resetados em girar/resetar.
- Fossil crop-dialog.tsx deletado (−704 linhas; importava funções que não existem mais no crop.ts — código morto e obsoleto).
- Auditoria: tsc --noEmit = 0 erros em src/ (erros restantes são pré-existentes em examples/, skills/ e enhance-ai/route.ts, fora do escopo); eslint 0/0; build OK; teste unitário do detector scripts/test_detect_bounds.ts = 9/9 (peça central, fundo vazio, 100% conteúdo, poeira isolada, poeira+peça, fundo cinza, fundo não uniforme, peça sem folga, peça em canto — este último motivou o fix da maioria de cantos).
- E2E Playwright (scripts/e2e_crop_zoom.py, produção :3001): 12/12 — etapa 2 monta, zoom 100→225% em 2 cliques, dica visível, "Ajustar" reseta, DETECÇÃO encolheu o quadro 400×300 → 294×214 px (peça real 290×210 + folga de 1 px×2 + ruído da foto), setas movem left 13,5%→12,25% (5 px exatos), mãozinha liga/desliga, "Aplicar recorte e continuar" segue ao tratamento com pipeline intacto. Screenshots pw-1..pw-5 em scripts/.
- Falso positivo de depuração: page.evaluate("1+1", timeout=...) NÃO existe em Playwright Python (2º posicional é arg) — o "travamento" era bug do probe; o app nunca travou (comprovado por screenshot e content()). Daemon agent-browser também oscilou (page_wedged espúrio); Playwright direto é o caminho estável para E2E neste ambiente.

Stage Summary:
- Recorte agora tem zoom 6× + detecção automática de bordas + navegação por teclado, mantendo exatamente a tela aprovada; fossil removido; pipeline (tratamento/imposição/exportação) intocado e revalidado E2E. Nota: guias de terços ficaram de fora (eram opcionais no pacote) — podem ser adicionadas depois se quiser.

---
Task ID: 14
Agent: main (Z.ai)
Task: Sugestão (b) — integrar "Restaurar com IA" à tela de tratamento (etapa 3), usando o backend 100% pronto (ai-restore.ts + /api/enhance-ai); auditar e commitar.

Work Log:
- enhance-panel.tsx (+146 linhas): novo card "Restauração com IA" entre "Diagnóstico da arte" e "Tratamento aplicado" — nada existente foi alterado. Ganho estimado ANTES de permitir: mesmo cálculo de DPI efetivo de analyzeArtwork aplicado ao canvas que a IA devolveria (planAiPlacement da arte atual); botão só habilita se o ganho for ≥ 5 DPI (evita REBAIXAR artes que já são boas — a IA entrega no máx. ≈206 DPI no panfleto 98×142). Estados: idle (botão + estimativa "≈X DPI hoje → ≈Y DPI" ou explicação de "sem ganho estimado"), working (spinner âmbar "não feche nem recarregue"), error (caixa vermelha + retry), done (caixa verde com os 2 DPIs + aviso de conferir textos + "Desfazer restauração"). Visão "done" é derivada da prop aiActive (sobrevive à navegação entre etapas sem estado extra, sem useEffect).
- ai-restore.ts: restoreWithAI ganha signal?: AbortSignal (aditivo) — cliente aborta em 180 s com mensagem própria de timeout.
- page.tsx (+50): preAiSourceRef (arte da fonte ANTES da IA, base do undo) + aiActive (state); handleAiRestored segue o MESMO padrão do recorte aplicado (nova análise → recommendSettings → preparePrintCanvas → debounce re-trata pixels → folha se remonta sozinha); handleAiUndo reverte. resetDerived limpa o estado da IA. handleCropApply invalida a IA quando o operador re-corta diferente ou remove o recorte (pipeline volta a derivar da arte original); re-aplicar o MESMO recorte preserva a arte restaurada. rawSourceRef continua NUNCA mutado (a IA cria canvas derivado, como o recorte).
- Divulgação honesta: descrição do card avisa que nesta etapa a arte é enviada para processamento em nuvem (resto do fluxo segue 100% local).
- Auditoria: tsc --noEmit = 0 erros nos 3 arquivos tocados (rg sem matches); npx eslint src --max-warnings=0 = 0/0; npm run build OK (13,3 s, rotas /, /api, /api/enhance-ai).
- E2E Playwright com /api/enhance-ai SIMULADA (scripts/e2e_ai_restore.py, prod :3100): 10/10 — card visível e botão habilitado só com ganho; texto exato "≈104 DPI hoje → ≈206 DPI" (arte 400×580 no panfleto); payload da requisição validado (data URL + size 864x1152); após restaurar, diagnóstico re-analisado para 206 DPI e done mostra "≈104 DPI → ≈206 DPI"; desfazer volta a 104 DPI; re-restaurar funciona; etapa 4 alcançada com a arte restaurada. Nota: sem recorte o botão da etapa 2 é "Continuar sem recortar" (não "Aplicar recorte e continuar", que só existe com ajuste ativo).
- Smoke da IA REAL (scripts/smoke_ai_api.py): POST 400×580 → 200 em 14,7 s, PNG 864×1152 válido — evidência em download/ai-restore-smoke.png. Cadeia completa (SDK + credenciais + rede) confirmada hoje.

Stage Summary:
- "Restaurar com IA" vivo na etapa 3: botão aparece com estimativa honesta de ganho, restaura a arte (pipeline re-analisa e re-trata automaticamente), permite desfazer e bloqueia uso inútil/prejudicial quando a arte já tem DPI suficiente. Dívida técnica da Task 12 encerrada (IA sem UI). Pendência restante (opcional): limpar scaffolding Prisma/api raiz.

---
Task ID: 15
Agent: main (Z.ai)
Task: (1) Limpeza opcional do scaffolding (Prisma + api raiz) aprovada pelo usuário; (2) linha de corte fina PERSONALIZÁVEL na etapa 4 (espessura + cor, para combinar com a arte). Auditar e commitar.

Work Log:
- LIMPEZA: removidos src/lib/db.ts (único importador de @prisma/client), src/app/api/route.ts ("Hello world"), prisma/schema.prisma; scripts db:* fora do package.json; dependências prisma e @prisma/client removidas via bun remove (bun.lock consistente); .env esvaziado (continha só DATABASE_URL). Build confirma: rota /api sumiu da lista (/, /_not-found, /api/enhance-ai apenas). Zero impacto no fluxo.
- LINHA DE CORTE (imposition.ts): novo tipo CutLineConfig {enabled, widthPx 1–8, color hex} + DEFAULT_CUT_LINE (false, 2 px, #c8c8c8 — comportamento original preservado) + normalizeCutLine (aceita boolean legado; clamp 1–8 px; valida hex, cai no padrão em entrada inválida). renderImposedSheet e describeLayout consomem a config normalizada.
- UI (preview-panel.tsx): bloco da linha ganhou, quando ligada, slider de espessura 1–8 px com equivalente em mm ("8 px (≈0.68 mm)"), 6 cores rápidas (cinza padrão, preto, branco, vermelho, azul, amarelo) com anel de seleção e input type=color para cor livre. Ampliação 1:1 do canto agora cita cor e espessura reais. Dica impressa: fios 1–2 px podem sumir em algumas impressoras.
- Sincronia: page.tsx guarda CutLineConfig único (setCutLine direto); ExportPanel usa cutLine.enabled no switch e no checklist (que agora cita "fio de ≈X mm na cor #HEX"); folha, ampliação, checklist e PDF saem sempre da mesma config (a linha vai embutida no sheetCanvas).
- Bônus de auditoria: eliminado o último erro de tsc em src/ (enhance-ai/route.ts: whitelist tipada SupportedSize + cast documentado para o payload do SDK — o tipo do SDK diz `image?: string` mas a API real consome `images[]` verbatim, formato validado em produção; zero mudança de comportamento). tsc src/ = 0 erros pela primeira vez (resta só skills/, fora do app).
- Auditoria: npx eslint src --max-warnings=0 = 0/0; npm run build OK.
- E2E linha de corte (scripts/e2e_cutline.py, prod :3100, leitura de PIXELS do canvas real 2480×3508): 10/10 — padrão #c8c8c8 com 2 px começando exatamente em x=42 (colX[0]; fio 100% dentro da peça, x=41 branco); preset Vermelho 2 px; cor livre #123456 2 px; espessura 8 px = 8 pixels contíguos e nada fora de [42,49]; desligar volta ao branco puro; etapa 5 cita cor/espesura no checklist e o switch sincronizado.
- E2E regressão da IA (scripts/e2e_ai_restore.py): 10/10 após as mudanças — nenhum efeito colateral no fluxo de restauração.
- Lições de ambiente: (1) processos bun órfãos sobrevivem ao terminate() do npm wrapper e servem build antigo → chunks 500/hidratação morta; matar com pkill -f standalone/server.js antes de cada E2E. (2) Nesta versão do Playwright Python, locator.evaluate com arg-lista falha ("object is not iterable") — usar page.evaluate (SCAN_JS já localiza o canvas). (3) Radix Slider: role=slider fica no thumb, sem o aria-label da raiz.

Stage Summary:
- App enxugado (scaffolding Prisma/api raiz eliminado, -50 linhas e 2 pacotes) e linha de corte agora combinável com a arte: espessura 1–8 px e cor livre (6 presets + seletor), com pré-visualização 1:1, checklist sincronizado e o tamanho de corte continuing exato (fio desenhado dentro da peça). Padrões preservados: sem ligar o switch, o PDF é idêntico ao homologado (98×142 validado). Fonte única de verdade em CutLineConfig; boolean legado aceito na API de imposição.

---
Task ID: 18
Agent: main (Z.ai)
Task: Etapa 3 — levar a "Restauração com IA" para a produção (Firebase): o SDK do sandbox não existe fora dele. Diagnóstico, substituição do backend da rota e limpeza de fósseis que um checkpoint ressuscitou. Auditar e commitar.

Work Log:
- DIAGNÓSTICO: /api/enhance-ai usava z-ai-web-dev-sdk, que lê .z-ai-config do sandbox (baseUrl https://internal-api.z.ai/v1 + chave interna da plataforma) — no Firebase App Hosting esse arquivo/credencial não existem, logo a IA quebraria em produção. Pesquisa: a API PÚBLICA da Z.ai (docs.z.ai) expõe apenas glm-image text-to-image (POST /paas/v4/images/generations) — não há edição com imagem de entrada documentada (nem na plataforma CN bigmodel.cn).
- ESCOLHA: Google Gemini (edição de imagem / "Nano Banana") — mesma casa do Firebase/Blaze (conta Google), chave única do AI Studio, fidelidade de texto de referência (crítico para arte impressa). Rota reescrita (fetch direto, zero SDK): POST models/{modelo}:generateContent com o RESTORE_PROMPT INALTERADO (já validado com artes reais) + inlineData; responseModalities TEXT+IMAGE; erros mapeados PT-BR (400/401/403/404/429/503/timeout 150 s com AbortController próprio e mensagem dedicada); sem chave → 503 honesto; blockReason da IA → 422. Modelo configurável via GEMINI_IMAGE_MODEL (padrão gemini-2.5-flash-image).
- CONTRATO com o cliente preservado ({image,size} → {image,mime,size}); ai-restore.ts apenas passou a respeitar o mime devolvido pela IA (mudança aditiva; PNG continua como fallback). enhance-panel/pipeline intocados.
- apphosting.yaml: secret GEMINI_API_KEY declarado (availability RUNTIME) + passo a passo no comentário (AI Studio → apphosting:secrets:set → rollout seguinte já nasce com a chave). .env.local (gitignored, regra .env* já existia) criado como receita local.
- Limpeza de fósseis ressuscitados por checkpoint da plataforma (zero importadores em src/, confirmado por rg): src/lib/db.ts (importava @prisma/client — dependência já removida na Task 15) e src/components/print/crop-dialog.tsx (modal antigo substituído pela Task 13; tipos quebrados há tempos — o build só passava pelo ignoreBuildErrors do template). scripts/test_ai_restore.ts reescrito para a MESMA chamada HTTP da rota — serve para testar local E produção (BASE_URL/4º argumento).
- Auditoria: npx eslint src --max-warnings=0 = 0/0; tsc --noEmit = restam só examples//skills/ (fora do app, pré-existentes); npm run build OK (rotas /, /_not-found, /api/enhance-ai). Smoke do 503 honesto via curl no dev server = mensagem PT-BR correta. Teste real de restauração pendente da chave AI Studio do usuário.

Stage Summary:
- A restauração por IA agora roda em qualquer servidor: a rota fala direto com o Gemini usando a chave em secret (GEMINI_API_KEY), degrada com mensagem clara quando não configurada e mantém o pipeline validado intocado. Fósseis mortos eliminados (db.ts, crop-dialog.tsx) e o smoke script passou a exercitar o backend real. Falta só a chave do usuário (AI Studio) para o teste ponta a ponta e o secret no Firebase para publicar.

---
Task ID: 19
Agent: main (Z.ai)
Task: Publicar a IA de restauração em produção com a chave do usuário: validar a chave nova, atualizar o secret no Firebase, disparar rollout e testar E2E contra https://dmsprint-app--dmsprintapp.us-east4.hosted.app.

Work Log:
- ESTADO HERDADO: o commit do Task 18 (62078ef) + checkpoint da plataforma com scripts/run_detached.py (2cfe4c3, mensagem UUID) já estavam no main do GitHub (verificado via git ls-remote) — o rollout automático já tinha publicado o código novo antes desta sessão.
- SONDA 1 (E2E produção, arte 883×239, size 1440x720): 502 "A chave da IA é inválida ou está sem permissão" = ramo 401/403 do mapeamento → a chave antiga no secret estava revogada/sem permissão. Usuário forneceu chave nova (formato novo do AI Studio, AQ.Ab8…).
- Validação da chave nova: models.list no sandbox → 400 FAILED_PRECONDITION "User location is not supported" (geo-bloco do sandbox, saída HK) — autenticação passou antes do bloqueio, chave válida (mesmo padrão da chave anterior; produção nos EUA não sofre o bloqueio).
- SECRET: firebase apphosting:secrets:set GEMINI_API_KEY --data-file=- --force (npx -y firebase-tools 15.34.2; binário "firebase" não existe no PATH) → versão 2 criada (projects/944897858113/secrets/GEMINI_API_KEY/versions/2); apphosting.yaml permaneceu intocado (git diff vazio).
- ROLLOUT MANUAL sem push: firebase apphosting:rollouts:create dmsprint-app -b main -f --project dmsprintapp → "Successfully created a new rollout"; sondas subsequentes passaram a devolver o fallback "HTTP 402" (texto que só existe no build novo), provando secret v2 + Task 18 ativos em produção.
- BLOQUEIO ATUAL: Gemini responde HTTP 402 Payment Required para gemini-2.5-flash-image — o free tier desse modelo tem limite 0 (js-genai issue #1322: "This model is not enabled for your tier… Enable billing"). A chave é válida; o projeto AI Studio dela está SEM COBRANÇA (billing). Ação do usuário: ativar billing no AI Studio (a mesma chave passa a funcionar sem nenhuma mudança de código) OU eu troco temporariamente para um modelo experimental gratuito via GEMINI_IMAGE_MODEL (qualidade inferior e marca d'água).
- Melhoria enquanto isso: geminiHttpMessage ganhou caso 402 dedicado com mensagem PT-BR amigável (antes caía no texto genérico).
- Auditoria: npx eslint src --max-warnings=0 = 0/0 (route.ts alterado só no switch de mensagens; zero mudança de comportamento nos demais status).

Stage Summary:
- Task 18 confirmado 100% em produção e a chave nova implantada (secret v2 + rollout manual concluídos sem precisar de push). Última milha do E2E depende só de billing no AI Studio (402). Rota agora explica o 402 em PT-BR para quem usa o app. Próximo passo: usuário ativa a cobrança → eu re-rodo o E2E (bun scripts/test_ai_restore.ts download/ai-restore-smoke.png <out> 1440x720 https://dmsprint-app--dmsprintapp.us-east4.hosted.app).

---
Task ID: 20
Agent: main (Z.ai)
Task: Destravar a IA sem recarga pré-paga: investigar "Gemini Auto" (pedido do usuário), procurar modelo de imagem com free tier e testar via produção.

Work Log:
- USUÁRIO informou que o AI Studio pede RECARGA DE CRÉDITO (modelo pré-pago novo) e que não pode pagar agora; citou "Gemini Auto" no app do Gemini como modelo que usa grátis e sem marca d'água.
- PESQUISA: "Gemini Auto" NÃO existe na API do Gemini (models list oficial não tem nenhum modelo "auto") — é o roteamento automático do APP de consumidor, produto separado da API. Na API (out/2026) a família de imagem é: gemini-nano-banana-2.1, gemini-3.1-flash-image, gemini-3.1-flash-lite-image, gemini-3-pro-image, gemini-2.5-flash-image. Docs oficiais (models/pricing/rate-limits/image-generation) não publicam mais os números do free tier — mandam ver "ai.dev/rate-limit" logado (dashboard por chave).
- TESTE PRÁTICO do candidato mais provável de free tier: apphosting.yaml ganhou GEMINI_IMAGE_MODEL=gemini-3.1-flash-lite-image (commit 66c4cbd, push → rollout automático). 8 sondas E2E em ~12 min: TODAS 402 → Nano Banana 2 Lite também exige crédito. Conclusão provisória: na conta do usuário, TODOS os modelos de imagem testados (2.5-flash-image e 3.1-flash-lite-image) estão sem allowance gratuito.
- Firebase CLI: login expirou durante a sessão (secrets:set/rollouts:create funcionaram cedo; backends:get falhou com "Failed to authenticate") — para o próximo secrets:set será preciso novo login (detached + FIFO, scripts/run_detached.py).
- PLANO A (grátis): usuário abre ai.dev/rate-limit com a conta da chave → se ALGUM modelo de imagem aparecer com limite > 0, aponto GEMINI_IMAGE_MODEL para ele (1 commit + rollout).
- PLANO B (pós-paga, sem recarga): o projeto Firebase dmsprintapp JÁ tem billing ativo (App Hosting roda em Cloud Run/Blaze). Ativar a "Generative Language API" nesse projeto + criar API key no console do Cloud → chave de PAID TIER pós-pago (fatura na conta que já existe; ~US$ 0,039/imagem; créditos de trial de US$ 300, se ainda ativos, absorvem). A rota funciona SEM mudança de código — só trocar o valor do secret (nova versão) + rollout.
- apphosting.yaml permanece apontando para o Lite até resolver; quando houver chave paga, testar 2.5-flash-image (baseline validado com arte real) contra gemini-nano-banana-2.1 (doc promete tipografia melhor) e fixar o melhor.

Stage Summary:
- "Gemini Auto" é recurso do app, não da API; Lite também cobrou (402 × 8 sondas). IA segue em produção com mensagens claras e sem quebrar o fluxo. Dois caminhos definidos: rate-limit dashboard (grátis, se existir allowance) ou chave pós-paga no projeto Firebase que já tem billing (sem recarga). Aguardando usuário.

---
Task ID: 21
Agent: main (Z.ai)
Task: Cacar free tier de imagem para a chave AI Studio do usuario (sem recarga de creditos): investigar "Gemini Auto", testar candidatos de modelo via producao, conclusao e plano.

Work Log:
- USUARIO colou o painel ai.dev/rate-limit da conta dele: quota EXIBIDA para modelos de imagem existe (NB 2.5: 500 RPM/2K RPD; NB2: 1K RPD; NB2.1: 1K RPD; Pro: 250 RPD) — mas e o limite teorico, nao entitlement.
- "Gemini Auto" confirmado como recurso do APP (roteamento automatico), inexistente na API.
- MATRIX REAL testada em producao via GEMINI_IMAGE_MODEL (commit → rollout → sondas E2E): gemini-2.5-flash-image 402; gemini-3.1-flash-lite-image 402; gemini-2.5-flash-image-preview 404 (ID aposentado — o nome no painel e so rotulo); gemini-nano-banana-2.1 402 (modelo existe); gemini-3.1-flash-image-preview 402. NENHUM modelo de imagem funciona com a chave atual.
- CAUSA RAIZ (doc oficial de billing, lida hoje): com o novo plano Prepay do AI Studio, saldo US$ 0 => "all API keys in all projects linked to that billing account stop working with HTTP 402 until credits are added". As quotas do painel valem quando o saldo existe. Note: os creditos de boas-vindas de US$ 300 NAO cobrem Gemini API.
- Estado final: apphosting.yaml revertido para gemini-2.5-flash-image (baseline validado com arte real na Task 12) com a matriz documentada em comentario — quando houver credito/chave nova, a IA volta sem nenhuma mudanca de codigo. Commits: 1a99fad (preview), b41f947 (NB2.1), c223a88 (NB2 preview) + este.
- Firebase CLI segue deslogado (para o proximo secrets:set, novo login com codigo do usuario via scripts/run_detached.py).
- OPCOES deixadas para o usuario: (A) chave nova em PROJETO NOVO no AI Studio (1 min, gratis — pode escapar da carteira $0 se o vínculo for por projeto); (B) recarga minima US$ 5 quando possivel (creditos validam 12 meses, ~100-250 restauracoes); (C) chave pos-paga no projeto dmsprintapp (console Cloud → ativar Generative Language API → criar chave) — fatura mensal na conta que ja paga o Firebase, sem recarga; risco: se a conta de faturamento for a mesma agora em Prepay, tambem 402a; (D) IA desligada por ora — app 100% funcional, botao com mensagem amigavel.

Stage Summary:
- Diagnostico fechado com evidencia empirica (5 IDs testados) + doc oficial: o bloqueio e da CARTEIRA da conta ($0, Prepay), nao de modelo. Nao existe free tier de imagem acessivel hoje nessa conta. App intacto e com mensagem clara; tres caminhos de reativacao documentados, um deles possivelmente ainda gratuito (chave em projeto novo).

## Task 22 — Provedor ESRGAN local gratuito + fallback automático do Gemini (2026-10-29)

**Contexto:** com a conta do AI Studio em US$ 0 (Task 21), todo modelo de imagem do Gemini
responde 402. O usuário pediu alternativa gratuita SEM deixar o Gemini de lado: "quero
implementar esrgan, gostei da ideia de manter o gemini quando tiver credito".

**Decisão de arquitetura:** super-resolução 100% server-side com `onnxruntime-node` +
Real-ESRGAN **General x4v3** (SRVGGNetCompact ~1,2M params, BSD-3-Clause, família oficial
Real-ESRGAN). Descobertas da sondagem (`scripts/probe_onnx.ts`):
- O ONNX saiu do HF `qualcomm/Real-ESRGAN-General-x4v3` (reorg de 21/10/2026) e hoje vive
  em ZIP no bucket S3 público da Qualcomm AI Hub (~4,5 MB: `.onnx` + pesos externos `.data`).
- I/O confirmado pelo `metadata.json`: entrada `image` [1,3,128,128] NCHW float32 0–1;
  saída `upscaled_image` [1,3,512,512] (×4).
- ~218–300 ms/tile no sandbox (1 thread), ~440 ms/tile no vCPU do Cloud Run.

**Implementação:**
- `src/lib/server/esrgan.ts`: download+unzip (fflate) do modelo para /tmp (cache por
  instância), sessão ORT singleton (intraOp=1), tiles 128px com overlap 32 e clamp de
  bordas (zero costuras — validado visualmente), conversão NCHW→RGB (bug de layout
  corrigido no protótipo), retorno no TAMANHO DE ENTRADA (cliente já normaliza e recorta),
  watchdog de tempo e semáforo **1 por vez + fila 2** (2 em paralelo no cpu=1 dobram o
  tempo e violariam o watchdog). Nunca inventa conteúdo — vantagem frente a modelos
  generativos para impressão.
- `src/app/api/enhance-ai/route.ts` reescrita como despachante de provedores via
  `AI_PROVIDER`: `auto` (padrão — Gemini primeiro; QUALQUER falha ex. 402 → ESRGAN local;
  quando o crédito voltar o Gemini assume sozinho, sem mexer em nada), `esrgan` (só
  local) e `gemini` (comportamento histórico). Orçamentos: dedicado 150 s; auto 80 s por
  etapa (cliente aborta em 180 s). Em auto com dupla falha, o erro exibido é o do ESRGAN
  (caminho gratuito é o mais acionável).
- `next.config.ts`: `serverExternalPackages: [onnxruntime-node, sharp]` +
  `outputFileTracingIncludes` para o `.so`/`.node` do ORT no standalone (validado: binários
  presentes em `.next/standalone/node_modules`).
- `apphosting.yaml`: `AI_PROVIDER=auto`, `memoryMiB 512→1024` (medido ~300 MB/inferência).
- Dependências: `onnxruntime-node@1.31.1`, `fflate` (postinstall do ORT só baixa CUDA —
  binários CPU já vêm no pacote; seguro para o Cloud Build).

**Validação:**
- Local standalone (node, produção-idêntico): smoke 864×1152 → 200 em 32 s, PNG íntegro,
  log "auto: GEMINI_API_KEY ausente — usando super-resolução local" ✔
- Produção (após rollout): 200 em 53,5 s (frio: +download do modelo) e 49,8 s (2ª chamada);
  PNG 864×1152 com texto mais nítido, bordas limpas, cores fiéis, zero artefatos ✔
- ESLint + tsc (src limpos) + build ✔. `work/` adicionado ao .gitignore.

**Commits:** `6b3ab55` (implementação), `d3e22ca` (semáforo serializado).
**Observação:** o ONNX público da Qualcomm mudou de lugar em 21/10/2026 — se mudar de
novo, basta ajustar `ESRGAN_MODEL_URL` no apphosting.yaml (env já suportada).

## Task 23 — Identidade visual DMS Print: logo no app, favicon e Open Graph (2026-10-29)

**Objetivo:** substituir a marca provisória "ImpressA4" (ícone de impressora âmbar +
texto) pela logo oficial da DMS Print enviada pelo usuário (1254×1254, DMS azul-marinho
/ PRINT laranja / slogan), mantendo o fluxo validado intacto.

**Assets gerados** (`scripts/make_brand_assets.py`, PIL/numpy — recorte por blocos de
linhas não-brancas + alfa por "brancura" com banda 180–245):
- `src/assets/dms-print-logo.png` — DMS+PRINT empilhados (sem slogan), fundo
  transparente (1136×463), para o header em tema claro.
- `src/assets/dms-print-logo-dark.png` — mesma marca com a família azul (B≥R) recolorida
  para branco; laranja preservado. Para o tema escuro.
- `src/app/icon.png` (512², tile azul-marinho #011E40 com DMS branco) e
  `src/app/apple-icon.png` (180²) — favicon via convenção de arquivos do App Router
  (substitui o logo.svg externo do template).
- `public/og-image.png` (1200×630, logo completa com slogan sobre branco) — cartão de
  compartilhamento.

**Código:**
- `src/app/page.tsx`: header agora usa as duas variantes da logo via `next/image`
  (estático, `dark:hidden`/`dark:block`), `h1` com texto `sr-only` "DMS Print" para
  a11y/SEO, descritor separado por divisor fino (≥sm). Import renomeado para
  `NextImage` — o `Image` do next sombreava o construtor global usado em
  `fileToCanvas` (pego pelo tsc: TS2350/TS2554). Ícone `Printer` removido do header.
- `src/app/layout.tsx`: `metadataBase` (URL de produção), título/descrição "DMS Print",
  Open Graph pt_BR com `/og-image.png`; campo `icons` externo removido (convenção assume).
- `src/lib/print/pdf.ts`: `setCreator`/`setProducer`/`creator` → "DMS Print — Montador
  de Folhas" (metadados dos PDFs exportados).
- `src/components/print/export-panel.tsx`: nome de arquivo padrão/fallback/placeholder
  `impressa4-*` → `dms-print-*`.
- Removido `public/logo.svg` (genérico do template, sem referências).

**Validação:**
- ESLint ✔ · tsc 0 erros em `src/` ✔ · build ✔ (rotas `/icon.png` e `/apple-icon.png`
  registradas).
- Standalone local (produção-idêntico): HTML com favicon/OG/duas variantes ✔; screenshot
  agent-browser dos temas claro e escuro — logo legível e nítida nos dois ✔.

## Task 24 — Botão de IA sempre habilitado + auditoria de qualidade dos PDFs (2026-10-30)

**A) Restauração com IA liberada para teste comparativo** (`enhance-panel.tsx`):
- Removido `disabled={!aiWorthIt}` — o botão "Restaurar com IA" agora está sempre
  habilitado (proteção contra duplo clique já existe no handler). Texto do convite
  atualizado: quando o ganho estimado é baixo, diz "liberado mesmo assim para você
  testar e comparar a nitidez" em vez de bloquear.

**B) Auditoria da cadeia de exportação (pedido: "máxima qualidade e nitidez")**:
- Ferramenta nova: `scripts/test_pdf_quality.mjs` — folha A4 sintética de estresse
  2480×3508 (texto 10–25 px ≈ 2,4–6 pt, linhas hairline 1–4 px, texto colorido sobre
  branco, gradiente), JPEG q95/q100, jsPDF FAST/NONE, pdf-lib PNG; extração das
  imagens embutidas com poppler `pdfimages`; PSNR pixel a pixel; md5.
- **Achados (jspdf 4.2.1, conferido no fonte de processJPEG):**
  - `processJPEG` IGNORA o parâmetro de compressão: os bytes do JPEG de entrada são
    embutidos **byte-a-byte** (md5 de entrada == embutido, em FAST e NONE).
    O "FAST" histórico do addImage era um no-op — nenhum re-encode jamais ocorreu.
  - Imagem embutida: **2480×3508 @ 300×300 ppi** (metadata física correta no PDF).
  - PSNR contra o original: **JPEG q95 = 57,1 dB · q100 = 63,3 dB · PNG = ∞**
    (pixel a pixel idêntico — FlateDecode lossless confirmado).
- **Mudanças:**
  - `pdf.ts`: `addImage(..., "FAST")` → `"NONE"` (intenção documentada); default de
    qualidade `0.95` → `1`; cabeçalho documenta a auditoria.
  - `export-panel.tsx`: qualidade JPEG default **95 → 100** (slider mantém 80–100);
    rótulos esclarecem "100% é o máximo do formato" e PNG como "pixel a pixel
    idêntico à folha".
  - `ai-restore.ts`: entrada da IA de JPEG 0.92 → **PNG sem perdas** (a IA trabalha
    no pixel exato; rota já aceita data:image/* e ESRGAN decodifica via sharp).
- Pipeline canvas: auditado — únicas reamostragens reais usam
  `imageSmoothingQuality: "high"` (enhance/ai-restore/analysis); cópias 1:1
  (upload, recorte, imposição) rodam sem smoothing, sem perda.
- Observação: teste do encoder do Chromium (agent-browser) não rodou — daemon
  instável no sandbox; a auditoria Node usou as mesmas bibliotecas do app, e o
  encoder do navegador não é controlável via JS de qualquer forma.

**Validação:** ESLint ✔ · tsc 0 erros em `src/` ✔ (dupla checagem) · build ✔.

## Task 25 — PNG pré-selecionado na tela de exportação (2026-10-30)

**Mudança** (`export-panel.tsx`):
- Estado inicial do formato: `"jpeg"` → `"png"` — a tela de exportar já abre com a
  opção de máxima nitidez marcada (pedido do usuário: sempre entregar o melhor para
  a gráfica; a auditoria da Task 24 confirmou PSNR ∞ no embed PNG/FlateDecode).
- Rótulos atualizados para refletir o novo padrão: PNG = "PNG (recomendado)" e
  JPEG = "JPEG (arquivo menor)" (alternativa para artes com fotos quando o tamanho
  do arquivo importar). Slider de qualidade JPEG continua 80–100, desabilitado
  visualmente enquanto PNG está marcado.
- Nenhuma mudança de pipeline: `exportSheetPdf` já aceitava `format: "png"` e
  embute sem perdas (validado na Task 24).

**Validação:** ESLint ✔ · tsc 0 erros em `src/` ✔ · build ✔.

## Task 26 — Novo produto: Panfleto Quadrado 92 × 92 mm (6 por folha A4) (2026-10-31)

**Estudo do tamanho (pedido: "estude o tamanho ideal")** — grade 2 × 3 no A4 (210 × 297 mm):
- 3 quadrados empilhados: 297 − 3s = folga vertical para 2 faixas de corte + topo + base.
- 92 × 92 mm é o ponto ótimo: reproduz EXATAMENTE o perfil de segurança VALIDADO do
  panfleto de 4 (3,5 mm de branco por peça na linha de corte; ≈3,5 mm de branco no
  topo/base da folha com a guarda padrão de 3,0 mm). Largura: 2 × 92 + 7 (faixa de
  corte) = 191 mm → 9,5 mm de branco em cada lateral (onde a lâmina não passa).
- Alternativas apresentadas ao usuário: 95 × 95 (máximo, mas o branco de corte cai para
  ~1,5–2,1 mm e o topo para ~0,5 mm — a lâmina mordiria a arte) e 90 × 90 (moldura
  generosa de ~6,5 mm topo/base). Usuário escolheu 92 × 92.

**Implementação:**
- `constants.ts`: produto `"panfleto-quadrado"` (92 × 92, 6 por folha, 2 × 3) e novo
  `gapMode: "multi-cut"` (documentado: mesma lógica do two-cut para 3+ linhas).
- `imposition.ts`: nova `multiCutRows()` — lâmina no MEIO de cada faixa branca entre
  linhas (folga até 3,5 mm/peça, mesmo teto do two-cut), folga externa distribuída
  SIMETRICAMENTE entre topo e base (base parte da guarda de impressora ajustável).
  `computeLayout` e `describeLayout` com branch multi-cut (cortes: 1 vertical + n−1
  horizontais, posições listadas).
- `page.tsx`: sem mudanças — pipeline genérico (productPixelSize, renderImposedSheet,
  guarda e linha de corte já fluem por spec).
- `upload-panel.tsx`: LayoutDiagram GENERALIZADO (células proporcionais ao spec, fim dos
  hardcodes por produto) + ícone Square para o novo produto.
- `preview-panel.tsx`: texto de espaçamento com branch multi-cut (lista os 2 cortes
  horizontais com posições reais).
- `export-panel.tsx`: checklist generalizado para os 2 modos de grade (`grid`): item da
  impressora doméstica com margens calculadas do layout (não mais hardcoded), instrução
  "Apenas 3 cortes (1 vertical + 2 horizontais)" com posições, e o ajuste de impressora
  (guarda de base) agora aparece também no modo multi-cut.
- Verificação numérica (node): cortes em 105,0 mm (vert.) e 99,0 / 198,0 mm (horiz.);
  branco de 3,47 mm por peça no corte; bordas 9,48 mm lat. / 3,47 mm topo / 3,56 mm
  base; somas exatas 2480 × 3508 px; guardas 0 e 5 mm estáveis.

**Validação:** ESLint ✔ · tsc 0 erros em `src/` ✔ · build ✔.

## Task 27 — Nuvem DMS: PDF do celular acessível no PC (fila com Storage + Firestore)

**Data:** 2026-11-01 · **Commit:** ver hash abaixo · **Produção:** https://dmsprint-app--dmsprintapp.us-east4.hosted.app/

**Pedido do usuário:** as artes geradas no celular precisam ser acessíveis direto no app no
computador (hoje ele manda por Drive). Ideias discutidas: (1) nuvem com código de pareamento,
(2) compartilhamento nativo, (3) fila de impressão com status, (4) login Google (Fase 4).
Usuário aprovou **1 + 3** com busca de artes, botão/regra de limpeza e proteção para artes de
clientes recorrentes. Perfil: conta **Blaze**, ~500 PDFs/mês.

**Custo (verificado na tabela oficial):** Storage 5 GB grátis + $0.026/GB; downloads 1 GB/dia
grátis + $0.12/GB. Com retenção de 60 dias: ~19,5 GB estáveis → **≈$0.38/mês** (downloads
cabem na franquia diária; pior caso absoluto ≈$2.70). Config do app Web colada no cliente
(dado público por design — segurança nas rules).

**Modelo de acesso:** código de dispositivo de 6 caracteres sem ambiguidade (alfabeto
ABCDEFGHJKMNPQRSTUVWXYZ23456789 — sem I/L/O/0/1), salvo em localStorage. É a chave do caminho
`nuvem/{code}/` no Storage e `nuvem/{code}/pdfs/` no Firestore (regras espelham a regex).
Painel permite "usar outro código" (acessar a fila de outro dispositivo).

**Implementação:**
- `src/lib/firebase/config.ts`: init LAZY (nada toca Firebase no SSR); memoizado.
- `src/lib/nuvem/`:
  - `types.ts`: `NuvemPdfDoc` (name/product/productName/sizeBytes/createdAt/status/pinned/
    storagePath), status `novo|impresso|arquivado`, limite 200 MB, chaves de localStorage,
    retenção 30/60/90/"nunca" (padrão 60).
  - `device-code.ts`: geração crypto-safe, validação regex, leitura/salvamento.
  - `store.ts`: `uploadNuvemPdf` (uploadBytesResumable + progresso → doc no Firestore),
    `subscribeNuvemPdfs` (onSnapshot TEMPO REAL, orderBy createdAt desc — sem índice
    composto), `nuvemDownloadUrl`, `updateNuvemDoc`, `deleteNuvemPdf` (tolera
    object-not-found), `cleanupNuvemByAge` (preserva fixados), `cleanupNuvemAll`,
    `friendlyFirebaseError` (mensagens acionáveis: regras não publicadas, serviço não
    ativado, rede, cota).
- `src/hooks/use-nuvem.ts`: `useDeviceCode` (lazy init — evita setState em effect, lint
  react-hooks/set-state-in-effect), `useNuvemPdfs` (erro vinculado ao código que o gerou),
  `useNuvemNovosCount` (badge do header), `useRetentionDays`, `readStoredFlag` compartilhado.
- `src/components/print/nuvem-panel.tsx`: Sheet lateral completo — código do dispositivo
  (copiar/usar outro com validação), busca por nome + filtros (status/produto/período),
  fila com badge de status (novo âmbar, impresso verde, arquivado neutro), ações por item
  (baixar, abrir, mudar status, fixar ⭐, excluir com confirmação), limpeza automática ao
  abrir (uma vez por código/sessão, com toast), "Limpar antigas (n)" com preview e "Excluir
  todas" (sempre preservando fixadas), switch "marcar como impresso ao baixar". Estado vazio
  e cartão de instruções quando o backend não está ativado/regras ausentes.
- `export-panel.tsx`: card "Nuvem DMS" — switch de auto-envio (padrão LIGADO, persistido),
  barra de progresso do upload, botão de envio manual do último PDF gerado; cópia do texto
  de privacidade atualizada ("envio opcional, para a SUA fila privada").
- `pdf.ts`: `ExportResult` agora devolve `blob` (PNG: mesmo fluxo; JPEG: `pdf.output("blob")`
  substitui `pdf.save()` — download idêntico, mas o blob fica disponível para a nuvem;
  tamanho agora exato via blob.size em vez de estimativa por dataURL).
- `page.tsx`: botão ☁️ no header com badge vermelho de PDFs novos (9+ acima de 9) + estado
  `nuvemOpen` + `<NuvemPanel>` no layout.
- `firestore.rules` / `storage.rules` (raiz): regras para colar no console (código no caminho
  como chave; Storage valida contentType=application/pdf e tamanho < 200 MB).

**Auditoria:** ESLint 0 · tsc src/ 0 (next-env.d.ts regenerado no build — sumiu no snapshot)
· build ✔ · dev.log sem erros.

**Verificação E2E (agent-browser):** painel abre com código gerado (5MCZSJ em teste) e salvo;
estado vazio correto; fluxo "usar outro" valida 6 caracteres (habilita/desabilita); pipeline
completo com arte de teste até a etapa 5; card Nuvem com auto-envio ligado; PNG gerado +
upload real → 403 (regras ainda não publicadas — comportamento esperado, mensagem amigável);
JPEG gerado e baixado (caminho output("blob") validado). **Bugs pegos no teste:** retenção
mostrava "Nunca" (Number(null)=0 colidia com a opção "nunca" — agora null/vazio → 60 dias)
e 403 de Storage caindo na mensagem genérica (adicionada branch unauthorized).

**Pendente para o usuário ativar:** (1) Firestore Database → Criar (us-east4); (2) Storage →
Começar; (3) colar as regras de `firestore.rules` e `storage.rules` em cada aba "Regras" e
publicar. Login Google (Fase 4) substituirá o código por conta — estrutura já pronta.


## Task 27 — Pós-deploy: validação real + correções de robustez

**Bug de produção achado no primeiro teste real (celular → PC):** o usuário criou o banco
Firestore com ID personalizado `dmsprint-app`; o app (getFirestore padrão) fala com o
`(default)`, que não existia. Sintomas: Storage chegava a 100% e o `setDoc` NUNCA
resolvia (SDK fica em retry infinito sem rejeitar quando o banco não existe) → botão
"Enviar agora" girando em loop, barra travada em 100%, sem toast de erro; a fila mostrava
o item por latência-compensação local e zerava ao recarregar; nada cruzava entre
dispositivos. Diagnóstico fechado com o Playground de regras (permitia, mas o caminho
revelava o nome do banco) + "nenhuma coleção" no console. Fix do usuário: criar o banco
com ID `(default)` e colar as mesmas regras — sincronizou em tempo real na hora.

**Correções no código (esta entrada):**
- `store.ts`: watchdogs no upload — teto total de 180 s (cancela o task e rejeita
  `nuvem/timeout-storage`) e ack do Firestore de 20 s após 100% (`nuvem/timeout-firestore`,
  o cenário do bug); em qualquer falha pós-upload, o PDF órfão é removido do Storage
  (fire-and-forget). `withTimeout` transforma travamento silencioso em erro visível.
- `friendlyFirebaseError`: duas branches novas explicando o (default) pelo nome.
- `use-nuvem.ts`: watchdog de 12 s no primeiro snapshot da fila — se o listener não
  responder (mesma causa-raiz), o painel mostra o aviso com o passo-a-passo em vez de
  "Carregando…" eterno; dados chegando depois apagam o aviso sozinhos.
- `nuvem-panel.tsx`: card de erro agora ensina o ID `(default)` (bancos com nome
  personalizado ficam invisíveis); dica de letras parecidas (5/S, 2/Z, 8/B, 6/G) na
  digitação do código e no estado vazio da fila.
- `page.tsx`: logo do header menor (h-11 → h-9) a pedido do usuário (PC e celular).

**Lição registrada:** Firestore novo console permite nomear o banco na criação — o campo
parece "nome da tela", mas é o ID da API. O app sempre fala com `(default)` a menos que
`getFirestore(app, id)` seja usado. Fase 4 (Auth) deve lembrar isso.

## Task 28 — Calendário de Mesa Tenda 2027 (fluxo próprio /calendario)

**Conceito (decidido com o usuário):** tenda A5 (21 × 14,8 cm por face) — 1 tenda por
folha A4 inteira, dobra no meio (148,5 mm), sem corte. 13 painéis (capa + 12 meses).
App MONTA o calendário: cliente manda só as artes; grade de dias gerada com feriados.
Verso de cada cartão = arte + mês seguinte. Ano 2027. Cor dos textos ajustável com
extração da cor dominante da arte (pedido do usuário — casar texto com foto/logo).

**Arquitetura:** fora do pipeline de imposição (não é grade de cortes). `src/lib/calendar/`:
- `dates.ts` (puro, sem DOM): Páscoa (Meeus–Jones–Butcher) → Carnaval (−47d), Sexta Santa
  (−2d), Corpus Christi (+60d) + fixos nacionais (incl. Consciência Negra 20/11, nacional
  desde Lei 14.759/2023). VERIFICADO contra ANBIMA 2027 (26/03 sexta, 27/05 quinta batem)
  via `scripts/verify_calendar_2027.ts` (node --experimental-strip-types).
- `compose.ts`: faces 2480×1754 px (300 DPI). Scrim auto pela luminância do texto (claro→
  faixa escura, escuro→clara) com gradiente de transição. Extração de cor: amostra 24px,
  peso saturação², ignora quase-branco/preto, boost ×1.25. Grade domingo-primeiro, legenda
  "dd/mm nome" (até 2 linhas).
- `pdf.ts`: 13 folhas — frente embaixo + verso (mês seguinte, wrap: dezembro→capa) girado
  180° em cima. MODELO TENDA (Avery): as duas faces no MESMO lado do papel; imprime só a
  frente, sem duplex. JPEG q0.95 via jsPDF (DCTDecode sem recodificar — Task 24).

**UI** (`/calendario`): 13 slots com miniaturas, multi-upload em ordem alfabética, prévia
por painel, nota de DPI efetivo (bad<100/warn<150), título da capa, cores, export com
progresso + envio à nuvem (reusa uploadNuvemPdf/friendlyFirebaseError). Produto
"calendario-tenda" registrado em PRODUCTS (aparece no filtro da Nuvem; EXCLUÍDO do
seletor do fluxo antigo em upload-panel). Link "Calendário Tenda" no header da home.

**Bug de hidratação (React #418) achado pelo E2E:** `useDeviceCode` lia localStorage no
inicializador lazy do useState → primeiro render do cliente divergia do HTML do servidor.
Latente na home (código não aparecia no HTML); explodiu no Calendário, que exibe o código
no botão. FIX: `useSyncExternalStore` (snapshot servidor null, cliente lê localStorage,
evento `nuvem-code-changed`) — de quebra, livra o setState-síncrono-em-effect que o lint
do React Compiler reprova.

**E2E real (Playwright, `scripts/e2e_calendario.py`):** 13 artes sintéticas (PIL) → upload
múltiplo → 13 miniaturas → extração de cor (#1e8dd8 da capa azul) → prévia março (dia 1
na segunda, conferido em zoom) → PDF baixado: 13 páginas, A4 exato (595.3×841.9 pt),
5 MB → botão nuvem habilitado. Zero pageerrors. Artes de teste em scripts/make_test_art.py.

**Pegadinha de sessão:** snapshot ressuscitou o entulho do template (api/route.ts "Hello
world", db.ts Prisma, logo.svg, crop-dialog.tsx velho) que hoje quebraria o build (rota
/api falsa + erros tsc). Removido definitivamente; quarentena em .debris/ foi apagada
pelo snapshot — não insistir nela.

## Task 29 — Calendário Tenda A4 única (1 folha = calendário completo)

**Pedido do usuário:** o produto que ele planeja não é 1 folha por mês — é UMA folha
A4 com o calendário INTEIRO: "um lado arte e 6 meses e o verso arte e os outros 6
meses", recorta e dobra em estilo tenda.

**Física da dobra (a chave do formato):** na tenda, frente e traseira ficam na MESMA
face do papel (a de cima gira 180°) — a mesma geometria validada na Task 28. Então 1
folha impressa de UM lado só já dá o calendário completo: dobra no meio (148,5 mm) →
frente com arte + Jan–Jun, traseira com arte + Jul–Dez legível por trás. Sem corte,
sem duplex, sem desalinhamento de frente-e-verso.

**Código:**
- `src/lib/calendar/compose-tenda-a4.ts`: perna 2480×1754 = faixa de arte à ESQUERDA
  (760 px ≈ 64,5 mm) com título/ano sobre scrim + 6 mini-meses 2×3 à direita
  (célula ≈750×498 px, dias ~12 pt impressos, legenda de feriados de 1 linha
  truncada). Folha = frente embaixo + verso girado em cima. Reusa dates.ts,
  CalendarStyle, extração de cor e luminância do compose.ts.
- `pdf.ts`: `exportTendaA4Pdf` (1 página A4) compartilhando newA4Pdf/appendSheetPage
  com o export de 13 folhas (refatoração mínima, exports antigos intactos).
- Produto nuvem "calendario-tenda-a4" em PRODUCTS; seletor do upload-panel filtra
  os dois calendários (`!id.startsWith("calendario-tenda")` — comparação dupla dava
  TS2367 de no-overlap).
- `/calendario`: seletor de formato ("Tenda A4 única" é o PADRÃO agora; 13 cartões
  continua), 2 slots (frente/verso) + "usar a mesma arte nos dois lados", prévia da
  folha completa, export/nuvem por formato. `canExport` do A4 só exige a arte da
  frente (verso repete a frente se vazio).

**2 bugs achados no self-check visual do PDF real (não pegam em lint/tsc):**
1. Área dos mini-meses nasceu PRETA — canvas transparente + JPEG sem alfa. Fix:
   fundo branco no início da perna.
2. Arte em modo cover TRANSBORDAVA a faixa (drawImage não clipeia) e invadia a
   grade dos meses. Fix: ctx.clip() no retângulo da faixa.

**E2E (`scripts/e2e_calendario.py` reescrito):** valida os dois formatos na mesma
sessão — A4: 2 slots, extração (#1e8dd8), PDF de 1 página A4 exata, nuvem;
13 cartões: troca de formato, multi-upload preenche os 11 restantes, 13 páginas.
Pegadinha de sessão: dev server velho da Task 28 segurava a 3100 com código velho
(fuser não matou; `ss -ltnp` → kill -9 do PID).

## Task 30 — Tenda com pé dobrável (aba de colagem) + editor de posicionamento da arte

**Pedido do usuário:** (1) a tenda é com PÉ dobrável — o triângulo fecha com uma aba de
emenda, então a "margem do pé" precisa existir e ser ajustável; (2) poder manipular,
cortar e ajustar a arte do cliente no lugar certo, pois ela chega em tamanho diferente.

**Física da dobra (2 vincos):** o perímetro do triângulo é a altura do papel —
2·face + pé = 297 mm ⇒ face = (297 − pé)/2 (117 mm com pé padrão de 63 mm; faixa
45–80 mm, pé maior = tenda mais aberta/estável). Dobra 1 = cumeeira (une as faces),
Dobra 2 = pé (aba dobra para dentro e cola na face de trás, virando o assoalho).
A folha passou a ser impressa FRENTE-E-VERSO (virar pela borda longa): página 1 =
verso de cabeça para baixo + frente + aba; página 2 = guia de montagem (área livre).

**Código:**
- `compose-tenda-a4.ts` reescrito: `legHeightPx` (fecha a folha exata em 3508 px),
  métricas dos mini-meses/título escalam com a face (`s = leg/1754`),
  `drawFoldTicks` (marcas brancas nas bordas, nos vincos exatos), `drawFlapStrip`
  (aba em branco com nota), `composeAssemblyPage` (guia: diagrama do triângulo com
  cotas, chips "DOBRA 1·CUMEEIRA / 2·PÉ — vinco a X mm", 5 passos numerados, zona de
  COLA hachurada de 20 mm na borda livre da aba). **ArtPlacement** {fitMode, zoom,
  fx, fy} + `computeArtRect`/`panPlacement`: UMA matemática para editor e PDF.
- `art-placement-editor.tsx`: canvas da faixa (mesma proporção da impressa), arrastar
  com pointer capture + conversão CSS px→px da faixa, zoom por roda (listener
  não-passivo) e slider 100–400%, botões Preencher/Enquadrar/Centralizar.
- `pdf.ts`: `exportTendaA4Pdf(pages[2])` — 2 páginas A4.
- `page.tsx`: card "Pé da tenda" (slider 45–80 mm, mostra a altura das faces), card
  "Ajuste da arte" por slot (reset ao trocar a arte), toggle de prévia
  folha/guia, seletor de ano 2026–2030 (título automático "Calendário AAAA"
  acompanha; botões Preencher/Conter globais só no formato 13 cartões).
- `dates.ts`: `holidaysForYear` com cache; `holidayOf`/`holidayLegend` por ano.

**Bugs pegos no self-check visual do PDF (unidades mm × px):** passei o pé em px (744)
onde o guia esperava mm → chips "vinco a −223,5 mm" e diagrama NaN (sumiu). Normalizado
em `composeTendaA4Pages` (footMm uma vez; px só na geometria). Depois o mesmo erro no
posicionamento da nota da aba (texto subiu para o vinco) → `drawFlapStrip` recebe
footPx (posição) e footMm (texto).

**E2E:** arrastar no editor falhava no teste por coordenadas fora do viewport —
`scroll_into_view_if_needed()` antes do bounding_box. 22 verificações verdes: pé
63→70 mm (faces 117→113,5), drag muda a prévia, zoom 120%, ano 2028, PDF de 2 páginas
A4 exatas, nuvem, e o fluxo completo dos 13 cartões.

## Task 31 — Tenda A4: sem marcas de dobra, sem página de instruções, feriados com quebra de linha

**Pedido do usuário:** (1) tirar as marcas de dobra das bordas; (2) eliminar a página
de instruções do PDF — a DMS já entrega as tendas dobradas aos clientes; (3) nomes de
feriados que não coubessem devem pular para a linha de baixo em vez de virar "…".

**Código:**
- `compose-tenda-a4.ts`: removidos `drawFoldTicks` (marcas tracejadas nas bordas nos
  vincos), `drawFoldChip` e `composeAssemblyPage` (a página 2 inteira — diagrama,
  chips, passos e zona de cola); `composeTendaA4Pages` → `composeTendaA4Sheet`
  (retorna 1 canvas); nota da aba sem "guia de montagem no verso". Legenda dos
  feriados do mini-mês: `wrapText` quebra em até 4 linhas (encolhe a fonte de 30s
  até 22s antes de ocupar mais linhas; com feriados reais bastam 2) — removido o
  `truncateToWidth` com reticências. A altura reservada `legendH` acompanha o nº de
  linhas e a grade de dias se ajusta.
- `pdf.ts`: `exportTendaA4Pdf(sheet)` — 1 página A4; `pages: 1`.
- `page.tsx`: removidos os estados `previewPage`/`previewAssembly` e o toggle
  "Folha impressa / Guia de montagem" da prévia; textos dos cards (Como imprimir,
  Pé da tenda, Gerar PDF) sem referência à página 2 — a posição dos vincos agora é
  só pelas medidas (faceMm e 2·faceMm da borda).
- E2E: teste do guia trocado por verificação de que o toggle saiu; PDF A4 = 1 página.

**Validação:** build + E2E 22 checks verde (1 página A4, 740 KB) e self-check visual:
bordas limpas, fevereiro com "09/02 Carnaval / 10/02 Quarta-feira de Cinzas" em 2
linhas e Novembro quebrando "…20/11 | Consciência Negra" — nome completo legível.

## Task 32 — Tenda A4: color picker da arte (paleta + conta-gotas + auto-extração)

**Contexto:** auditoria da spec consolidada do "Calendário tenda A4 único" contra o
código — 6 dos 7 itens já estavam no ar (Tasks 29–31: frente/verso arte+6 meses, pé
sem marcas, sem página de instruções, feriados com quebra de linha, editor de
posicionamento). O item sem cobertura era o color picker: existia só o input livre
de cor + botão "Extrair da arte" (cor dominante única).

**Implementação:**
- `compose.ts`: `extractArtPalette(art, count=6)` — amostra numa cópia reduzida
  (160 px, barato em artes de 300 DPI), agrupa por cubicelas de 32 tons com peso
  pela saturação (cores vivas sobem na fila) e mescla vizinhos (dist. Manhattan ≤ 60)
  até 6 cores distintas. `extractDominantColor` intocado (mesmo resultado do botão).
- `page.tsx`: no upload de arte nova no slot principal (frente/capa), a paleta é
  extraída e a cor dos textos é aplicada automaticamente — "arte nova, cor nova";
  paleta renderizada como swatches redondos no card Estilo (clique aplica ao texto,
  swatch ativo com anel); regra do documento no rodapé do bloco.
- `art-placement-editor.tsx`: botão "Conta-gotas" (ícone Pipette) — modo de
  amostragem com cursor cruzado; o clique lê o pixel DA FAIXA COMPOSTA (o recorte
  real que imprime, via getImageData com conversão CSS px → px da faixa) e aplica
  como cor dos textos; dica do editor troca no modo.

**Infra:** .next corrompido na reciclagem do sandbox dava "firebase/firestore has no
exports" no build — `rm -rf .next` resolveu (node_modules e lockfile estavam íntegros).
`3100` (log do dev server) saiu do git e entrou no .gitignore.

**E2E:** 28 verificações verdes (eram 22) — upload já aplica a cor extraída
(#1e8dd8), paleta com 6 swatches, clique na paleta aplica (#4fa8e4), conta-gotas
amostra o pixel exato da área lisa da capa (#1f78b4 vs RGB(31,120,180)), e todos os
checks anteriores (pé, drag, zoom, ano, PDF 1 página A4, 13 cartões) continuam verde.
Self-check visual do PDF: cor amostrada sai nos meses da frente — prévia = impresso.

## Task 33 — Tenda A4: largura da área da arte ajustável (45–100 mm)

**Pedido do usuário:** regular também a LARGURA do espaço que leva a arte — até aqui a
faixa era fixa em 760 px (≈ 64,5 mm) por constante.

**Código:**
- `compose-tenda-a4.ts`: `A4_ART_W_PX` (constante fixa) saiu; entraram `ART_W_MIN_MM/
  MAX_MM/DEFAULT_MM` (45 / 100 / 64,5) + `artWidthPx(mm)` — a MESMA conversão mm→px
  (300 DPI) alimenta editor e PDF. `composeTendaA4Leg` recebe `artW` (clip, scrim,
  título, ano e `monthsX0` derivam dele — os mini-meses ocupam o que sobra da face);
  `TendaA4Options` ganhou `artWidthMm`, normalizado em mm uma vez em
  `composeTendaA4Sheet` (mesma lição da Task 30: mm nos textos, px só na geometria).
  Placeholder "sem arte" agora em 2 linhas com fitFont — em faixa estreita o rótulo
  inteiro não caberia numa linha.
- `page.tsx`: estado `artWidthMm`; card "Largura da área da arte" (slider 45–100,
  passo 0,5, valor em mm com vírgula) entre "Pé da tenda" e "Como imprimir"; editor
  recebe `bandW={artW}` dinâmico (proporção do canvas acompanha na hora); nota de DPI
  usa a largura REAL escolhida (antes era 64,5 cravado).
- E2E: mapeamento do conta-gotas lê a largura real do canvas (evaluate) em vez do 760
  cravado; 5 checks novos — padrão 762 px, End→100 mm = 1181 px, prévia recompõe,
  Home→45 mm = 531 px e volta ao padrão por teclado (39× ArrowRight; evento `input`
  sintético via evaluate NÃO move o React 19 — value tracker engole). 32 verificações
  verdes (eram 28). Screenshots das extremidades: 100 mm mostra até o contorno da arte
  de teste (antes cortado) e 45 mm mantém título/ano legíveis com fitFont.

## Task 34 — Acesso ao Calendário sai do header e vai para a grade "Tipo de produto"

**Pedido do usuário:** mover o acesso à página de calendário do topo para a tela de
tipo de produto da home — formando um catálogo que cresce conforme novos produtos
ganham página própria.

**Código:**
- `constants.ts`: novo registro `PRODUCT_FLOWS` (id, productIds, name, description,
  href) — produto novo com fluxo próprio = uma entrada aqui, e a home se atualiza
  sozinha. `productIds` lista TODAS as variantes que o fluxo substitui (o self-check
  visual pegou o bug: comparando só o id, "calendario-tenda-a4" vazava na grade de
  imposição; o filtro antigo usava prefixo e pegava as duas).
- `upload-panel.tsx`: filtro da grade passa a consultar `PRODUCT_FLOWS` (comentário
  atualizado) e, abaixo dos produtos de imposição, tiles `<Link>` "Abrir fluxo →" com
  ícone grande (CalendarDays para o calendário, Wrench como fallback) e descrição —
  mesma linguagem visual dos tiles de produto.
- `page.tsx`: removidos os dois botões do header (desktop com texto e mobile só
  ícone) e os imports órfãos (Link, CalendarDays). O /calendario já tinha "Voltar ao
  início".
- E2E (scripts/e2e_calendario.py): 4 checks novos no início — header sem link
  /calendario, tile "Abrir fluxo" na grade, variante A4 fora da grade, e clique no
  tile navegando até /calendario. 35 verificações verdes (eram 32). A home nunca fica
  networkidle (contador da Nuvem mantém tráfego) — goto usa domcontentloaded; o tile é
  <a> real, não depende de hidratação.
- Descobertas operacionais: (1) processo nohup não sobrevive ao fim da chamada de
  shell neste sandbox — dev server para E2E precisa do run_in_background do tool (na
  3100 via npx direto; "npm run dev -- -p 3100" ignora a porta). (2) pkill com padrão
  entre colchetes não protege se OUTRO trecho do próprio comando contém o literal —
  o heredoc do worklog citava o comando do servidor e o shell se auto-matou; rodar
  pkill isolado em sua própria chamada.

## Task 35 — Cores separadas: nome dos meses e números dos dias

**Pedido do usuário:** hoje há uma cor única para os textos do calendário; ele quer
colorir o NOME dos meses e os NÚMEROS dos dias separadamente.

**Modelo (`compose.ts`):** `CalendarStyle` ganha `monthColor` (nome de cada mês e
ano do título "MES 2027") e `dayColor` (números da grade; domingos/feriados
continuam no `accentColor`). `textColor` vira "textos gerais": dias da semana,
título da capa e ano. O scrim da grade nos 13 cartões agora decide claro/escuro
pela cor dos números (o texto em massa ali); o scrim do título sobre a arte segue
a cor geral. Defaults = mesma tinta `#292524` nos três: nenhum visual muda sem o
usuário mudar.

**UI (`page.tsx`):** três campos de cor lado a lado no card Estilo (hint sob cada
um, campo ativo com anel) + registro `COLOR_FIELDS`. A paleta da arte e o
conta-gotas aplicam ao ÚLTIMO campo tocado (`colorTarget`); a extração da arte
(upload e botão "Extrair") pinta os três de uma vez — "arte nova, cor nova" como
antes, e o usuário afina um a um depois.

**E2E (46 checks, eram 35):** campos separados existem; upload pinta os 3; paleta
mira o campo focado (meses) sem alterar os gerais; e PIXELS no PDF gerado — nome
"Janeiro" em #ff0000 (555 px) e números em #0000ff (140 px), "sem cor antiga"
verificado por RAZÃO (padrão×20 < alvo) porque o undershoot do JPEG nas bordas
dos glifos produz uns 3 pixels escuros casuais.

**Descobertas operacionais:**
- `el.value = v` direto NÃO dispara onChange no React (value tracker deduplica);
  usar o setter nativo `HTMLInputElement.prototype.value` + eventos. Custou uma
  rodada de E2E com falsos negativos.
- `wait_for_url(..., networkidle)` no clique do tile era corrida (Firebase mantém
  tráfego) — trocado por domcontentloaded, igual ao goto da home.

## Task 36 — Ancoragem vertical da arte no Enquadrar (colar no topo/base)

**Pedido do usuário:** poder arrastar a arte para cima/baixo quando ENQUADRA,
para colar no topo ou embaixo do slot (arte paisagem/quadrada no slot alto
ficava sempre centrada, com branco dos dois lados).

**Modelo (`compose-tenda-a4.ts`):** no Enquadrar com folga vertical
(dh < faixa), `computeArtRect` agora ancora pelo fy: `dy = fy·(altura − dh)` —
0 cola no topo, 0,5 centra (comportamento de sempre, padrão intacto), 1 cola na
base. `panPlacement` aceita arraste VERTICAL na folga: `fy = (dy+ddy)/folga`
clampado 0–1 — arrastar até a borda cola a arte. Transbordo (Preencher/zoom)
segue a matemática de antes; cabeçalho do fy atualizado.

**UI (editor):** botões **Topo** e **Base** (pin-top/pin-base) aparecem só no
Enquadrar — colam num clique sem tocar no zoom; dica do editor explica o
arraste vertical. Mesma matemática do PDF (`computeArtRect`), então o encaixe
visto é o impresso.

**E2E (50 checks, eram 46):** botões visíveis no Enquadrar; arraste vertical
muda a prévia (antes travada no centro); Base cola (topo 0 px não-branco) e
Topo cola (base 0 px), amostrando faixas de 15% do canvas do editor.
`scripts/make_cal_artes.py` recriado e PERSISTIDO (as artes de teste viviam só
no /tmp e sumiram com o sandbox; quadradas 900×900 de propósito → ~620 px de
folga vertical na faixa 762×1382).

## Task 37 — Altura da sombra (scrim) ajustável na base da faixa

**Pedido do usuário:** poder regular a altura da sombra na base da área da arte
(atrás de "Calendário 2027" e do ano) — quando a arte tem dados importantes
embaixo, deixá-los 100% visíveis sem o véu por cima.

**Modelo (`compose-tenda-a4.ts`):** sombra em mm impressos — `SCRIM_MIN_MM 0 /
SCRIM_MAX_MM 40 / SCRIM_DEFAULT_MM 27` + `scrimHeightPx()` espelhando o padrão
do `artWidthPx` (Task 33). `TendaA4Options.scrimMm`; `composeTendaA4Leg` recebe
`scrimPx`. Rampa de gradiente e bloco sólido agora PROPORCIONAIS à sombra
(0.2/0.35/0.15·scrimH) — em 27 mm ≈ o visual de sempre (400·s px com o pé
padrão); em 0 mm nada é desenhado; teto de 85% da face evita sombra
degenerada. O véu continua branco (0.88) para textColor claro e escuro (0.72)
para textColor escuro, como antes.

**UI (page.tsx):** card "Altura da sombra" (slider 0–40 mm, passo 1, padrão
27) ao lado do card de largura da faixa; texto explica o trade-off — sem
sombra o título/ano perdem contraste, compensar pela cor dos textos gerais no
Estilo. Prévia e export passam `scrimMm`; deps do useEffect da prévia
atualizadas. Mesma matemática na prévia e no PDF (o visto é o impresso).

**E2E (54 checks, eram 50):** card presente no A4; sombra padrão altera o
brilho do pixel da base (com 237 → sem 110 — véu BRANCO neste teste, porque o
conta-gotas deixou o textColor azul-claro; a 1ª rodada falhou por assumir véu
escuro: comparação COM vs. SEM cobre os dois polaritys); sombra em 0 mm deixa
a arte 100% visível na prévia (brilho 110 = azul da arte); PDF rasterizado em
150 DPI com arte pura na base da faixa (brilho médio 110, sem véu). Artes de
teste recriadas pelo gerador persistido (o /tmp foi reciclado entre turnos).

## Task 38 — Rodapé da arte ocultável (título e ano sobre a faixa)

**Pedido do usuário:** poder ocultar o "2027" do rodapé da arte — alguns
clientes mandam arte já com esse texto impresso nela, e o texto do app por
cima duplica/estraga a arte.

**Modelo (`compose-tenda-a4.ts`):** `TendaA4Options.showTitle/showYear`
(padrão true); `composeTendaA4Leg` desenha título e ano condicionalmente.
AUTO-SKIP do scrim: sem título E sem ano, a sombra não é aplicada mesmo com
scrimMm > 0 — ela existe só para dar contraste aos textos, e a arte do cliente
sai 100% limpa (frente e verso). Posições dos textos inalteradas quando
presentes (título H−235s, ano H−60s).

**UI (page.tsx):** card renomeado para "Rodapé da arte" com dois switches
independentes ("Mostrar título" / "Mostrar ano", show-title-switch /
show-year-switch) + o slider de sombra; nota explica que sem os textos a
sombra não é aplicada. Estado na prévia e no export.

**E2E (59 checks, eram 54):** desligar o ano e o título recomponhem a prévia;
scrim 27 mm é IGNORADO sem os textos (brilho 110 = arte pura); no PDF
rasterizado as caixas do ano e do título não têm NENHUM glifo vermelho
(texto geral forçado para #ff0000 para ser detectável sobre a arte azul — o
#1f78b4 do conta-gotas é quase igual à arte e não se destacaria); base da
faixa com arte pura prova o auto-skip também no impresso.

## Task 39 — Formato "Parede A4": arte no topo + 12 meses na folha única (com Girar)

**Pedido do usuário:** poder criar no painel do calendário o calendário de
parede em folha A4 única — topo dedicado à arte, meses abaixo; personalizar a
arte e as cores de textos e números; ajustes na arte se precisar (posição,
tamanho, GIRAR etc.).

**Modelo (`compose-parede-a4.ts`, novo):** folha 2480 × 3508 (A4 300 DPI) com
banda de arte FULL-BLEED no topo — altura ajustável em mm (80–160, padrão 120)
— e os 12 meses abaixo em grade 4 × 3, reusando o `drawMiniMonth` da tenda
(agora exportado), com a escala das fontes proporcional à célula
(cellW/950 ≈ 0,58). RODAPÉ COMPARTILHADO: o bloco título/ano/scrim das
Tasks 37/38 virou `drawArtFooter` (tenda e parede nunca divergem); no parede
s = 0,9 (ano ≈ 16 mm, título ≈ 6,5 mm — o scrim padrão de 27 mm cobre os
dois; a arte é a protagonista e o rodapé é discreto/ocultável). A extração
não mudou um pixel da tenda: os 59 checks anteriores continuam verdes.

**GIRAR (novo, vale para tenda E parede):** `ArtPlacement.rot`
(0/90/180/270, sentido horário). `computeArtRect` troca os eixos em 90°/270°
— o enquadramento (cover/contain, zoom, fx/fy) roda sobre a CAIXA VISUAL,
girar não muda o fit; `drawArtRotated` desenha com rotação ao redor do centro
da caixa. Botão "Girar" no editor (ao lado de Preencher/Enquadrar).

**Produto/nuvem:** `calendario-parede-a4` em ProductId + PRODUCTS (210 × 297,
sem dobra/corte) e listado como variante do fluxo /calendario na home;
`exportParedeA4Pdf` (1 página, "imprimir só a frente").

**UI:** terceiro botão no card Formo ("Parede A4"); 1 slot ("Arte do topo");
editor com TODAS as ferramentas (arrastar, zoom, Enquadrar, Topo/Base,
conta-gotas, Girar); cards "Altura da área da arte" e "Rodapé da arte"; h1 e
subtítulo dinâmicos; Como imprimir sem dobra; upload por "Este painel"
substitui a arte do slot.

**E2E (78 checks, eram 59):** 19 novos — formato ativo, slot único, cards,
Girar visível, altura padrão 120 mm, ROTAÇÃO por pixel (amarelo (253,215,52)
→ vermelho (211,47,46) no topo da banda; no PDF, vermelho em cima E amarelo
embaixo = direção certa, não 180°), altura 160 mm recompõe, título religado
recompõe, filename `calendario-parede-a4-2027.pdf`, 1 página A4, nuvem
habilitada, Janeiro vermelho (237 px) + dias azuis (88 px) e grade 4 × 3
conferida célula a célula (12/12 nomes vermelhos). Gerador ganhou a arte de
teste `parede.jpg` (1200 × 900, vermelho à esquerda / amarelo à direita —
arte NÃO quadrada de propósito: na quadrada o giro seria invisível no cover).

## Task 40 — Parede A4 redesenhado: meses maiores e legíveis + arte quadrada DE LADO

**Pedido do usuário:** o parede estava muito simples e os textos de feriados
muito pequenos — dar um up; e preparar o formato para arte quadrada ficar em
um dos lados da folha.

**Meses redesenhados (`drawParedeMonth`, novo):** o parede NÃO usa mais o
`drawMiniMonth` da tenda — nela a legenda de feriados imprimia a ~1,4 mm
(≈ 4 pt) na grade 4 × 3, ilegível. Desenhador próprio com métricas derivadas
da LARGURA da célula (com tetos por altura): nome do mês até 62 px (~5 mm) com
RÉGUA DE DOIS TONS (segmento na cor de destaque + trilho neutro do mês),
cabeçalho D S T Q Q S S maior, dias até 54 px (3,7–4 mm no uso típico — eram
2,5 mm) e FERIADO com BOLA cheia na cor de destaque (número em contraste por
luminância) — domingo segue na cor de destaque. LEGENDA DE FERIADOS ~2× MAIOR
(33–38 px = 2,8–3,2 mm): data em NEGRITO + nome regular, quebra POR ENTRADA
inteira (a data nunca se separa do nome), separador " · " esmaecido; para
caber em 2 linhas a fonte encolhe até 72% antes de aceitar a 3ª. A tenda não
mudou um pixel (segue em drawMiniMonth): todos os checks dela seguem verdes.

**Layouts de lado:** `ParedeLayout` = topo | esquerda | direita. Arte
QUADRADA (razão 0,8–1,25) fica DE LADO ocupando a altura toda da folha e os
12 meses passam para a outra metade em grade 2 × 6 — cada mês fica ~25%
maior (célula ~658 × 534 vs 552 × 614 do topo). AUTO-DETECÇÃO no upload:
arte quadrada muda o layout para "esquerda" sozinho, com toast explicando e
sem sobrescrever escolha manual (só parte do topo). Card "Layout da folha"
com os 3 lados; slider de LARGURA da arte de lado (60–105 mm, padrão 85)
substitui o de altura quando o layout é lateral. A banda lateral reusa
computeArtRect/drawArtRotated/drawArtFooter (rodapé na base da faixa
vertical), com translate para a lateral direita — o editor vê a MESMA banda
que imprime. Nos meses, a ordem vira linha a linha: Jan–Fev / Mar–Abr / …

**E2E (97 checks, eram 78):** 19 novos — card de layout com 3 lados; arte
quadrada troca para a esquerda sozinha; slider de altura SOME e o de largura
aparece; prévia com verde na lateral esquerda e folgas da grade 2 × 6
brancas; largura 105 mm recompõe; lado DIREITO espelhado conferido por pixel
(folgas à esquerda + verde à direita); PDF de lado: arte verde na lateral
(23,163,74), brecha branca arte/meses, "Janeiro" vermelho na coluna direita
(794 px), BOLA do feriado 01/01 + domingos vermelhos (789 px), "Dezembro"
fechando a grade no canto inferior direito (1170 px), 1 página A4; voltar ao
topo restaura o slider de 120 mm. Gerador ganhou `quadrada.jpg` (1400 × 1400
verde com faixa escura na base — razão 1,0 dispara o auto-layout).

**Produto:** os 3 layouts saem no mesmo `calendario-parede-a4-AAAA.pdf`
(1 página A4, imprimir só a frente); subject do PDF agora diz "arte no topo
ou de lado". Build limpo (tsc + next build) e 97/97 checks verdes.

## Task 41 — Parede A4: arte quadrada no CANTO superior (esquerdo/direito) com bloco de cabeçalho

**Pedido do usuário:** "e se caso eu querer colocar a arte quadrada no topo
esquerdo ou topo direito?" — proposto mock (download/sugestao_arte_canto.png)
com arte no canto + título no canto oposto + meses 3 × 4; aprovado e
implementado.

**Novos layouts (`canto-esquerda` / `canto-direita`):** a arte QUADRADA ocupa
um CANTO SUPERIOR da folha (60–105 mm, o mesmo slider do layout de lado,
padrão 85 mm) e aparece INTEIRA — sem rodapé/scrim sobre ela (drawArtBand com
scrim 0 e textos desligados vira no-op). O canto OPOSTO vira um bloco de
cabeçalho (`drawParedeHeader`, novo): painel com tinta leve da cor dos meses
(alpha 0,055), ANO grande (até 406 px na largura típica) na cor de destaque,
a MESMA régua de dois tons dos meses e o título — controlado pelos toggles de
título/ano que já existiam; com os dois desligados o bloco nem é desenhado.
Os 12 meses descem para a grade 3 × 4 DE LARGURA TOTAL (célula ~753 × 552 px
na largura típica — tão alta quanto a do layout de lado e mais regular; em
105 mm ainda sobram 505 px de altura por mês). O editor de arte vê a banda
QUADRADA (S × S) que imprime; auto-detecção continua mandando arte quadrada
para "esquerda" (os cantos são escolha explícita). Seletor do card "Layout da
folha" agora tem 5 opções; card do slider muda para "Tamanho da arte do
canto"; no canto o card de rodapé vira "Ano e título" e o slider de sombra
some (não há onde aplicá-la); descrição da prévia descreve a composição.

**E2E (116 checks, eram 97):** 19 novos — 5 layouts no card; canto esquerdo
seleciona; sliders certo (altura some, tamanho aparece); card renomeado;
prévia com verde no canto (23,163,74), tint do bloco claro (255,241,241) e
folga da grade 3 × 4 branca; ano desligado recompõe o bloco; canto em 105 mm
recompõe; PDF do canto: 1 página A4, arte verde no canto, folga branca
arte/bloco, 39.692 px de glifos no bloco (ano+título), "Janeiro" vermelho
abrindo a grade (817 px), "Dezembro" fechando no canto inferior (1102 px);
canto DIREITO espelhado por pixel na prévia. Build limpo (tsc sem erros nos
arquivos do produto + eslint ok) e 116/116 checks verdes.

## Task 42 — Parede A4: cor própria para o ano + ARTE DO CABEÇALHO no lugar do ano/título

**Pedido do usuário:** no layout de canto, (1) teria como mudar a cor do ano?
e (2) teria como colocar outra arte quadrada no lugar do ano, se quiser?

**Cor do ano (Task 42):** `ParedeA4Options.yearColor` — o ANO do bloco de
cabeçalho usa a cor de destaque por padrão (Task 41) e agora aceita cor
própria: input "Cor do ano" no card "Ano e título" (só nos layouts de canto)
com botão "voltar à cor de destaque" para restaurar. O SEGMENTO da régua de
dois tons acompanha a cor do ano; o trilho neutro segue na cor dos meses.

**Arte do cabeçalho:** `ParedeA4Options.headerArt` + `headerPlacement` —
switch "Arte no lugar do ano e título" (mesmo card) transforma o bloco do
canto oposto num SEGUNDO espaço de arte quadrada, do mesmo tamanho da arte do
canto (S × S, cover com clipe ao bloco — zoom não invade os meses). O ano, a
régua e o título não são desenhados (nem o painel de tinta). Sem arte
enviada, o bloco volta a ano/título automaticamente (fallback). A seção
Artes ganha o slot 2 ("Arte do cabeçalho") com miniatura QUADRADA e o MESMO
editor de posicionamento (arraste/zoom/girar); upload no slot não rouba a
paleta nem dispara auto-layout (só o slot 0 faz isso). UX: ao ENTRAR no
formato parede, o slot 1 é limpo — arte herdada da tenda (verso) não aparece
de surpresa no cabeçalho.

**E2E (129 checks, eram 116):** 13 novos — campo "Cor do ano" presente; cor
própria (#ff9900) recompõe a prévia; botão de restauração aparece e restaura;
PDF: ano impresso em #ff9900 (24.571 px nos glifos); switch liga o 2º slot
("Artes (1/2)"); capa azul preenche (2/2); prévia com azul liso da capa no
bloco (31,120,180 no ponto ¼w/½h da arte); PDF com arte no cabeçalho: azul
no bloco (3.500 px) e ZERO px laranjas na caixa dos glifos do ano (a capa de
teste tem barra amarela ~(250,204,21) que cai na tolerância do laranja —
por isso a caixa é só dos glifos); desligar recompõe o bloco e Artes volta a
1/1. tsc/eslint limpos e conferência visual da folha (arte verde no canto +
capa azul no cabeçalho + 12 meses).

## Task 43 — Parede A4: ENVERGADURA — rodapé da arte em arco (referência açaíteria)

**Pedido do usuário:** mandou um calendário de parede de açaíteria (2027) com a
mesma estrutura da nossa (arte no topo + 12 meses) e pediu o "efeito curvado
no rodapé da arte" com regulagem de envergadura.

**Geometria:** a borda da arte que enfrenta os meses é uma quadratic Bézier
(`bandPath`) cujo PONTO MÉDIO desce exatamente a envergadura (controle a 2×) —
arco suave como na referência. `ParedeA4Options.curveMm` (0–30 mm, padrão
0 = borda reta) com `paredeCurvePx` (mesma conversão editor/PDF). Funciona nos
TRÊS layouts: topo (borda inferior), lado (borda INTERNA esquerda/direita) e
canto (base do quadrado).

**Dois detalhes que fizeram diferença:**
1. A caixa de encaixe da arte cresce NO SENTIDO DO ARCO (`extBox`) — sem isso,
   arte cujo cover preenche a caixa exata (quadrada no canto) deixava a
   barriga da curva BRANCA (topo/lado passaram por transbordar a banda por
   acaso). Na borda "left" o retângulo desloca `dx -= curvePx`.
2. A grade de meses desce junto (`gridY0`/`monthsX0/1` += curvePx) — a arte
   nunca invade os meses em nenhuma regulagem; o scrim do rodapé é recortado
   pelo mesmo caminho do arco (texto fica dentro por ficar acima da borda).

**UI:** card "Envergadura da curva no rodapé da arte" nos 5 layouts do parede,
slider 0–30 mm com "0 mm (borda reta)"; preview e PDF pela mesma composição.

**E2E (146 checks, eram 129):** 17 novos — slider presente e padrão 0; 20 mm
recompõem a prévia; arco desce no centro (ponto abaixo da borda reta vira
ARTE: amarelo 253,215,52 no topo; verde no lado; verde-escura no canto — a
quadrada de teste tem base (7,78,44), predicado ajustado para "esverdeado");
cantos/topo-base seguem retos (brancos); PDF do topo com curva: arco no centro,
cantos brancos e 'Janeiro' EMPURRADO pelo arco (480 px na caixa deslocada);
voltar a 0 mm restaura a borda reta nos três layouts. tsc/eslint limpos;
conferência visual: arco idêntico à referência. Amostra: download/amostra-envergadura.pdf.

## Task 44 — Parede A4: o ARCO ATENDE AS DUAS ARTES do canto

**Pergunta do usuário:** "se usar duas artes quadradas no topo, o arco atende
as duas artes?" — resposta era NÃO: o bloco de cabeçalho (Task 42) recortava a
2ª arte num retângulo reto e o painel tintado era fillRect reto.

**Implementação:** `drawParedeHeader` recebe `curvePx` e nos dois casos usa o
MESMO caminho de Bézier da arte do canto (edge "bottom", barriga para baixo):
(1) com arte do cabeçalho, clipe pelo arco + caixa estendida no sentido da
curva (`height: blockH + curvePx`) — a barriga nunca fica branca; (2) sem arte,
o painel 5,5% preenche o CAMINHO do arco (fill do path), então a base do painel
acompanha a curva e o ano/título (sempre acima da borda) nunca são cortados.
Com 0 mm o caminho é o próprio retângulo — comportamento idêntico ao anterior.

**Incidente / robustez:** o sandbox reciclou o /tmp e apagou as artes de teste;
`set_input_files([])` passa silencioso e o E2E falhou de forma confusa (paleta
vazia, travando em paleta.nth(1)). Confirmado com stash (falha idêntica sem o
diff) + guardas novas: o E2E agora falha rápido se /tmp/cal-artes estiver
vazio ("rode scripts/make_cal_artes.py antes").

**Lições de geometria no E2E:** o upload da CAPA (quadrada 900×900) dispara o
maybeSideLayout e RE-TROCA o layout para canto-esquerda mesmo vindo do canto-
direita — os pontos de checagem da 2ª arte/painel precisam do bloco À DIREITA
(centro x = 1744 @300, não 736). Confirmado por sondas de pixel (scripts/
probe_painel_arco.py, probe_painel_e2e.py): tinta presente até y ≈ 1185 com
15 mm (esperado 1181) e ano/título intactos.

**E2E 152 checks (eram 146):** capa azul (31,120,180) na barriga do bloco;
painel tintado (255,241,241) no arco com monthColor #ff0000 re-setado (o
upload da capa re-extrai a paleta — tinta quase branca sem isso); reset 0 mm
restaura a base reta. Amostra: download/amostra-duas-artes-arco.pdf (duas
artes com arcos simétricos, conferência visual OK). tsc/eslint limpos.
