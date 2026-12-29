package org.globo.guia;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.opengl.GLES20;
import android.opengl.GLUtils;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.List;

/** Nombres y marcas que flotan sobre el planeta. Se escriben una vez en una imagen y la tarjeta gráfica los mueve. */
final class Rotulos {
  static final int LADO = 1024, MAX_VECINOS = 10;
  static final int LUZ = 0xFFFFC566, TINTA = 0xFF1C1405, NOCHE = 0xFF0B1A30;

  private static final class Caja { float x, y, w, h; boolean pisa(Caja o) { return x < o.x + o.w && o.x < x + w && y < o.y + o.h && o.y < y + h; } }
  private static final class Texto { String t; float lon, lat; RectF en = new RectF(); }
  static final class Marca { int i; float lon, lat, dx, dy, ancho; String nombre; RectF normal = new RectF(), activa = new RectF(), chapa = new RectF(); final float[] q = new float[2]; boolean ve; }

  private final Planeta g;
  private final float k;                          // píxeles por dp
  private final Paint pincel = new Paint(Paint.ANTI_ALIAS_FLAG), numero = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final RectF raya = new RectF(4, 4, 8, 8);   // cuadrito dorado para las líneas
  private int tex, prog;
  private List<Texto> vecinos = new ArrayList<>();
  private List<Marca> marcas = new ArrayList<>();
  private volatile Bitmap hoja;
  private volatile int turno;
  private boolean lista;
  private long desde;
  volatile int activo;
  private final FloatBuffer v = ByteBuffer.allocateDirect(60 * 6 * 5 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
  private int n;

  Rotulos(Planeta g, float densidad, Typeface medio, Typeface fuerte) {
    this.g = g; k = densidad;
    pincel.setTypeface(medio); pincel.setTextSize(15.5f * k);
    numero.setTypeface(fuerte); numero.setTextSize(15.5f * k); numero.setTextAlign(Paint.Align.CENTER);
  }

  void crear() {
    int[] t = new int[1];
    GLES20.glGenTextures(1, t, 0);
    tex = t[0];
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex);
    for (int p : new int[] {GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_TEXTURE_MAG_FILTER}) GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, p, GLES20.GL_LINEAR);
    for (int p : new int[] {GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_TEXTURE_WRAP_T}) GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, p, GLES20.GL_CLAMP_TO_EDGE);
    prog = Planeta.programa("attribute vec3 pos; attribute vec2 uv; varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(pos, 1.0); }",
        "precision mediump float; uniform sampler2D osc; uniform float a; varying highp vec2 vUv; void main() { gl_FragColor = texture2D(osc, vUv) * a; }");
    lista = false;
  }

  void quitar() { turno++; lista = false; vecinos = new ArrayList<>(); marcas = new ArrayList<>(); }

  // ---------- COLOCACIÓN (en el hilo del dibujo, al llegar) ----------
  void preparar(Planeta.Pais pais) {
    quitar();
    int mio = turno;
    float w = g.ancho, h = g.alto, zx = w * Planeta.PANEL;
    float[] q = new float[2];
    List<Marca> ms = new ArrayList<>();
    for (int i = 0; i < pais.lugares.length; i++) {
      float[] c = pais.coords[i];
      if (c == null) continue;
      Marca m = new Marca();
      m.i = i; m.lon = c[0]; m.lat = c[1]; m.nombre = pais.lugares[i]; m.ancho = pincel.measureText(m.nombre);
      ms.add(m);
    }
    float[][] pos = new float[ms.size()][];
    for (int i = 0; i < pos.length; i++) if (g.enPantalla(ms.get(i).lon, ms.get(i).lat, q)) pos[i] = q.clone();
    // En un país diminuto las marcas lo taparían: van alrededor, unidas por una línea
    if (pais.diminuto && g.enPantalla((pais.caja[0] + pais.caja[2]) / 2, (pais.caja[1] + pais.caja[3]) / 2, q)) {
      double[] a = {-0.75, 1.2, 3.3};
      for (int i = 0; i < pos.length; i++) if (pos[i] != null && Math.hypot(pos[i][0] - q[0], pos[i][1] - q[1]) < 80 * k) {
        ms.get(i).dx = (float) (q[0] + 88 * k * Math.cos(a[i % 3]) - pos[i][0]); ms.get(i).dy = (float) (q[1] + 88 * k * Math.sin(a[i % 3]) - pos[i][1]);
      }
    }
    float junto = 42 * k;
    for (int v = 0; v < 40; v++) for (int a = 0; a < pos.length; a++) for (int b = a + 1; b < pos.length; b++) {
      if (pos[a] == null || pos[b] == null) continue;
      Marca A = ms.get(a), B = ms.get(b);
      double x = pos[b][0] + B.dx - pos[a][0] - A.dx, y = pos[b][1] + B.dy - pos[a][1] - A.dy, d = Math.hypot(x, y);
      if (d >= junto) continue;
      if (d < 0.5) { x = b - a; y = a > 0 ? 1 : -1; }
      double f = (junto - d) / 2 / Math.hypot(x, y);
      A.dx -= x * f; A.dy -= y * f; B.dx += x * f; B.dy += y * f;
    }

    List<Caja> cajas = new ArrayList<>();
    for (int i = 0; i < pos.length; i++) if (pos[i] != null) {
      Marca m = ms.get(i);
      Caja c = new Caja(); c.x = pos[i][0] + m.dx - 18 * k; c.y = pos[i][1] + m.dy - 18 * k; c.h = 36 * k; c.w = 48 * k + m.ancho; cajas.add(c);
    }
    List<Object[]> cand = new ArrayList<>();
    for (Planeta.Pais p : g.paises) {
      if (p.iso.equals(pais.iso) || !g.enPantalla(p.etiqueta[0], p.etiqueta[1], q)) continue;
      if (q[0] < zx || q[0] > w - 20 * k || q[1] < 62 * k || q[1] > h - 26 * k) continue;
      cand.add(new Object[] {p, q.clone(), (p.caja[2] - p.caja[0]) * (p.caja[3] - p.caja[1]) * Math.cos((p.caja[1] + p.caja[3]) / 2 * Planeta.RAD)});
    }
    java.util.Collections.sort(cand, (a, b) -> Double.compare((Double) b[2], (Double) a[2]));
    List<Texto> vs = new ArrayList<>();
    for (Object[] o : cand) {
      if (vs.size() >= MAX_VECINOS) break;
      Planeta.Pais p = (Planeta.Pais) o[0];
      float[] s = (float[]) o[1];
      Caja c = new Caja(); c.w = pincel.measureText(p.nombre) + 18 * k; c.h = 26 * k; c.x = s[0] - c.w / 2; c.y = s[1] - c.h / 2;
      if (c.x < zx || c.x + c.w > w - 4 * k || (c.x + c.w > w * 0.55 && c.y + c.h > h - 112 * k)) continue;
      boolean libre = true;
      for (Caja x : cajas) if (x.pisa(c)) { libre = false; break; }
      if (!libre) continue;
      cajas.add(c);
      Texto t = new Texto(); t.t = p.nombre; t.lon = p.etiqueta[0]; t.lat = p.etiqueta[1];
      vs.add(t);
    }
    g.lector.execute(() -> { Bitmap b = escribir(vs, ms); if (turno == mio) { nuevosV = vs; nuevasM = ms; hoja = b; hojaTurno = mio; } });
  }
  private volatile List<Texto> nuevosV; private volatile List<Marca> nuevasM; private volatile int hojaTurno;

  private Bitmap escribir(List<Texto> vs, List<Marca> ms) {
    Bitmap b = Bitmap.createBitmap(LADO, LADO / 2, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(b);
    Paint f = new Paint(Paint.ANTI_ALIAS_FLAG);
    f.setColor(LUZ); c.drawRect(0, 0, 12, 12, f);
    float x = 16, y = 0, alto = 30 * k, base = 20.5f * k;
    for (Marca m : ms) for (int j = 0; j < 3; j++) {
      float w = j < 2 ? 32 * k : m.ancho + 18 * k, hh = j < 2 ? 32 * k : alto;
      if (x + w > LADO) { x = 0; y += 33 * k; }
      RectF r = j == 0 ? m.normal : j == 1 ? m.activa : m.chapa;
      r.set(x, y, x + w, y + hh);
      if (j < 2) {
        f.setColor(LUZ); c.drawCircle(r.centerX(), r.centerY(), 15 * k, f);
        if (j == 0) { f.setColor(NOCHE); c.drawCircle(r.centerX(), r.centerY(), 13.5f * k, f); }
        numero.setColor(j == 0 ? Color.WHITE : TINTA); c.drawText(String.valueOf(m.i + 1), r.centerX(), r.centerY() + 5.4f * k, numero);
      } else {
        f.setColor(0xE0030A18); c.drawRoundRect(new RectF(r.left + k, r.top + 2 * k, r.right - k, r.bottom - 2 * k), 5 * k, 5 * k, f);
        pincel.setStyle(Paint.Style.FILL); pincel.setColor(0xFFF4F7FB); c.drawText(m.nombre, x + 9 * k, y + base, pincel);
      }
      x += w + 2;
    }
    for (Texto t : vs) {
      float w = pincel.measureText(t.t) + 10 * k;
      if (x + w > LADO) { x = 0; y += 33 * k; }
      if (y + alto > LADO / 2f) break;
      t.en.set(x, y, x + w, y + alto);
      pincel.setStyle(Paint.Style.STROKE); pincel.setStrokeWidth(3.5f * k); pincel.setStrokeJoin(Paint.Join.ROUND); pincel.setColor(0xC8030A18); c.drawText(t.t, x + 5 * k, y + base, pincel);
      pincel.setStyle(Paint.Style.FILL); pincel.setColor(0xFFDBE6F3); c.drawText(t.t, x + 5 * k, y + base, pincel);
      x += w + 2;
    }
    return b;
  }

  // ---------- DIBUJO ----------
  void dibujar(long ahora, boolean volando) {
    Bitmap b = hoja;
    if (b != null) {
      hoja = null;
      if (hojaTurno == turno) {
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0); GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        vecinos = nuevosV; marcas = nuevasM; lista = true; desde = ahora;
      }
      b.recycle();
    }
    if (!lista || volando) return;
    v.clear(); n = 0;
    float[] q = new float[2];
    float zx = g.ancho * Planeta.PANEL, w = g.ancho, h = g.alto;
    for (Texto t : vecinos) if (!t.en.isEmpty() && g.enPantalla(t.lon, t.lat, q) && q[0] > zx) cuadro(t.en, q[0] - t.en.width() / 2, q[1] - t.en.height() / 2);
    Marca act = null;
    for (Marca m : marcas) {
      m.ve = g.enPantalla(m.lon, m.lat, m.q);
      if (!m.ve) continue;
      float x = m.q[0] + m.dx, y = m.q[1] + m.dy;
      m.ve = x > zx + 18 * k && x < w && y > 0 && y < h;
      if (m.ve && Math.hypot(m.dx, m.dy) > 6) linea(m.q[0], m.q[1], x, y);
      if (m.i == activo) act = m;
    }
    for (Marca m : marcas) if (m.ve && m != act) cuadro(m.normal, m.q[0] + m.dx - m.normal.width() / 2, m.q[1] + m.dy - m.normal.height() / 2);
    if (act != null && act.ve) {
      float x = act.q[0] + act.dx, y = act.q[1] + act.dy, cw = act.chapa.width();
      boolean izq = x + 20 * k + cw > w - 6 * k;
      for (Marca m : marcas) if (m != act && m.ve) { float dx = m.q[0] + m.dx - x, dy = m.q[1] + m.dy - y; if (dx > 0 && dx < 36 * k + cw && Math.abs(dy) < 30 * k) izq = true; }
      if (izq && x - 20 * k - cw < zx) izq = false;
      cuadro(act.chapa, izq ? x - 20 * k - cw : x + 20 * k, y - act.chapa.height() / 2);
      cuadro(act.activa, x - act.activa.width() / 2, y - act.activa.height() / 2);
    }
    if (n == 0) return;
    GLES20.glUseProgram(prog);
    GLES20.glUniform1f(GLES20.glGetUniformLocation(prog, "a"), (float) Planeta.suave(0, 700e6, ahora - desde));
    GLES20.glUniform1i(GLES20.glGetUniformLocation(prog, "osc"), 0);
    GLES20.glActiveTexture(GLES20.GL_TEXTURE0); GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex);
    GLES20.glEnable(GLES20.GL_BLEND); GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
    GLES20.glDisable(GLES20.GL_CULL_FACE);
    GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, 0);
    v.position(0); GLES20.glVertexAttribPointer(0, 3, GLES20.GL_FLOAT, false, 20, v);
    v.position(3); GLES20.glVertexAttribPointer(1, 2, GLES20.GL_FLOAT, false, 20, v);
    GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, n);
    GLES20.glEnable(GLES20.GL_CULL_FACE); GLES20.glDisable(GLES20.GL_BLEND);
  }

  private void punto(float x, float y, float s, float t) { v.put(2 * x / g.ancho - 1).put(1 - 2 * y / g.alto).put(0).put(s / LADO).put(t / (LADO / 2f)); n++; }
  private void cuadro(RectF r, float x, float y) {
    x = Math.round(x); y = Math.round(y);         // sin medios píxeles las letras quedan nítidas
    float w = r.width(), h = r.height();
    punto(x, y, r.left, r.top); punto(x + w, y, r.right, r.top); punto(x + w, y + h, r.right, r.bottom);
    punto(x, y, r.left, r.top); punto(x + w, y + h, r.right, r.bottom); punto(x, y + h, r.left, r.bottom);
  }
  private void linea(float x0, float y0, float x1, float y1) {
    float l = (float) Math.hypot(x1 - x0, y1 - y0), a = -(y1 - y0) / l * 0.8f * k, b = (x1 - x0) / l * 0.8f * k, s = raya.centerX();
    punto(x0 + a, y0 + b, s, s); punto(x1 + a, y1 + b, s, s); punto(x1 - a, y1 - b, s, s);
    punto(x0 + a, y0 + b, s, s); punto(x1 - a, y1 - b, s, s); punto(x0 - a, y0 - b, s, s);
  }

  String resumen() { int m = 0; for (Marca x : marcas) if (x.ve) m++; return lista ? m + "/" + marcas.size() + "|" + vecinos.size() : ""; }

  /** Qué lugar se tocó, o -1. */
  int tocado(float x, float y) {
    int cual = -1; double cerca = 26 * k;
    if (lista) for (Marca m : marcas) if (m.ve) { double d = Math.hypot(m.q[0] + m.dx - x, m.q[1] + m.dy - y); if (d < cerca) { cerca = d; cual = m.i; } }
    return cual;
  }
}
