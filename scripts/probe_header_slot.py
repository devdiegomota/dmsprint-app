"""Sonda focada: parede → quadrada → canto-esquerda → switch de arte do
cabeçalho → o que realmente aparece no inner_text do <main>?"""
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(accept_downloads=True, viewport={"width": 1440, "height": 1000})
    pg.goto("http://localhost:3100/calendario", wait_until="networkidle", timeout=90000)
    pg.get_by_role("button", name="Parede A4").click()
    pg.wait_for_timeout(600)
    single = pg.locator("input[type=file]:not([multiple])")
    single.set_input_files("/tmp/cal-artes/quadrada.jpg")
    pg.wait_for_timeout(2000)
    pg.locator("[data-testid='layout-canto-esquerda']").click()
    pg.wait_for_timeout(800)
    pg.locator("[data-testid='header-art-switch']").click()
    pg.wait_for_selector("button[aria-label*='Arte do cabeçalho']", timeout=10000)
    pg.wait_for_timeout(800)
    txt = pg.locator("main").inner_text()
    print("tem 'Arte do cabeçalho':", "Arte do cabeçalho" in txt)
    print("tem 'Artes (1/2)':", "Artes (1/2)" in txt)
    for ln in txt.splitlines():
        if "Artes" in ln or "cabeçalho" in ln or "cabeç" in ln:
            print("linha:", repr(ln))
    b.close()
