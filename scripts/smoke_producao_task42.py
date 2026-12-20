"""Smoke da Task 42 contra PRODUÇÃO: parede → canto → 'Cor do ano' + switch
'Arte no lugar do ano e título' visíveis no DOM real servido pelo site.
Salva screenshot em download/ para o usuário conferir."""
import sys
from playwright.sync_api import sync_playwright

URL = "https://dmsprint-app--dmsprintapp.us-east4.hosted.app/calendario"
OUT = "/home/z/my-project/download/producao-task42.png"

falhas: list[str] = []
ok: list[str] = []


def checar(cond, msg):
    (ok if cond else falhas).append(msg)
    print(("OK  — " if cond else "FALHOU — ") + msg)


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1440, "height": 1100})
    pg.goto(URL, wait_until="networkidle", timeout=90000)
    pg.get_by_role("button", name="Parede A4").click()
    pg.wait_for_timeout(800)
    pg.locator("[data-testid='layout-canto-esquerda']").click()
    pg.wait_for_timeout(1200)
    txt = pg.locator("main").inner_text()
    checar("Ano e título" in txt, "card 'Ano e título' no layout de canto (produção)")
    checar("Cor do ano" in txt, "campo 'Cor do ano' visível (Task 42, produção)")
    checar(pg.locator("[data-testid='year-color-input']").count() == 1,
           "input da cor do ano no DOM (produção)")
    checar("Arte no lugar do ano e título" in txt,
           "switch 'Arte no lugar do ano e título' visível (Task 42, produção)")
    checar(pg.locator("[data-testid='header-art-switch']").count() == 1,
           "switch da arte do cabeçalho no DOM (produção)")
    checar(pg.locator("[data-testid='header-art-switch']").is_visible(),
           "switch está renderizado e visível na tela (produção)")
    # Liga o switch e confere o 2º slot no DOM servido:
    pg.locator("[data-testid='header-art-switch']").click()
    pg.wait_for_timeout(800)
    checar("Arte do cabeçalho" in pg.locator("main").inner_text(),
           "2º slot 'Arte do cabeçalho' aparece ao ligar (produção)")
    pg.locator("[data-testid='header-art-switch']").click()  # desliga de volta
    pg.wait_for_timeout(500)
    # Rolagem até o card para o screenshot mostrar as novidades:
    pg.locator("[data-testid='year-color-input']").scroll_into_view_if_needed()
    pg.wait_for_timeout(400)
    pg.screenshot(path=OUT, full_page=False)
    b.close()

print()
print(f"Screenshot: {OUT}")
if falhas:
    print(f"{len(falhas)} FALHAS ❌")
    sys.exit(1)
print("PRODUÇÃO COM A TASK 42 — TUDO OK ✅")
