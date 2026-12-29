# Ajusta las fotos y banderas al tamaño de la tablet.   Uso: python tableta/horno/fotos.py     (requiere: pip install pillow)
import glob, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F, S = os.path.join(R, 'externo', 'fotos'), os.path.join(R, 'horneado', 'fotos')
os.makedirs(S, exist_ok=True)
def una(f):
    n = os.path.basename(f); s = os.path.join(S, n)
    if os.path.exists(s) and os.path.getmtime(s) > os.path.getmtime(f): return
    if n.endswith('.png'):
        i = Image.open(f).convert('RGBA'); i.thumbnail((120, 80), Image.LANCZOS); i.save(s, optimize=True); return
    i = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    w, h = i.size
    if h > w * 0.8: i = i.crop((0, int((h - w * 0.8) * 0.4), w, int((h - w * 0.8) * 0.4 + w * 0.8)))   # las verticales se recortan un poco arriba del centro
    i.thumbnail((680, 680), Image.LANCZOS); i.save(s, quality=82, optimize=True, progressive=False)
for s in glob.glob(S + '/*'):            # si una foto se descartó, también se quita de aquí
    if not os.path.exists(os.path.join(F, os.path.basename(s))): os.remove(s)
with ThreadPoolExecutor(8) as p: list(p.map(una, glob.glob(F + '/*.jpg') + glob.glob(F + '/*.png')))
t = glob.glob(S + '/*'); print(len(t), 'archivos,', sum(map(os.path.getsize, t)) // 1048576, 'MB')
