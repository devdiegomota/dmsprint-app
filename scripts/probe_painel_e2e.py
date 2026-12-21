"""Sonda que replica o estado EXATO do E2E no momento do check do painel:
quadrada + capa (2 slots) → header art ON → capa no slot 2 → OFF → curva 15 mm.
Lê a coluna x=736 e os estados dos switches."""
from playwright.sync_api import sync_playwright

COLUNA_JS = """
(el) => {
  const c = document.createElement('canvas');
  c.width = el.naturalWidth; c.height = el.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(el, 0, 0);
  const x = Math.round(c.width * (736 / 2480));
  const out = [];
  for (let fy = 1000; fy <= 1200; fy += 20) {
    const y = Math.round(c.height * (fy / 3508));
    const d = ctx.getImageData(x, y, 1, 1).data;
    out.push([fy, d[0], d[1], d[2]]);
  }
  return out;
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1440, "height": 1100})
    pg.goto("http://localhost:3100/calendario", wait_until="networkidle", timeout=90000)
    pg.get_by_role("button", name="Parede A4").click()
    pg.wait_for_timeout(600)
    single = pg.locator("input[type=file]:not([multiple])")
    single.set_input_files("/tmp/cal-artes/quadrada.jpg")
    pg.wait_for_timeout(2000)
    pg.locator("[data-testid='layout-canto-direita']").click()
    pg.wait_for_timeout(900)
    # Task 42: liga o 2º slot e manda a capa
    pg.locator("[data-testid='header-art-switch']").click()
    pg.wait_for_timeout(600)
    pg.locator("button[aria-label*='Arte do cabeçalho']").click()
    pg.wait_for_timeout(400)
    single.set_input_files("/tmp/cal-artes/00-capa.jpg")
    pg.wait_for_timeout(2000)
    # Desliga a arte do cabeçalho (estado do E2E no check do painel)
    pg.locator("[data-testid='header-art-switch']").click()
    pg.wait_for_timeout(900)
    # Curva 15 mm
    pg.locator("#curve-range").focus()
    pg.keyboard.press("End")
    for _ in range(15):
        pg.keyboard.press("ArrowLeft")
    pg.wait_for_timeout(1200)
    previa = pg.locator("img[alt^='Prévia']")
    for st in ["show-title-switch", "show-year-switch", "header-art-switch"]:
        el = pg.locator(f"[data-testid='{st}']")
        print(f"{st}: aria-checked={el.get_attribute('aria-checked')}")
    print("Artes:", pg.locator("main").inner_text().split("Artes (")[1][:4])
    col = previa.evaluate(COLUNA_JS)
    print("coluna x=736:")
    for fy, r, g, bl in col:
        print(f"  y={fy}: ({r}, {g}, {bl})")
    b.close()
