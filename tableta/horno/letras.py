# Convierte las letras de la página (woff2) al formato que entiende Android.
# Requiere: pip install fonttools brotli        Uso: python tableta/horno/letras.py
import glob, os, tempfile
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.merge import Merger
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
F, S = os.path.join(R, 'web', 'fuentes'), os.path.join(R, 'tableta', 'app', 'letras')
def hacer(salida, partes, peso=None):
    rutas = []
    for i, p in enumerate(partes):
        t = TTFont(os.path.join(F, p)); t.flavor = None
        if peso: t = instantiateVariableFont(t, {'wght': peso})
        for x in ('GSUB', 'GDEF', 'STAT', 'DSIG') + (('GPOS',) if i else ()):
            if x in t: del t[x]
        r = os.path.join(tempfile.gettempdir(), f'letra{i}.ttf'); t.save(r); rutas.append(r)
    m = Merger().merge(rutas); m.save(os.path.join(S, salida)); return set(m.getBestCmap())
c = [hacer('Titulos.ttf', ['alegreya-latin-wght-normal.woff2', 'alegreya-latin-ext-wght-normal.woff2'], 600)]
for n, w in (('Texto', 400), ('Medio', 500), ('Fuerte', 700)):
    c.append(hacer(n + '.ttf', [f'alegreya-sans-latin-{w}-normal.woff2', f'alegreya-sans-latin-ext-{w}-normal.woff2']))
usadas = set(''.join(open(f, encoding='utf8').read() for f in glob.glob(os.path.join(R, 'web', 'datos', '*.txt')))) - set('\r\n\t')
print('Letras que faltan:', [''.join(chr(x) for x in sorted(ord(u) for u in usadas) if x not in k) for k in c])
