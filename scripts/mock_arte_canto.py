#!/usr/bin/env python3
"""Mock da sugestão: arte quadrada no CANTO superior (esquerdo/direito) do
Parede A4, com bloco de título do lado oposto e meses em grade 3×4 abaixo.
Painel A4 em escala mm, dois variantes lado a lado, espelhados."""

import matplotlib.font_manager as fm

fm.fontManager.addfont('/usr/share/fonts/truetype/chinese/NotoSansSC-Regular.ttf')
fm.fontManager.addfont('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')

import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, FancyBboxPatch

plt.rcParams['font.sans-serif'] = ['Noto Sans SC', 'DejaVu Sans']
plt.rcParams['axes.unicode_minus'] = False

MM = 1 / 25.4
FIG_W, FIG_H = 8.0, 6.2
fig, axes = plt.subplots(1, 2, figsize=(FIG_W, FIG_H), constrained_layout=True)
fig.patch.set_facecolor('#eef1f5')

MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
LINHAS = ['#8a92a3'] * 6 + ['#d5573b']  # seg-sáb cinza, dom vermelho

def mes(ax, x, y, w, h, nome):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.6,rounding_size=1.2',
                                fc='white', ec='#c9d1de', lw=0.7, zorder=2))
    ax.text(x + w / 2, y + h - 2.2, nome, ha='center', va='center',
            fontsize=7.2, fontweight='bold', color='#22314e', zorder=3)
    # 7 colunas de dias
    gx, gy = x + 2.2, y + 2.0
    cw = (w - 4.4) / 7
    for r in range(5):
        for c in range(7):
            cor = LINHAS[c]
            ax.add_patch(Rectangle((gx + c * cw + cw * 0.12, gy + r * 2.35),
                                   cw * 0.66, 1.5, fc=cor, ec='none', alpha=0.85, zorder=3))

def folha(ax, canto):
    ax.set_xlim(0, 210 * 2 + 14)
    ax.set_ylim(0, 297 + 26)
    ax.axis('off')
    desloc = 0 if canto == 'esq' else 214  # segunda folha à direita
    # papel A4
    ax.add_patch(Rectangle((10 + desloc, 8), 190, 277, fc='white', ec='#b9c2d0', lw=1.2, zorder=1))
    ax.set_title(f'Arte no canto superior {"esquerdo" if canto == "esq" else "direito"}',
                 fontsize=10.5, fontweight='bold', color='#22314e', pad=8)

    m = 8            # margem interna
    S = 82           # arte quadrada (mm) — slider 60–105 reaproveitado
    gap = 6
    x0, ytop = 10 + m + desloc, 8 + 277 - m

    # ARTE no canto
    ax_art = x0 if canto == 'esq' else x0 + 190 - 2 * m - S
    ax.add_patch(Rectangle((ax_art, ytop - S), S, S, fc='#dfe6f0', ec='#9fb0c8',
                           lw=1, hatch='///', zorder=2))
    ax.text(ax_art + S / 2, ytop - S / 2, 'ARTE\nquadrada\n82×82 mm', ha='center', va='center',
            fontsize=8, color='#41506b', fontweight='bold', zorder=3, linespacing=1.5)

    # BLOCO DE TÍTULO do lado oposto (reaproveita título/ano da tenda)
    bx = x0 + S + gap if canto == 'esq' else x0
    bw = 190 - 2 * m - S - gap
    ax.add_patch(FancyBboxPatch((bx, ytop - S), bw, S, boxstyle='round,pad=0.5,rounding_size=1.5',
                                fc='#f6f8fb', ec='#c9d1de', lw=0.8, zorder=2))
    ax.text(bx + bw / 2, ytop - S / 2 + 13, '2027', ha='center', va='center',
            fontsize=21, fontweight='bold', color='#d5573b', zorder=3)
    ax.text(bx + bw / 2, ytop - S / 2 - 9, 'DMSprint', ha='center', va='center',
            fontsize=10, fontweight='bold', color='#22314e', zorder=3)
    ax.text(bx + bw / 2, ytop - S / 2 - 21, 'Calendário de parede', ha='center', va='center',
            fontsize=7, color='#8a92a3', zorder=3)

    # MESES em grade 3×4 abaixo, largura total
    gy_top = ytop - S - gap
    area_h = gy_top - (8 + m) - 16  # menos rodapé
    cw, ch = (190 - 2 * m - 2 * gap) / 3, area_h / 4
    for i, nome in enumerate(MESES):
        r, c = divmod(i, 3)
        mes(ax, x0 + c * (cw + gap), gy_top - (r + 1) * ch - r * 2, cw, ch, nome)

    # rodapé (compartilhado com a tenda: título/ano/sombra)
    ax.plot([x0 + 30, x0 + 190 - 2 * m - 30], [8 + m + 4.5] * 2, color='#c9d1de', lw=1, zorder=2)
    ax.text(x0 + (190 - 2 * m) / 2, 8 + m + 9, '— rodapé: título · ano · sombra —',
            ha='center', va='center', fontsize=6.5, color='#8a92a3', zorder=3)

folha(axes[0], 'esq')
folha(axes[1], 'dir')
fig.suptitle('Parede A4 — proposta: arte quadrada no canto + título do lado oposto + meses 3×4',
             fontsize=11.5, fontweight='bold', color='#22314e')
out = '/home/z/my-project/download/sugestao_arte_canto.png'
fig.savefig(out, dpi=110, facecolor=fig.get_facecolor())
print('salvo', out)
