"""Sonda do painel tintado com curva: canto-direita, curva 15 mm, sem arte do
cabeçalho — coluna de pixels x=736 (centro do bloco) de y=980 a 1200 @300."""
from playwright.sync_api import sync_playwright

COLUNA_JS = """
(el) => {
  const c = document.createElement('canvas');
  c.width = el.naturalWidth; c.height = el.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(el, 0, 0);
  const x = Math.round(c.width * (736 / 2480));
  const out = [];
  for (let fy = 980; fy <= 1200; fy += 10) {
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
    single = pg.locator("input[type='file']").first
    single.set_input_files("/tmp/cal-artes/quadrada.jpg")
    pg.wait_for_timeout(2000)  # arte quadrada → auto-switch para canto-esquerda
    pg.locator("[data-testid='layout-canto-direita']").click()
    pg.wait_for_timeout(900)
    pg.locator("#curve-range").focus()
    pg.keyboard.press("End")
    for _ in range(15):
        pg.keyboard.press("ArrowLeft")
    pg.wait_for_timeout(1200)
    previa = pg.locator("img[alt^='Prévia']")
    col = previa.evaluate(COLUNA_JS)
    print("layout canto-direita pressed:", pg.locator("[data-testid='layout-canto-direita']").get_attribute("aria-pressed"))
    print("coluna x=736 (fy, r, g, b):")
    for fy, r, g, bl in col:
        tag = "TINTA" if (r > 248 and g < 250 and bl < 250 and not (r == 255 and g == 255 and bl == 255)) else ("BRANCO" if (r, g, bl) == (255, 255, 255) else "ARTE?")
        print(f"  y={fy}: ({r}, {g}, {bl}) {tag}")
    b.close()
