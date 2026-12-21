#!/usr/bin/env python3
"""E2E do Calendário Tenda (Tasks 28–39): sobe /calendario local e valida os
três formatos.

Formato "Tenda A4 única" (padrão da página): 2 artes, auto-extração de cor no
upload (pinta meses, números e gerais) + paleta da arte e conta-gotas mirando o
último campo de cor tocado, cores separadas para meses/números verificadas em
PIXELS do PDF gerado, largura da faixa da arte e altura da sombra (0 = sem
sombra) ajustáveis, rodapé da arte (título e ano) ocultável para artes que já
trazem esses textos, seletor de ano, pé ajustável (aba de colagem), editor de
posicionamento da arte (arrastar + zoom + ancoragem vertical topo/base no
Enquadrar), prévia da folha (1 página, sem guia de montagem), PDF de 1 página
A4 e nuvem habilitada.
Formato "13 cartões": troca de formato, 13 artes, prévia capa/março, PDF de
13 páginas A4.
Formato "Parede A4" (Task 39): arte no topo + 12 meses em grade 4 × 3, 1 slot,
altura da arte ajustável, GIRAR 90° validado por pixel (vermelho/amarelo antes
e depois na prévia e no PDF rasterizado) e meses vermelhos/azuis no PDF.
Task 40: meses do parede redesenhados (legenda de feriados ~2× maior, feriado
com bola cheia, régua de dois tons) e layouts DE LADO para arte quadrada —
upload quadrado troca para "Arte à esquerda" sozinho, lado direito espelha,
slider de largura da faixa lateral e PDF próprio validado por pixel.
Task 41: arte quadrada no CANTO superior (esquerdo/direito) com bloco de
cabeçalho (ano + título) no canto oposto e meses em grade 3 × 4 de largura
total — pixels na prévia e no PDF dos dois cantos, toggles no bloco e slider
de tamanho da arte do canto.
Task 42: cor PRÓPRIA para o ano do bloco (input no card Ano e título, com
volta à cor de destaque) e ARTE DO CABEÇALHO — uma segunda arte quadrada
substitui o bloco de ano/título (2º slot na seção Artes, editor próprio,
PDF validado por pixel).
Task 43: ENVERGADURA da curva no rodapé da arte (referência açaíteria) —
slider 0–30 mm (0 = reto) em todos os layouts do parede; a borda que enfrenta
os meses desce em arco no centro (Bézier quadrática, ponto médio = envergadura)
e a grade desce junto — validado por pixel na prévia (topo/lado/canto) e no
PDF (topo, com 'Janeiro' empurrado pelo arco).
Task 44: o arco ATENDE AS DUAS ARTES do canto — o bloco de cabeçalho (2ª arte
ou painel tintado de ano/título) curva IGUAL à arte do canto (mesmo caminho de
Bézier, base do bloco acompanha; ano/título ficam dentro do arco) — validado
por pixel na prévia (capa azul e tinta na barriga do bloco, canto-direita).

Saídas: /tmp/render/cal-e2e-*.png (prévias), /tmp/cal-a4.pdf, /tmp/cal-teste.pdf,
/tmp/cal-parede.pdf e /tmp/cal-parede-lado.pdf.
"""

import glob
import os
import re
import subprocess
import sys

from PIL import Image
from pypdf import PdfReader
from playwright.sync_api import sync_playwright

BASE = os.environ.get("CAL_BASE", "http://localhost:3100")
ARTES = sorted(glob.glob("/tmp/cal-artes/*.jpg"))
if not ARTES:
    # O sandbox recicla /tmp: sem artes, set_input_files([]) passa silencioso e
    # o fluxo inteiro falha de forma confusa — falhe rápido com a causa.
    sys.exit("E2E sem artes de teste: rode scripts/make_cal_artes.py antes")
PDF_A4 = "/tmp/cal-a4.pdf"
PDF_13 = "/tmp/cal-teste.pdf"
PDF_PAREDE = "/tmp/cal-parede.pdf"
PDF_PAREDE_LADO = "/tmp/cal-parede-lado.pdf"
PDF_PAREDE_CANTO = "/tmp/cal-parede-canto.pdf"
PDF_PAREDE_CURVA = "/tmp/cal-parede-curva.pdf"
PDF_PAREDE_CANTO_ARTE = "/tmp/cal-parede-canto-arte.pdf"

falhas = []


def checar(cond, msg):
    print(("OK  — " if cond else "FALHOU — ") + msg)
    if not cond:
        falhas.append(msg)


def set_color_input(page, sel, hexv):
    """Escreve um input[type=color] via o setter NATIVO e dispara input/change.
    Atribuir el.value direto atualiza o value tracker do React e o onChange é
    deduplicado (não dispara) — o setter do protótipo contorna isso."""
    page.locator(sel).evaluate(
        "(el, v) => {"
        " const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;"
        " set.call(el, v);"
        " el.dispatchEvent(new Event('input', { bubbles: true }));"
        " el.dispatchEvent(new Event('change', { bubbles: true })); }",
        hexv,
    )


def conta_cor(png, box, alvo_hex, tol):
    """Quantos pixels de box (x0, y0, x1, y1) ficam a até `tol` por canal do hex."""
    alvo = tuple(int(alvo_hex[i:i + 2], 16) for i in (1, 3, 5))
    im = Image.open(png).convert("RGB").crop(box)
    return sum(1 for p in im.getdata() if all(abs(a - b) <= tol for a, b in zip(p, alvo)))


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    erros_console = []
    page.on("pageerror", lambda e: erros_console.append(str(e)))

    # ============ Navegação: acesso ao calendário pela grade "Tipo de produto" ============
    # A home mantém tráfego permanente (contador da Nuvem) — networkidle nunca dispara;
    # o tile é <a> real, então domcontentloaded basta.
    page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
    html_home = page.content().replace("<!-- -->", "")
    header = page.locator("header")
    checar(header.locator("a[href='/calendario']").count() == 0, "header da home NÃO tem mais botão do calendário")
    checar("Abrir fluxo" in html_home, "grade 'Tipo de produto' mostra o tile 'Abrir fluxo' do calendário")
    checar("Calendário Tenda A4" not in html_home, "variante A4 também sai da grade de imposição (ambas viram fluxo)")
    tile = page.locator("a[href='/calendario']").first
    tile.click()
    # networkidle aqui é corrida (listeners do Firebase mantêm tráfego) — o tile
    # é <a> real: domcontentloaded basta, igual ao goto da home.
    page.wait_for_url(f"{BASE}/calendario", wait_until="domcontentloaded")
    checar("Calendário de Mesa Tenda 2027" in page.content().replace("<!-- -->", ""), "tile da home leva à página /calendario")

    page.goto(f"{BASE}/calendario", wait_until="networkidle")
    # SSR insere <!-- --> entre nós de texto JSX; normaliza antes de buscar o título
    html = page.content().replace("<!-- -->", "")
    checar("Calendário de Mesa Tenda 2027" in html, "página /calendario carrega com o título")
    checar("Tenda A4 única" in html, "formato padrão é a Tenda A4 única")

    previa = page.locator("img[alt^='Prévia']")

    # ============ Formato 1: Tenda A4 única (pé + editor de arte) ============
    multi = page.locator("input[type=file][multiple]")
    multi.set_input_files(ARTES[:2])  # capa (azul) → frente; janeiro (vermelho) → verso
    page.wait_for_timeout(2500)
    checar(page.locator("img[alt='']").count() == 2, "2 slots de arte preenchidos no formato A4")

    page.get_by_role("button", name="Extrair da arte").click()
    page.wait_for_timeout(700)
    valor_cor = page.locator("#text-color").input_value()
    checar(valor_cor != "#292524", f"cor extraída da arte mudou o texto ({valor_cor})")

    # Color picker (Task 32): auto-extração no upload + paleta + conta-gotas
    cor_upload = page.locator("#text-color").input_value()
    checar(cor_upload != "#292524", f"upload já aplica a cor extraída da arte ({cor_upload})")
    txt_estilo = page.locator("main").inner_text()
    checar("Cor dos meses" in txt_estilo and "Cor dos números" in txt_estilo,
           "Estilo tem campos separados para meses e números (Task 35)")
    checar(page.locator("#month-color").input_value() == cor_upload,
           "upload aplica a cor extraída também aos meses")
    checar(page.locator("#day-color").input_value() == cor_upload,
           "upload aplica a cor extraída também aos números")
    paleta = page.locator("[data-testid='art-palette'] button")
    checar(paleta.count() >= 3, f"paleta da arte com 3+ swatches ({paleta.count()})")
    alvo = paleta.nth(1).get_attribute("data-color")
    paleta.nth(1).click()
    page.wait_for_timeout(400)
    checar(page.locator("#text-color").input_value() == alvo,
           f"clique na paleta aplica a cor ao texto ({alvo})")

    # Paleta mira o ÚLTIMO campo de cor tocado (Task 35): foca o campo dos meses
    alvo2 = None
    for i in range(paleta.count()):
        c = paleta.nth(i).get_attribute("data-color")
        if c and c != cor_upload and i != 1:
            alvo2 = (i, c)
            break
    page.locator("#month-color").focus()
    paleta.nth(alvo2[0]).click()
    page.wait_for_timeout(400)
    checar(page.locator("#month-color").input_value() == alvo2[1],
           f"paleta aplica ao campo em destaque: cor dos meses ({alvo2[1]})")
    checar(page.locator("#text-color").input_value() == alvo,
           "cor dos textos gerais intacta quando o alvo da paleta é outro campo")

    # Conta-gotas: ponto (100, meio) da faixa cai na área lisa da capa (azul 31,119,180)
    page.locator("#text-color").focus()  # conta-gotas volta a mirar os textos gerais
    page.get_by_role("button", name="Conta-gotas").click()
    page.wait_for_timeout(300)
    checar("amostrar a cor" in page.locator("main").inner_text(),
           "conta-gotas ativo mostra a dica de amostragem")
    faixa_pick = page.locator("canvas[data-testid='art-band-editor']")
    faixa_pick.scroll_into_view_if_needed()
    caixa_pick = faixa_pick.bounding_box()
    largura_faixa = faixa_pick.evaluate("c => c.width")
    px_css = caixa_pick["x"] + caixa_pick["width"] * (100 / largura_faixa)
    py_css = caixa_pick["y"] + caixa_pick["height"] / 2
    page.mouse.click(px_css, py_css)
    page.wait_for_timeout(500)
    cor_pick = page.locator("#text-color").input_value()
    checar(re.fullmatch(r"#[0-9a-f]{6}", cor_pick) is not None,
           f"conta-gotas aplica um hex válido ({cor_pick})")
    im = Image.open(ARTES[0]).convert("RGB")
    esperado = im.getpixel((im.width // 4, im.height // 2))
    got = tuple(int(cor_pick[i:i + 2], 16) for i in (1, 3, 5))
    checar(all(abs(a - b) <= 12 for a, b in zip(got, esperado)),
           f"conta-gotas pegou o pixel da área lisa ({cor_pick} vs RGB{esperado})")

    # Largura da área da arte (Task 33): slider em mm muda a faixa no editor e na prévia
    faixa_w = page.locator("canvas[data-testid='art-band-editor']")
    w_padrao = faixa_w.evaluate("c => c.width")
    checar(w_padrao == 762, f"faixa de arte padrão = 64,5 mm → 762 px (encontrada {w_padrao})")
    src_padrao = previa.get_attribute("src")
    page.locator("#art-width-range").focus()
    page.keyboard.press("End")  # → 100 mm
    page.wait_for_timeout(700)
    w_max = faixa_w.evaluate("c => c.width")
    checar(w_max == 1181, f"faixa em 100 mm → 1181 px (encontrada {w_max})")
    checar(previa.get_attribute("src") != src_padrao,
           "mudar a largura da arte recompõe a prévia")
    previa.screenshot(path="/tmp/render/cal-e2e-faixa-100mm.png")
    page.keyboard.press("Home")  # → 45 mm
    page.wait_for_timeout(700)
    w_min = faixa_w.evaluate("c => c.width")
    checar(w_min == 531, f"faixa em 45 mm → 531 px (encontrada {w_min})")
    previa.screenshot(path="/tmp/render/cal-e2e-faixa-45mm.png")
    for _ in range(39):  # 45 + 39 × 0,5 = 64,5 mm — de volta ao padrão
        page.keyboard.press("ArrowRight")
    page.wait_for_timeout(700)
    checar(faixa_w.evaluate("c => c.width") == 762, "faixa de volta ao padrão de 64,5 mm")

    # Seletor de ano: 2028 atualiza o título automático da capa; volta para 2027
    page.locator("#cal-year").select_option("2028")
    page.wait_for_timeout(400)
    checar(page.locator("#cover-title").input_value() == "Calendário 2028",
           "seletor de ano atualiza o título automático da capa")
    page.locator("#cal-year").select_option("2027")
    page.wait_for_timeout(400)

    # Pé ajustável: padrão 63 mm (faces de 117 mm) → 70 mm (faces de 113,5 mm)
    corpo = page.locator("main").inner_text()
    checar("117 mm de altura" in corpo, "pé padrão de 63 mm → faces de 117 mm")
    page.locator("#foot-range").focus()
    for _ in range(7):
        page.keyboard.press("ArrowRight")
    page.wait_for_timeout(400)
    checar("113,5 mm de altura" in page.locator("main").inner_text(),
           "pé em 70 mm → faces de 113,5 mm")
    for _ in range(7):
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(400)

    # Editor de posicionamento: arrastar muda a prévia; zoom pelo slider
    editor = page.locator("canvas[data-testid='art-band-editor']")
    checar(editor.is_visible(), "editor da arte visível no formato A4")
    page.wait_for_timeout(800)
    src0 = previa.get_attribute("src")
    editor.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    caixa = editor.bounding_box()
    cx, cy = caixa["x"] + caixa["width"] / 2, caixa["y"] + caixa["height"] / 2
    page.mouse.move(cx, cy)
    page.mouse.down()
    page.mouse.move(cx + 70, cy, steps=6)
    page.mouse.up()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src0, "arrastar a arte reposiciona o recorte na prévia")
    page.locator("[data-testid='art-zoom']").focus()
    for _ in range(10):
        page.keyboard.press("ArrowRight")
    page.wait_for_timeout(500)
    checar("120%" in page.locator("main").inner_text(), "zoom da arte em 120% pelo slider")
    page.get_by_role("button", name="Centralizar").click()
    page.wait_for_timeout(800)

    # Encaixe vertical no Enquadrar (Task 36): a arte quadrada de teste deixa
    # ~620 px de folga na faixa 762×1382 — arraste vertical muda a âncora e os
    # botões Topo/Base colam a arte nas bordas. Amostragem direta do canvas do
    # editor: a MESMA matemática do PDF (computeArtRect).
    page.get_by_role("button", name="Enquadrar").click()
    page.wait_for_timeout(700)
    checar(page.locator("[data-testid='pin-top']").is_visible()
           and page.locator("[data-testid='pin-base']").is_visible(),
           "Enquadrar mostra os botões Topo e Base")

    def faixa_nao_branco(fa, fb):
        return editor.evaluate(
            "(el, [a, b]) => { const ctx = el.getContext('2d');"
            " const y0 = Math.round(el.height * a), hh = Math.round(el.height * (b - a));"
            " const d = ctx.getImageData(0, y0, el.width, hh).data;"
            " let n = 0; for (let i = 0; i < d.length; i += 4) {"
            "  if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) n++; } return n; }",
            [fa, fb],
        )

    src_contain = previa.get_attribute("src")
    caixa_v = editor.bounding_box()
    vx = caixa_v["x"] + caixa_v["width"] / 2
    vy = caixa_v["y"] + caixa_v["height"] / 2
    page.mouse.move(vx, vy)
    page.mouse.down()
    page.mouse.move(vx, vy + 60, steps=6)
    page.mouse.up()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_contain,
           "arraste VERTICAL no Enquadrar reposiciona a arte (antes ficava travada no centro)")
    page.locator("[data-testid='pin-base']").click()
    page.wait_for_timeout(700)
    checar(faixa_nao_branco(0.0, 0.15) == 0 and faixa_nao_branco(0.85, 1.0) > 100,
           f"botão Base cola a arte na base (topo branco: {faixa_nao_branco(0.0, 0.15)} px não-brancos)")
    page.locator("[data-testid='pin-top']").click()
    page.wait_for_timeout(700)
    checar(faixa_nao_branco(0.0, 0.15) > 100 and faixa_nao_branco(0.85, 1.0) == 0,
           f"botão Topo cola a arte no topo (base branca: {faixa_nao_branco(0.85, 1.0)} px não-brancos)")

    # Sombra ajustável na base da faixa (Task 37): o padrão cobre a base da
    # arte atrás do título/ano; em 0 mm some. Medição por PIXEL na prévia
    # (canto inferior esquerdo da frente, fora do texto "2027") e no PDF
    # rasterizado mais abaixo. A comparação é COM vs. SEM sombra — o véu pode
    # ser escuro (textColor escuro) ou branco (textColor claro, p.ex. o azul
    # do conta-gotas neste teste). Volta para Preencher para o ponto amostrado
    # ser sempre arte (em cover a faixa fica 100% coberta).
    page.get_by_role("button", name="Preencher").click()
    page.wait_for_timeout(900)

    def previa_brilho(fx, fy):
        return previa.evaluate(
            "(el, [fx, fy]) => { const c = document.createElement('canvas');"
            " c.width = el.naturalWidth; c.height = el.naturalHeight;"
            " const ctx = c.getContext('2d'); ctx.drawImage(el, 0, 0);"
            " const d = ctx.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data;"
            " return (d[0] + d[1] + d[2]) / 3; }",
            [fx, fy],
        )

    checar("Rodapé da arte" in page.locator("main").inner_text(),
           "card 'Rodapé da arte' (sombra + título/ano) presente no formato A4")
    brilho_sombra = previa_brilho(0.035, 0.782)
    page.locator("#scrim-range").focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(900)
    brilho_limpo = previa_brilho(0.035, 0.782)
    checar(abs(brilho_sombra - brilho_limpo) > 60,
           f"sombra padrão (27 mm) altera a base da arte na prévia (com {brilho_sombra:.0f} → sem {brilho_limpo:.0f})")
    checar(brilho_limpo > 85,
           f"sombra em 0 mm: arte 100% visível na base da prévia (brilho {brilho_limpo:.0f})")

    # Rodapé ocultável (Task 38): cliente manda arte com título/ano já
    # impressos — desliga os textos; sem AMBOS, o scrim é IGNORADO mesmo com
    # sombra > 0. O texto geral vai para vermelho para os glifos serem
    # detectáveis sobre a arte azul no PDF rasterizado (o #1f78b4 do
    # conta-gotas é quase igual à arte e não se destacaria).
    set_color_input(page, "#text-color", "#ff0000")
    page.wait_for_timeout(700)
    src_ano_on = previa.get_attribute("src")
    page.locator("[data-testid='show-year-switch']").click()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_ano_on,
           "desligar o ano recomponhe a prévia (ano ocultado)")
    src_tit_on = previa.get_attribute("src")
    page.locator("[data-testid='show-title-switch']").click()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_tit_on,
           "desligar o título recomponhe a prévia (título ocultado)")
    page.locator("#scrim-range").focus()
    for _ in range(27):
        page.keyboard.press("ArrowRight")
    page.wait_for_timeout(900)
    brilho_rodape = previa_brilho(0.035, 0.782)
    checar(brilho_rodape > 85,
           f"scrim 27 mm é ignorado sem título e ano (brilho {brilho_rodape:.0f})")

    # Cores separadas (Task 35): meses vermelho e números azul — validadas em
    # PIXELS do PDF gerado mais abaixo (prévia = impresso).
    set_color_input(page, "#month-color", "#ff0000")
    set_color_input(page, "#day-color", "#0000ff")
    page.wait_for_timeout(700)

    previa.screenshot(path="/tmp/render/cal-e2e-a4-folha.png")

    # Sem página de instruções: o toggle do guia foi removido (PDF de 1 página)
    checar(page.get_by_role("button", name="Guia de montagem (verso)").count() == 0,
           "toggle do guia de montagem removido (PDF de 1 página)")

    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_A4)
    tam = os.path.getsize(PDF_A4)
    checar(tam > 300_000, f"PDF A4 baixado com tamanho plausível ({tam // 1024} KB)")
    r = PdfReader(PDF_A4)
    checar(len(r.pages) == 1, f"1 página no PDF do formato A4 (encontradas: {len(r.pages)})")
    box = r.pages[0].mediabox
    checar(abs(float(box.width) - 595.28) < 1 and abs(float(box.height) - 841.89) < 1,
           f"página A4 em pontos ({float(box.width):.1f} × {float(box.height):.1f})")
    checar(page.get_by_role("button", name="Enviar para a nuvem").is_enabled(),
           "envio à nuvem habilitado após gerar o PDF (A4)")

    # Pixels no PDF (Task 35): nome "Janeiro" em vermelho (#ff0000) e os números
    # da grade em azul (#0000ff). O "sem cor antiga" é por RAZÃO, não zero: o
    # undershoot do JPEG nas bordas dos glifos produz alguns pixels escuros
    # casuais (3 aqui) — num build quebrado a cor antiga dominaria a região.
    subprocess.run(["pdftoppm", "-r", "150", "-jpeg", "-jpegopt", "quality=95",
                    PDF_A4, "/tmp/render/cal-cor"], check=True)
    pag = "/tmp/render/cal-cor-1.jpg"
    nome_box = (412, 726, 523, 751)   # "Janeiro" do 1º mini-mês da frente
    dias_box = (413, 776, 786, 836)   # grade de números do mesmo mini-mês
    nome_verm = conta_cor(pag, nome_box, "#ff0000", 70)
    nome_pad = conta_cor(pag, nome_box, "#292524", 60)
    dias_azul = conta_cor(pag, dias_box, "#0000ff", 70)
    dias_pad = conta_cor(pag, dias_box, "#292524", 60)
    checar(nome_verm > 15, f"PDF: nome do mês na cor dos meses (vermelho, {nome_verm} px)")
    checar(nome_pad * 20 < nome_verm,
           f"PDF: nome do mês sem traço da cor antiga (padrão {nome_pad} × vermelho {nome_verm})")
    checar(dias_azul > 15, f"PDF: números dos dias na cor dos números (azul, {dias_azul} px)")
    checar(dias_pad * 20 < dias_azul,
           f"PDF: números sem traço da cor antiga (padrão {dias_pad} × azul {dias_azul})")

    # Base da faixa sem véu (Tasks 37/38): y ≈ 2764/3508 @300 DPI → 1382 @150.
    # Aqui a sombra está em 27 mm mas o rodapé está oculto — arte pura prova o
    # auto-skip do scrim também no PDF.
    with Image.open(pag) as imp:
        reg = imp.crop((44, 1356, 60, 1372)).convert("RGB")
        vals = list(reg.getdata())
        brilho = sum(sum(v) for v in vals) / (len(vals) * 3)
    checar(brilho > 85,
           f"PDF: base da faixa com arte pura, sem véu do scrim (brilho médio {brilho:.0f})")

    # Rodapé oculto no PDF (Task 38): as caixas do título e do ano, sobre a
    # faixa da frente, não podem ter NENHUM glifo vermelho — o texto não é
    # desenhado e a arte do cliente sai limpa.
    ano_box = (75, 1299, 306, 1362)    # "2027" grande da frente @150 DPI
    tit_box = (48, 1258, 330, 1302)    # "Calendário 2027" da frente @150 DPI
    ano_verm = conta_cor(pag, ano_box, "#ff0000", 70)
    tit_verm = conta_cor(pag, tit_box, "#ff0000", 70)
    checar(ano_verm == 0,
           f"PDF: ano oculto — nenhum glifo do ano sobre a arte ({ano_verm} px vermelhos)")
    checar(tit_verm == 0,
           f"PDF: título oculto — nenhum glifo do título sobre a arte ({tit_verm} px vermelhos)")

    # ============ Formato 2: 13 cartões (capa + 12 meses) ============
    page.get_by_role("button", name="13 cartões").click()
    page.wait_for_timeout(600)
    # Slots 0 e 1 já têm arte do teste anterior; o multi-upload preenche os 11 restantes
    multi.set_input_files(ARTES)
    page.wait_for_timeout(2500)
    thumbs = page.locator("img[alt='']").count()
    checar(thumbs == 13, f"13 miniaturas preenchidas (encontradas: {thumbs})")

    checar(previa.count() == 1, "prévia presente")
    previa.screenshot(path="/tmp/render/cal-e2e-capa.png")

    page.locator("button[aria-label^='Painel Março']").click()
    page.wait_for_timeout(900)
    previa.screenshot(path="/tmp/render/cal-e2e-marco.png")
    nota = page.locator("main").inner_text()
    checar("DPI" in nota, "nota de DPI visível")

    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_13)
    tam = os.path.getsize(PDF_13)
    checar(tam > 500_000, f"PDF baixado com tamanho plausível ({tam // 1024} KB)")
    r = PdfReader(PDF_13)
    checar(len(r.pages) == 13, f"13 páginas no PDF (encontradas: {len(r.pages)})")
    box = r.pages[0].mediabox
    checar(abs(float(box.width) - 595.28) < 1 and abs(float(box.height) - 841.89) < 1,
           f"página A4 em pontos ({float(box.width):.1f} × {float(box.height):.1f})")

    # ============ Formato 3: Parede A4 (arte no topo + 12 meses — Task 39) ============
    page.get_by_role("button", name="Parede A4").click()
    page.wait_for_timeout(900)
    html = page.content().replace("<!-- -->", "")
    checar("Calendário de Parede 2027" in html, "formato Parede A4 ativo (título muda para Parede)")
    txt = page.locator("main").inner_text()
    checar("Arte do topo" in txt, "parede tem 1 slot: 'Arte do topo'")
    checar("Altura da área da arte" in txt and "Rodapé da arte" in txt,
           "cards de altura da arte e rodapé presentes no parede")

    # A arte retangular vermelho/amarela SUBSTITUI a capa no slot 0 ("Este painel"):
    # o multi-upload pularia o slot já preenchido.
    single = page.locator("input[type=file]:not([multiple])")
    single.set_input_files("/tmp/cal-artes/parede.jpg")
    page.wait_for_timeout(2500)
    checar("Artes (1/1)" in page.locator("main").inner_text(), "1 de 1 arte preenchida no parede")

    checar(page.locator("[data-testid='rotate-art']").is_visible(), "editor com botão Girar visível")
    checar(page.locator("#art-height-range").input_value() == "120", "altura da arte padrão = 120 mm")

    def previa_rgb(fx, fy):
        return previa.evaluate(
            "(el, [fx, fy]) => { const c = document.createElement('canvas');"
            " c.width = el.naturalWidth; c.height = el.naturalHeight;"
            " const ctx = c.getContext('2d'); ctx.drawImage(el, 0, 0);"
            " const d = ctx.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data;"
            " return [d[0], d[1], d[2]]; }",
            [fx, fy],
        )

    # Girar 90° (Task 39): na arte vermelho|amarelo, a metade esquerda (vermelha)
    # vira o TOPO da banda — um pixel decisivo muda de amarelo para vermelho.
    px_antes = previa_rgb(0.6, 0.10)
    checar(px_antes[0] > 180 and px_antes[1] > 150 and px_antes[2] < 140,
           f"antes de girar: amarelo no topo da arte {tuple(px_antes)}")
    page.locator("[data-testid='rotate-art']").click()
    page.wait_for_timeout(1000)
    px_depois = previa_rgb(0.6, 0.10)
    checar(px_depois[0] > 150 and px_depois[1] < 110 and px_depois[2] < 110,
           f"girar 90° leva o vermelho ao topo da arte {tuple(px_depois)}")

    # Altura da arte ajustável: 160 mm recompõe a folha (depois volta a 120 mm
    # para as coordenadas fixas do PDF abaixo baterem).
    src_padrao = previa.get_attribute("src")
    page.locator("#art-height-range").focus()
    page.keyboard.press("End")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_padrao, "altura em 160 mm recompõe a prévia")
    for _ in range(40):
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)

    # Cores re-aplicadas (o upload extraiu as da arte nova) + rodapé religado
    # (o bloco da Task 38 desligou título/ano no formato A4).
    set_color_input(page, "#month-color", "#ff0000")
    set_color_input(page, "#day-color", "#0000ff")
    page.wait_for_timeout(700)
    src_rodape_off = previa.get_attribute("src")
    page.locator("[data-testid='show-title-switch']").click()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_rodape_off, "religar o título recompõe a prévia (parede)")
    page.locator("[data-testid='show-year-switch']").click()
    page.wait_for_timeout(1200)
    previa.screenshot(path="/tmp/render/cal-e2e-parede.png")

    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_PAREDE)
    checar(dl.value.suggested_filename == "calendario-parede-a4-2027.pdf",
           f"arquivo baixado com nome do produto ({dl.value.suggested_filename})")
    tam = os.path.getsize(PDF_PAREDE)
    checar(tam > 300_000, f"PDF parede com tamanho plausível ({tam // 1024} KB)")
    r = PdfReader(PDF_PAREDE)
    checar(len(r.pages) == 1, f"1 página no PDF do parede (encontradas: {len(r.pages)})")
    box = r.pages[0].mediabox
    checar(abs(float(box.width) - 595.28) < 1 and abs(float(box.height) - 841.89) < 1,
           f"página A4 em pontos ({float(box.width):.1f} × {float(box.height):.1f})")
    checar(page.get_by_role("button", name="Enviar para a nuvem").is_enabled(),
           "envio à nuvem habilitado após gerar o PDF (parede)")

    # Pixels no PDF do parede: "Janeiro" vermelho + grade azul no 1º mês, e a
    # arte GIRADA no topo (vermelho em cima, amarelo embaixo — direção certa).
    # Arte padrão de 120 mm → grade a partir de y ≈ 1487 @300 DPI = 743 @150.
    subprocess.run(["pdftoppm", "-r", "150", "-jpeg", "-jpegopt", "quality=95",
                    PDF_PAREDE, "/tmp/render/cal-par"], check=True)
    pag = "/tmp/render/cal-par-1.jpg"
    nome_box = (32, 745, 180, 772)   # "Janeiro" do 1º mês do parede @150 DPI
    dias_box = (32, 782, 306, 1030)  # grade de números do mesmo mês
    nome_verm = conta_cor(pag, nome_box, "#ff0000", 70)
    dias_azul = conta_cor(pag, dias_box, "#0000ff", 70)
    checar(nome_verm > 15, f"PDF parede: nome do mês vermelho ({nome_verm} px)")
    checar(dias_azul > 15, f"PDF parede: números dos dias azuis ({dias_azul} px)")
    im = Image.open(pag).convert("RGB")
    topo = im.getpixel((744, 175))    # topo da banda, fora do scrim do rodapé
    base = im.getpixel((992, 500))   # base da banda, à direita do ano e fora do scrim
    checar(topo[0] > 150 and topo[1] < 110 and topo[2] < 110,
           f"PDF parede: arte girada — vermelho no TOPO da banda {topo}")
    checar(base[0] > 180 and base[1] > 150 and base[2] < 140,
           f"PDF parede: arte girada — amarelo na parte de baixo {base}")

    # ============ Task 43: ENVERGADURA — rodapé da arte em arco ==============
    checar(page.locator("#curve-range").count() == 1
           and page.locator("#curve-range").input_value() == "0",
           "slider 'Envergadura da curva' presente e padrão 0 mm (borda reta)")
    src_reto = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("End")
    for _ in range(10):  # 30 − 10 = 20 mm
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_reto, "envergadura 20 mm recompõe a prévia (topo)")

    # O arco desce no CENTRO: ponto no meio, abaixo da borda reta (arte em
    # 0.4040 da folha) mas acima do arco com 20 mm (0.4712) — vira arte
    # (vermelho/amarelo girado, nunca branco); junto ao canto o arco quase
    # não desce — segue branco.
    px_arco = previa_rgb(0.5, 0.44)
    checar(sum(px_arco) < 690, f"arco desce no centro: arte abaixo da borda reta {tuple(px_arco)}")
    px_canto_arco = previa_rgb(0.02, 0.44)
    checar(sum(px_canto_arco) > 700, f"junto ao canto o rodapé segue reto (branco) {tuple(px_canto_arco)}")

    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_PAREDE_CURVA)
    r = PdfReader(PDF_PAREDE_CURVA)
    checar(len(r.pages) == 1, f"1 página no PDF do parede com curva (encontradas: {len(r.pages)})")
    subprocess.run(["pdftoppm", "-r", "150", "-jpeg", "-jpegopt", "quality=95",
                    PDF_PAREDE_CURVA, "/tmp/render/cal-curva"], check=True)
    pag = "/tmp/render/cal-curva-1.jpg"
    im = Image.open(pag).convert("RGB")
    arco_meio = im.getpixel((620, 772))   # centro: abaixo da borda reta (709) e acima do arco (827)
    arco_canto = im.getpixel((25, 772))   # canto esquerdo: fora do arco
    checar(sum(arco_meio) < 690, f"PDF curva: arco desce no centro {arco_meio}")
    checar(sum(arco_canto) > 700, f"PDF curva: cantos seguem retos (brancos) {arco_canto}")
    jane_curva = conta_cor(pag, (32, 860, 180, 890), "#ff0000", 70)
    checar(jane_curva > 15, f"PDF curva: 'Janeiro' desce junto com o arco ({jane_curva} px)")

    src_20 = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(900)
    checar(page.locator("#curve-range").input_value() == "0"
           and previa.get_attribute("src") != src_20,
           "voltar a 0 mm restaura a borda reta")

    # ============ Task 40: meses maiores + layouts de lado (arte quadrada) ====
    txt = page.locator("main").inner_text()
    checar("Layout da folha" in txt and "Arte à esquerda" in txt and "Arte à direita" in txt,
           "card 'Layout da folha' com os 3 lados (Task 40)")
    checar(page.locator("[data-testid='layout-topo']").get_attribute("aria-pressed") == "true",
           "layout padrão do parede é 'Arte no topo'")

    # Arte QUADRADA (1400×1400, verde): o upload troca o layout sozinho — os
    # 12 meses passam para a grade 2 × 6 na metade direita.
    single.set_input_files("/tmp/cal-artes/quadrada.jpg")
    page.wait_for_timeout(2500)
    checar(page.locator("[data-testid='layout-esquerda']").get_attribute("aria-pressed") == "true",
           "arte quadrada muda o layout para 'Arte à esquerda' automaticamente")
    checar(page.locator("#art-height-range").count() == 0, "slider de altura some no layout de lado")
    checar(page.locator("#art-side-width-range").count() == 1,
           "slider de LARGURA da arte aparece no layout de lado")

    # Prévia: verde (arte) na lateral esquerda; cruz das folgas da grade 2 × 6 branca.
    px_esq = previa_rgb(0.16, 0.5)
    checar(px_esq[0] < 130 and px_esq[1] > 90 and px_esq[2] < 140,
           f"arte quadrada ocupa a lateral esquerda da prévia {tuple(px_esq)}")
    px_dir = previa_rgb(0.70, 0.177)
    checar(sum(px_dir) > 600, f"área dos meses à direita, branca nas folgas {tuple(px_dir)}")

    # Curva no layout de LADO (Task 43): a borda INTERNA da faixa avança sobre
    # os meses no meio da altura; em cima e embaixo segue reta.
    src_lado_reto = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("End")
    for _ in range(10):
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_lado_reto, "envergadura 20 mm recompõe a prévia (lado)")
    px_arco_lado = previa_rgb(0.48, 0.5)
    checar(px_arco_lado[0] < 130 and px_arco_lado[1] > 90 and px_arco_lado[2] < 140,
           f"arco lateral: arte avança sobre os meses no meio da folha {tuple(px_arco_lado)}")
    px_reto_lado = previa_rgb(0.48, 0.02)
    checar(sum(px_reto_lado) > 700, f"arco lateral: topo e base seguem retos {tuple(px_reto_lado)}")
    src_lado_20 = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(900)
    checar(page.locator("#curve-range").input_value() == "0"
           and previa.get_attribute("src") != src_lado_20,
           "voltar a 0 mm restaura a lateral reta")

    # Cores de teste de novo (o upload da quadrada re-extraiu as cores da arte).
    set_color_input(page, "#month-color", "#ff0000")
    set_color_input(page, "#day-color", "#0000ff")
    page.wait_for_timeout(700)

    # Largura da arte de lado ajustável: 105 mm recompõe; de volta ao padrão 85.
    src_w0 = previa.get_attribute("src")
    page.locator("#art-side-width-range").focus()
    page.keyboard.press("End")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_w0, "largura em 105 mm recompõe a prévia (lado)")
    for _ in range(20):  # 105 − 20 × 1 = 85 mm
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)

    # Direita: espelha a folha — meses à esquerda, arte verde à direita.
    page.locator("[data-testid='layout-direita']").click()
    page.wait_for_timeout(900)
    checar(page.locator("[data-testid='layout-direita']").get_attribute("aria-pressed") == "true",
           "botão 'Arte à direita' seleciona o layout espelhado")
    px_inv = previa_rgb(0.298, 0.177)
    px_art = previa_rgb(0.84, 0.5)
    checar(sum(px_inv) > 600, f"meses agora à esquerda (folgas brancas) {tuple(px_inv)}")
    checar(px_art[0] < 130 and px_art[1] > 90 and px_art[2] < 140,
           f"arte agora na lateral direita {tuple(px_art)}")

    # PDF do layout de lado (de volta à esquerda): arte verde à esquerda +
    # meses à direita com 'Janeiro' vermelho, BOLA do feriado 01/01 e
    # 'Dezembro' fechando a grade 2 × 6 no canto inferior direito.
    page.locator("[data-testid='layout-esquerda']").click()
    page.wait_for_timeout(900)
    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_PAREDE_LADO)
    r = PdfReader(PDF_PAREDE_LADO)
    checar(len(r.pages) == 1, f"1 página no PDF do parede de lado (encontradas: {len(r.pages)})")
    box = r.pages[0].mediabox
    checar(abs(float(box.width) - 595.28) < 1 and abs(float(box.height) - 841.89) < 1,
           f"página A4 em pontos no PDF de lado ({float(box.width):.1f} × {float(box.height):.1f})")
    subprocess.run(["pdftoppm", "-r", "150", "-jpeg", "-jpegopt", "quality=95",
                    PDF_PAREDE_LADO, "/tmp/render/cal-lado"], check=True)
    pag = "/tmp/render/cal-lado-1.jpg"
    im = Image.open(pag).convert("RGB")
    arte_px = im.getpixel((125, 875))   # lateral esquerda = arte (85 mm ≈ 502 px @150 DPI)
    brecha = im.getpixel((513, 875))    # entre o fim da arte (502) e os meses (530): branco
    checar(arte_px[0] < 130 and arte_px[1] > 90 and arte_px[2] < 140,
           f"PDF lado: arte verde ocupa a lateral esquerda {arte_px}")
    checar(sum(brecha) > 700, f"PDF lado: brecha branca entre a arte e os meses {brecha}")
    jane_box = (528, 36, 700, 80)       # "Janeiro" do 1º mês (meses começam ≈ x 530 @150)
    jane_verm = conta_cor(pag, jane_box, "#ff0000", 70)
    checar(jane_verm > 15, f"PDF lado: 'Janeiro' vermelho na coluna da direita ({jane_verm} px)")
    grade_box = (528, 90, 1010, 300)    # grade de janeiro: dias azuis + bolas/domingos vermelhos
    bola_verm = conta_cor(pag, grade_box, "#ff0000", 70)
    checar(bola_verm > 300, f"PDF lado: feriado 01/01 com bola cheia + domingos vermelhos ({bola_verm} px)")
    dez_box = (860, 1435, 1180, 1495)   # "Dezembro" na 6ª linha, 2ª coluna da grade 2 × 6
    dez_verm = conta_cor(pag, dez_box, "#ff0000", 70)
    checar(dez_verm > 15, f"PDF lado: 'Dezembro' fecha a grade 2 × 6 no canto inferior ({dez_verm} px)")

    # ============ Task 41: arte quadrada no CANTO superior (esq/dir) =========
    txt = page.locator("main").inner_text()
    checar("Arte no canto esquerdo" in txt and "Arte no canto direito" in txt,
           "card 'Layout da folha' agora oferece os 5 layouts (cantos, Task 41)")
    page.locator("[data-testid='layout-canto-esquerda']").click()
    page.wait_for_timeout(900)
    checar(page.locator("[data-testid='layout-canto-esquerda']").get_attribute("aria-pressed") == "true",
           "botão 'Arte no canto esquerdo' seleciona o layout de canto")
    checar(page.locator("#art-height-range").count() == 0, "slider de altura some no layout de canto")
    checar(page.locator("#art-side-width-range").count() == 1,
           "slider de TAMANHO da arte aparece no layout de canto")
    checar("Tamanho da arte do canto" in page.locator("main").inner_text(),
           "card do slider muda para 'Tamanho da arte do canto'")

    # Cor do ano (Task 42): o ano usa a cor de destaque por padrão; uma cor
    # própria (#ff9900, laranja — longe das cores de teste) recompõe a prévia.
    checar(page.locator("[data-testid='year-color-input']").count() == 1,
           "campo 'Cor do ano' presente no card Ano e título (canto)")
    src_ano = previa.get_attribute("src")
    set_color_input(page, "[data-testid='year-color-input']", "#ff9900")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_ano, "cor própria do ano recompõe a prévia (canto)")
    checar(page.locator("[data-testid='year-color-reset']").count() == 1,
           "botão 'voltar à cor de destaque' aparece com cor própria definida")

    # Prévia: arte verde no canto superior esquerdo; tint claro do bloco de
    # cabeçalho no canto oposto; folga da grade 3 × 4 branca (a arte do canto
    # não tem rodapé — nada de scrim/texto sobre ela).
    px_canto = previa_rgb(0.10, 0.10)
    checar(px_canto[0] < 130 and px_canto[1] > 90 and px_canto[2] < 140,
           f"arte quadrada ocupa o canto superior esquerdo {tuple(px_canto)}")
    px_bloco = previa_rgb(0.70, 0.04)
    checar(sum(px_bloco) > 700, f"bloco de cabeçalho claro no canto oposto {tuple(px_bloco)}")
    px_gap = previa_rgb(0.335, 0.468)
    checar(sum(px_gap) > 700, f"folga da grade 3 × 4 branca na prévia {tuple(px_gap)}")

    # Curva no layout de CANTO (Task 43): a base do quadrado desce no meio.
    src_canto_reto = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("End")
    for _ in range(15):  # 30 − 15 = 15 mm
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_canto_reto, "envergadura 15 mm recompõe a prévia (canto)")
    px_arco_canto = previa_rgb(0.202, 0.32)
    checar(px_arco_canto[1] > px_arco_canto[0] + 30 and px_arco_canto[1] > px_arco_canto[2] + 20,
           f"arco do canto: arte (verde — tom escuro na base da arte) desce abaixo da base reta {tuple(px_arco_canto)}")
    px_reto_canto = previa_rgb(0.38, 0.32)
    checar(sum(px_reto_canto) > 700, f"arco do canto: perto do bloco a base segue reta {tuple(px_reto_canto)}")
    src_canto_15 = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(900)
    checar(page.locator("#curve-range").input_value() == "0"
           and previa.get_attribute("src") != src_canto_15,
           "voltar a 0 mm restaura a base reta do canto")

    # Os toggles controlam o BLOCO (não há rodapé sobre a arte no canto):
    # desligar o ano recompõe a prévia; religar restaura.
    src_bloco = previa.get_attribute("src")
    page.locator("[data-testid='show-year-switch']").click()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_bloco,
           "ano desligado recompõe o bloco de cabeçalho (canto)")
    page.locator("[data-testid='show-year-switch']").click()
    page.wait_for_timeout(900)

    # Slider do canto: 105 mm recompõe; de volta ao padrão 85 mm.
    src_c0 = previa.get_attribute("src")
    page.locator("#art-side-width-range").focus()
    page.keyboard.press("End")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_c0, "canto em 105 mm recompõe a prévia")
    for _ in range(20):  # 105 − 20 × 1 = 85 mm
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)

    # PDF do canto esquerdo: arte verde no canto, folga branca até o bloco,
    # glifos do ano/título no bloco, 'Janeiro' abrindo a grade 3 × 4 e
    # 'Dezembro' no canto inferior direito.
    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_PAREDE_CANTO)
    r = PdfReader(PDF_PAREDE_CANTO)
    checar(len(r.pages) == 1, f"1 página no PDF do parede de canto (encontradas: {len(r.pages)})")
    subprocess.run(["pdftoppm", "-r", "150", "-jpeg", "-jpegopt", "quality=95",
                    PDF_PAREDE_CANTO, "/tmp/render/cal-canto"], check=True)
    pag = "/tmp/render/cal-canto-1.jpg"
    im = Image.open(pag).convert("RGB")
    arte_c = im.getpixel((100, 100))    # interior da arte verde (85 mm ≈ 502 px @150)
    brecha_c = im.getpixel((518, 250))  # entre o fim da arte (502) e o bloco (534)
    checar(arte_c[0] < 130 and arte_c[1] > 90 and arte_c[2] < 140,
           f"PDF canto: arte verde no canto superior esquerdo {arte_c}")
    checar(sum(brecha_c) > 700, f"PDF canto: folga branca entre a arte e o bloco {brecha_c}")
    bloco_nw = sum(1 for px in im.crop((534, 20, 1200, 500)).getdata() if sum(px) < 600)
    checar(bloco_nw > 3000, f"PDF canto: ano/título desenhados no bloco ({bloco_nw} px de glifos)")
    jane_box = (30, 535, 230, 578)      # "Janeiro" do 1º mês (grade começa ≈ y 534 @150)
    jane_verm = conta_cor(pag, jane_box, "#ff0000", 70)
    checar(jane_verm > 15, f"PDF canto: 'Janeiro' vermelho abre a grade 3 × 4 ({jane_verm} px)")
    dez_box = (830, 1425, 1180, 1492)   # "Dezembro" na 3ª linha, 3ª coluna
    dez_verm = conta_cor(pag, dez_box, "#ff0000", 70)
    checar(dez_verm > 15, f"PDF canto: 'Dezembro' fecha a grade 3 × 4 no canto inferior ({dez_verm} px)")

    # O ano saiu na COR PRÓPRIA (#ff9900) — glifos do "2027" no bloco @150 — e
    # o botão de restauração devolve a cor de destaque.
    ano_box = (660, 150, 1090, 280)
    ano_lar = conta_cor(pag, ano_box, "#ff9900", 60)
    checar(ano_lar > 3000, f"PDF canto: ano impresso na cor própria #ff9900 ({ano_lar} px)")
    page.locator("[data-testid='year-color-reset']").click()
    page.wait_for_timeout(900)
    checar(page.locator("[data-testid='year-color-input']").input_value() != "#ff9900",
           "voltar à cor de destaque restaura a cor padrão do ano")

    # Canto direito: espelha — arte no canto superior direito, bloco à esquerda.
    page.locator("[data-testid='layout-canto-direita']").click()
    page.wait_for_timeout(900)
    checar(page.locator("[data-testid='layout-canto-direita']").get_attribute("aria-pressed") == "true",
           "botão 'Arte no canto direito' seleciona o layout espelhado")
    px_canto_d = previa_rgb(0.90, 0.10)
    checar(px_canto_d[0] < 130 and px_canto_d[1] > 90 and px_canto_d[2] < 140,
           f"arte agora no canto superior direito {tuple(px_canto_d)}")
    px_bloco_d = previa_rgb(0.30, 0.04)
    checar(sum(px_bloco_d) > 700, f"bloco de cabeçalho agora à esquerda {tuple(px_bloco_d)}")

    # ============ Task 42: ARTE DO CABEÇALHO no lugar do ano/título =========
    page.locator("[data-testid='layout-canto-esquerda']").click()
    page.wait_for_timeout(700)
    page.locator("[data-testid='header-art-switch']").click()
    page.wait_for_selector("button[aria-label*='Arte do cabeçalho']", timeout=10000)
    page.wait_for_timeout(600)
    txt = page.locator("main").inner_text()
    checar("Arte do cabeçalho" in txt and "Artes (1/2)" in txt,
           "switch liga o 2º slot 'Arte do cabeçalho' (Task 42)")
    page.locator("button[aria-label*='Arte do cabeçalho']").click()
    page.wait_for_timeout(400)
    single.set_input_files("/tmp/cal-artes/00-capa.jpg")
    page.wait_for_timeout(2500)
    checar("Artes (2/2)" in page.locator("main").inner_text(),
           "capa azul preenche o 2º slot (Artes 2/2)")

    # Prévia: azul liso da capa no bloco (canto oposto, ponto (¼w, ½h) da arte)
    # — o ano, a régua e o título não são mais desenhados.
    px_cab = previa_rgb(0.567, 0.143)
    checar(px_cab[0] < 130 and px_cab[2] > 140,
           f"arte do cabeçalho (azul) ocupa o bloco no lugar do ano {tuple(px_cab)}")

    # PDF com a arte do cabeçalho: azul da capa no bloco e NENHUM glifo
    # laranja do ano sobrando.
    with page.expect_download(timeout=180000) as dl:
        page.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(PDF_PAREDE_CANTO_ARTE)
    r = PdfReader(PDF_PAREDE_CANTO_ARTE)
    checar(len(r.pages) == 1,
           f"1 página no PDF do parede com arte no cabeçalho (encontradas: {len(r.pages)})")
    subprocess.run(["pdftoppm", "-r", "150", "-jpeg", "-jpegopt", "quality=95",
                    PDF_PAREDE_CANTO_ARTE, "/tmp/render/cal-cabeca"], check=True)
    pag = "/tmp/render/cal-cabeca-1.jpg"
    cab_azul = conta_cor(pag, (670, 225, 740, 275), "#1f77b4", 45)
    checar(cab_azul > 400, f"PDF cabeçalho: azul liso da capa no bloco ({cab_azul} px)")
    # Caixa SÓ dos glifos do ano (a capa tem barra amarela ~(250,204,21), que
    # cai na tolerância do laranja — ficaria na caixa larga do bloco inteiro).
    ano_sobrou = conta_cor(pag, (660, 150, 1090, 280), "#ff9900", 60)
    checar(ano_sobrou == 0, f"PDF cabeçalho: ano substituído pela arte (0 px laranjas, {ano_sobrou})")

    # Arco na 2ª arte (Task 44): o bloco do cabeçalho curva IGUAL à arte do
    # canto — a barriga desce no centro do bloco. O upload da capa (quadrada)
    # re-troca o layout para canto-ESQUERDA (maybeSideLayout), então o bloco
    # fica à direita: centro x = 1068 + 676 = 1744 @300; base reta em
    # y = 1004 → 1181 com 15 mm.
    src_ha_reto = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("End")
    for _ in range(15):  # 30 − 15 = 15 mm
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_ha_reto, "envergadura 15 mm recompõe a prévia (2ª arte)")
    px_arco_ha = previa_rgb(1744 / 2480, 1140 / 3508)
    checar(sum(px_arco_ha) < 690,
           f"arco atende a 2ª arte: barriga do bloco preenchida pela capa {tuple(px_arco_ha)}")
    src_ha_15 = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(900)
    checar(page.locator("#curve-range").input_value() == "0"
           and previa.get_attribute("src") != src_ha_15,
           "voltar a 0 mm restaura a base reta do bloco")

    # Desligar: o bloco volta a ano/título e o 2º slot sai da seção Artes.
    src_cab = previa.get_attribute("src")
    page.locator("[data-testid='header-art-switch']").click()
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_cab,
           "desligar a arte do cabeçalho recompõe o bloco de ano/título")
    checar("Artes (1/1)" in page.locator("main").inner_text(),
           "seção Artes volta a 1/1 sem o cabeçalho")

    # Painel tintado segue o arco (Task 44, arte do cabeçalho desligada):
    # a barriga do bloco mostra a tinta 5,5% da cor dos meses, não branco puro.
    # O upload da capa RE-EXTRAIU a paleta (Task 40) — vermelho forte de novo
    # para a tinta ser visível sobre o branco.
    set_color_input(page, "#month-color", "#ff0000")
    page.wait_for_timeout(700)
    src_tint_reto = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("End")
    for _ in range(15):
        page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)
    checar(previa.get_attribute("src") != src_tint_reto, "envergadura 15 mm recompõe a prévia (painel)")
    px_tint_arco = previa_rgb(1744 / 2480, 1160 / 3508)
    checar(px_tint_arco[0] > 248 and px_tint_arco[1] < 249 and px_tint_arco[2] < 249,
           f"painel tintado acompanha o arco (barriga do bloco tintada) {tuple(px_tint_arco)}")
    src_tint_15 = previa.get_attribute("src")
    page.locator("#curve-range").focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(900)
    checar(page.locator("#curve-range").input_value() == "0"
           and previa.get_attribute("src") != src_tint_15,
           "voltar a 0 mm restaura o painel reto")

    # Voltar ao topo: slider de altura volta (o layout NÃO re-troca sem upload novo).
    page.locator("[data-testid='layout-topo']").click()
    page.wait_for_timeout(700)
    checar(page.locator("#art-height-range").count() == 1
           and page.locator("#art-height-range").input_value() == "120",
           "voltar ao 'Arte no topo' restaura o slider de altura (120 mm)")

    checar(not erros_console, f"sem erros de página ({erros_console[:2]})")
    browser.close()

print()
if falhas:
    print(f"{len(falhas)} FALHAS ❌")
    sys.exit(1)
print("E2E COMPLETO — TUDO OK ✅")
