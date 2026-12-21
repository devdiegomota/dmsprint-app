"""Amostra Task 44: canto-esquerda com DUAS artes quadradas (quadrada + capa
no cabeçalho) e envergadura 15 mm — PDF em download/amostra-duas-artes-arco.pdf."""
from playwright.sync_api import sync_playwright

OUT = "/home/z/my-project/download/amostra-duas-artes-arco.pdf"

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1440, "height": 1100})
    pg.goto("http://localhost:3100/calendario", wait_until="networkidle", timeout=90000)
    pg.get_by_role("button", name="Parede A4").click()
    pg.wait_for_timeout(600)
    single = pg.locator("input[type=file]:not([multiple])")
    single.set_input_files("/tmp/cal-artes/quadrada.jpg")
    pg.wait_for_timeout(2000)
    pg.locator("[data-testid='layout-canto-esquerda']").click()
    pg.wait_for_timeout(900)
    pg.locator("[data-testid='header-art-switch']").click()
    pg.wait_for_timeout(600)
    pg.locator("button[aria-label*='Arte do cabeçalho']").click()
    pg.wait_for_timeout(400)
    single.set_input_files("/tmp/cal-artes/00-capa.jpg")
    pg.wait_for_timeout(2000)
    pg.locator("[data-testid='layout-canto-esquerda']").click()
    pg.wait_for_timeout(900)
    pg.locator("#curve-range").focus()
    pg.keyboard.press("End")
    for _ in range(15):
        pg.keyboard.press("ArrowLeft")
    pg.wait_for_timeout(1200)
    with pg.expect_download(timeout=180000) as dl:
        pg.get_by_role("button", name="Gerar PDF e baixar").click()
    dl.value.save_as(OUT)
    print("PDF salvo em", OUT)
    b.close()
