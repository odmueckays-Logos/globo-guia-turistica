package org.globo.guia;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.opengl.GLUtils;
import android.opengl.Matrix;
import android.util.Log;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.ShortBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** El planeta. Las imágenes vienen ya iluminadas (tableta/horno), así cada punto cuesta muy poco. */
final class Planeta implements GLSurfaceView.Renderer {
  static final double RAD = Math.PI / 180;
  static final float FOV = 34;
  static final int LADO = 1024, FRANJA = 128;      // las imágenes se suben por franjas para no trabar un cuadro

  static final float PANEL = 0.42f;                // parte izquierda que ocupa la información
  /** Un país, o un lugar suyo que queda lejos (Galápagos), con su propio encuadre. */
  static final class Pais {
    String iso, nombre, archivo; float[] caja, amplia, justa, etiqueta; boolean diminuto; short[][] anillos;
    String[] lugares; float[][] coords;
  }
  static final class Vista {
    double lon = -70, lat = 12, d = 3, cx, cy;
    Vista() { }
    Vista(Vista v) { lon = v.lon; lat = v.lat; d = v.d; cx = v.cx; cy = v.cy; }
  }

  // ---------- SOMBREADORES ----------
  // La Mali-400 solo tiene precisión alta en los vértices: ahí se calcula la luz
  // Misma curva de color que la página (ACES), para que el borde azul no deje velo sobre lo oscuro
  private static final String CURVA = "vec3 curva(vec3 c) { c *= 1.867; return pow(max((c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081), 0.0), vec3(0.4545)); }";
  private static final String V_TIERRA = CURVA +
      "uniform mat4 mvp; uniform mat3 giro; uniform vec3 ojo, sol; uniform float noche;"
    + "attribute vec3 pos; attribute vec2 uv; varying vec2 vUv; varying mediump vec3 vDia, vBorde; varying mediump float vNoche;"
    + "void main() { vUv = uv; gl_Position = mvp * vec4(pos, 1.0); vec3 N = giro * pos, V = normalize(ojo - N);"
    + " float l = dot(N, sol), d = smoothstep(-0.08, 0.30, l), k = d * (1.0 - noche);"
    + " vec3 tono = mix(vec3(1.0), vec3(1.10, 0.92, 0.80), d * (1.0 - d) * 2.4) * (0.22 + 0.95 * max(l, 0.0)) / 0.961;"
    + " vDia = pow(tono, vec3(0.4545)) * k; vNoche = 1.0 - k;"
    + " float b = pow(1.0 - max(dot(N, V), 0.0), 3.2) * 0.75 * mix(0.05 + 0.80 * smoothstep(-0.2, 0.6, l), 0.62, noche);"
    + " vBorde = curva(vec3(0.22, 0.48, 1.0) * b); }";
  private static final String F_TIERRA =
      "precision mediump float; uniform sampler2D dia, osc; varying highp vec2 vUv; varying vec3 vDia, vBorde; varying float vNoche;"
    + "void main() { vec3 c = texture2D(dia, vUv).rgb * vDia + texture2D(osc, vUv).rgb * vNoche; gl_FragColor = vec4(c + vBorde * (1.0 - c), 1.0); }";
  private static final String F_NOCHE =
      "precision mediump float; uniform sampler2D osc; varying highp vec2 vUv; varying vec3 vDia, vBorde; varying float vNoche;"
    + "void main() { vec3 c = texture2D(osc, vUv).rgb; gl_FragColor = vec4(c + vBorde * (1.0 - c), 1.0); }";
  // Recorte de cerca: se funde en sus orillas y se enciende como una onda desde el centro del país
  private static final String V_RECORTE = CURVA +
      "uniform mat4 mvp; uniform mat3 giro; uniform vec3 ojo, centro; uniform vec4 onda; uniform vec2 escala;"
    + "attribute vec3 pos; attribute vec2 uv; varying vec2 vUv; varying mediump vec3 vBorde; varying mediump float vA;"
    + "void main() { vUv = uv * escala; gl_Position = mvp * vec4(pos, 1.0); vec3 N = giro * pos, V = normalize(ojo - N);"
    + " vec2 a = smoothstep(vec2(0.0), vec2(0.13), uv) * smoothstep(vec2(0.0), vec2(0.13), 1.0 - uv);"
    + " float q = length(pos - centro) / onda.y; vA = a.x * a.y * onda.z * mix(1.0 - smoothstep(onda.x * 1.5 - 0.35, onda.x * 1.5, q), 1.0, onda.w);"
    + " vBorde = curva(vec3(0.22, 0.48, 1.0) * pow(1.0 - max(dot(N, V), 0.0), 3.2) * 0.465); }";
  private static final String F_RECORTE =
      "precision mediump float; uniform sampler2D osc; varying highp vec2 vUv; varying vec3 vBorde; varying float vA;"
    + "void main() { vec3 c = texture2D(osc, vUv).rgb; gl_FragColor = vec4(c + vBorde * (1.0 - c), vA); }";
  // La atmósfera es un anillo que siempre rodea la silueta: no se pinta ni un punto de más
  private static final String V_AIRE =
      "uniform mat4 mvp; uniform vec3 n, e1, e2, sol; uniform float dist, tope, noche; attribute vec3 pos; varying mediump vec3 vC;"
    + "void main() { float h = max(tope * pos.z * pos.z - 0.004, 0.0), q = 1.0 + tope * pos.z * pos.z - 0.004, k = min(q / dist, 1.0);"
    + " vec3 u = n * k + (e1 * pos.x + e2 * pos.y) * sqrt(1.0 - k * k); gl_Position = mvp * vec4(u * q, 1.0);"
    + " float luz = mix(0.12 + 0.88 * smoothstep(-0.35, 0.55, dot(u, sol)), 0.6, noche);"
    + " vec3 c = vec3(0.16, 0.40, 1.0) * exp(-h * 34.0) * 0.85 + vec3(0.55, 0.80, 1.0) * exp(-h * 160.0) * 0.55;"
    + " vC = pow(c * luz, vec3(0.4545)) * (1.0 - smoothstep(0.75, 1.0, pos.z)); }";
  private static final String F_COLOR = "precision mediump float; varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }";
  private static final String V_ESTRELLA =
      "uniform mat4 mvp; attribute vec3 pos; attribute vec3 uv; varying mediump vec3 vC; void main() { vC = uv; gl_PointSize = 2.0; gl_Position = mvp * vec4(pos, 1.0); }";

  // ---------- ESTADO ----------
  private final AssetManager archivos;
  final ExecutorService lector = Executors.newSingleThreadExecutor();
  private int pTierra, pNoche, pRecorte, pAire, pEstrella, tDia, tNoche;
  private Malla esfera, aire, estrellas;
  private final Recorte[] recortes = {new Recorte(), new Recorte(), new Recorte(), new Recorte()};   // dos juegos: el que se ve y el que viene
  private int juego;
  int ancho = 1, alto = 1;
  List<Pais> paises = new ArrayList<>();
  Rotulos rotulos;
  final Vista vista = new Vista();
  private Vista desde, hasta;
  private double dLon, dLat, angulo;
  private long inicio, dura, previo, llegada, nace;
  private Pais elegido, saliente;
  private float noche, noche0, revelar;
  private volatile Pais pedido;
  private volatile boolean hayPedido;
  private boolean lista;
  Runnable alEstarListo = () -> { };
  interface Toque { void en(Pais pais, int lugar); }
  Toque alTocar = (p, l) -> { };
  volatile float prisa = 1;                        // para pruebas: acorta los vuelos
  /** Para pruebas: imágenes ya en la tarjeta gráfica y marcas a la vista. */
  volatile String revision = "";
  // El dedo
  volatile float dedoX, dedoY, pellizco = 1; volatile boolean tocando; private boolean libre; private volatile float[] golpe;
  // Medición
  private final int[] tiempos = new int[4000]; private int n; private String etiqueta = "reposo";
  volatile String medida = "";

  Planeta(AssetManager a) { archivos = a; }

  private static final class Malla { FloatBuffer v; ShortBuffer i; int bv, bi, n; }
  private static final class Recorte {
    int tex; Malla malla; float u, v; float[] centro = new float[3]; double radio = 1;
    ByteBuffer datos; int w, h, subido; volatile boolean llego; Pais de; long listoEn; boolean visible;
  }

  static float[] punto(double lon, double lat) {
    double c = Math.cos(lat * RAD);
    return new float[] {(float) (c * Math.sin(lon * RAD)), (float) Math.sin(lat * RAD), (float) (c * Math.cos(lon * RAD))};
  }

  // ---------- PREPARACIÓN ----------
  @Override public void onSurfaceCreated(GL10 g, EGLConfig c) {
    long t0 = System.nanoTime();
    pTierra = programa(V_TIERRA, F_TIERRA); pNoche = programa(V_TIERRA, F_NOCHE); pRecorte = programa(V_RECORTE, F_RECORTE);
    pAire = programa(V_AIRE, F_COLOR); pEstrella = programa(V_ESTRELLA, F_COLOR);
    esfera = rejilla(-180, -90, 360, 180, 144, 72);
    aire = anillo(120, 22);
    estrellas = cielo(1300);
    rotulos.crear();
    tDia = mundo("dia.jpg"); tNoche = mundo("noche.jpg");
    for (Recorte r : recortes) {
      r.tex = textura(false);
      GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, LADO, LADO, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null);
      r.malla = null; r.de = null; r.visible = false; r.llego = false;
    }
    if (elegido != null && !hayPedido) ir(elegido);     // si Android borró las imágenes al salir de la app, se vuelven a cargar
    GLES20.glClearColor(3 / 255f, 7 / 255f, 15 / 255f, 1);
    GLES20.glDisable(GLES20.GL_DEPTH_TEST);
    GLES20.glEnable(GLES20.GL_CULL_FACE);
    Log.i("Globo", "preparado en " + (System.nanoTime() - t0) / 1000000 + " ms, " + GLES20.glGetString(GLES20.GL_RENDERER));
    previo = nace = System.nanoTime();
    alEstarListo.run();
  }

  @Override public void onSurfaceChanged(GL10 g, int w, int h) {
    ancho = w; alto = h;
    GLES20.glViewport(0, 0, w, h);
    Vista v = vistaDe(elegido);
    if (!lista) { copiar(v); lista = true; } else if (desde == null) { vista.d = v.d; vista.cx = v.cx; vista.cy = v.cy; }
  }
  private void copiar(Vista v) { vista.lon = v.lon; vista.lat = v.lat; vista.d = v.d; vista.cx = v.cx; vista.cy = v.cy; }

  static int programa(String v, String f) {
    int p = GLES20.glCreateProgram();
    for (int k = 0; k < 2; k++) {
      int s = GLES20.glCreateShader(k == 0 ? GLES20.GL_VERTEX_SHADER : GLES20.GL_FRAGMENT_SHADER);
      // «highp» no existe en los puntos de esta tarjeta, pero las coordenadas sin tocar conservan precisión completa
      GLES20.glShaderSource(s, k == 0 ? v : f.replace("varying highp vec2 vUv", "\n#ifdef GL_FRAGMENT_PRECISION_HIGH\nvarying highp vec2 vUv\n#else\nvarying mediump vec2 vUv\n#endif\n"));
      GLES20.glCompileShader(s);
      int[] ok = new int[1];
      GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0);
      if (ok[0] == 0) throw new RuntimeException(GLES20.glGetShaderInfoLog(s));
      GLES20.glAttachShader(p, s);
    }
    GLES20.glBindAttribLocation(p, 0, "pos");
    GLES20.glBindAttribLocation(p, 1, "uv");
    GLES20.glLinkProgram(p);
    int[] ok = new int[1];
    GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0);
    if (ok[0] == 0) throw new RuntimeException(GLES20.glGetProgramInfoLog(p));
    return p;
  }

  private static int textura(boolean niveles) {
    int[] t = new int[1];
    GLES20.glGenTextures(1, t, 0);
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t[0]);
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, niveles ? GLES20.GL_LINEAR_MIPMAP_NEAREST : GLES20.GL_LINEAR);
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
    return t[0];
  }

  private int mundo(String nombre) {
    int t = textura(true);
    try (InputStream e = archivos.open("planeta/" + nombre)) {
      Bitmap b = BitmapFactory.decodeStream(e);
      GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
      b.recycle();
      GLES20.glGenerateMipmap(GLES20.GL_TEXTURE_2D);
    } catch (Exception e) { throw new RuntimeException(e); }
    return t;
  }

  private static Malla malla(float[] v, short[] i) {
    Malla m = new Malla();
    int[] b = new int[2];
    GLES20.glGenBuffers(2, b, 0);
    FloatBuffer f = ByteBuffer.allocateDirect(v.length * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().put(v);
    f.position(0);
    GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, m.bv = b[0]);
    GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, v.length * 4, f, GLES20.GL_STATIC_DRAW);
    if (i != null) {
      ShortBuffer s = ByteBuffer.allocateDirect(i.length * 2).order(ByteOrder.nativeOrder()).asShortBuffer().put(i);
      s.position(0);
      GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, m.bi = b[1]);
      GLES20.glBufferData(GLES20.GL_ELEMENT_ARRAY_BUFFER, i.length * 2, s, GLES20.GL_STATIC_DRAW);
      m.n = i.length;
    }
    return m;
  }
  private static void borrar(Malla m) { if (m != null) GLES20.glDeleteBuffers(2, new int[] {m.bv, m.bi}, 0); }

  /** Pedazo de esfera entre dos longitudes y dos latitudes. */
  private static Malla rejilla(double x0, double y0, double w, double h, int nx, int ny) {
    float[] v = new float[(nx + 1) * (ny + 1) * 5];
    short[] ind = new short[nx * ny * 6];
    int k = 0, q = 0;
    for (int j = 0; j <= ny; j++) for (int i = 0; i <= nx; i++) {
      float[] p = punto(x0 + w * i / nx, y0 + h * j / ny);
      v[k++] = p[0]; v[k++] = p[1]; v[k++] = p[2]; v[k++] = (float) i / nx; v[k++] = 1 - (float) j / ny;
      if (i < nx && j < ny) {
        int a = j * (nx + 1) + i, b = a + nx + 1;
        for (int s : new int[] {a, a + 1, b + 1, a, b + 1, b}) ind[q++] = (short) s;
      }
    }
    return malla(v, ind);
  }

  private static Malla anillo(int nx, int ny) {
    float[] v = new float[(nx + 1) * (ny + 1) * 5];
    short[] ind = new short[nx * ny * 6];
    int k = 0, q = 0;
    for (int j = 0; j <= ny; j++) for (int i = 0; i <= nx; i++) {
      double a = 2 * Math.PI * i / nx;
      v[k++] = (float) Math.cos(a); v[k++] = (float) Math.sin(a); v[k++] = (float) j / ny; k += 2;
      if (i < nx && j < ny) {
        int p = j * (nx + 1) + i, b = p + nx + 1;
        for (int s : new int[] {p, b, b + 1, p, b + 1, p + 1}) ind[q++] = (short) s;
      }
    }
    return malla(v, ind);
  }

  private static Malla cielo(int cuantas) {
    float[] v = new float[cuantas * 6];
    java.util.Random z = new java.util.Random(7);
    for (int i = 0; i < cuantas; i++) {
      double h = z.nextDouble() * 2 - 1, a = z.nextDouble() * 2 * Math.PI, r = Math.sqrt(1 - h * h), t = z.nextDouble();
      float b = (float) (0.16 + 0.84 * Math.pow(z.nextDouble(), 7));
      float[] e = {(float) (20 * r * Math.cos(a)), (float) (20 * r * Math.sin(a)), (float) (20 * h), (float) (b * (0.82 + 0.18 * t)), b * 0.92f, (float) (b * (1 - 0.15 * t))};
      System.arraycopy(e, 0, v, i * 6, 6);
    }
    Malla m = malla(v, null);
    m.n = cuantas;
    return m;
  }

  // ---------- ENCUADRE ----------
  static double suave(double a, double b, double v) { double t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  static double mezcla(double a, double b, double t) { return a + (b - a) * t; }
  static double giroCorto(double de, double a) { return ((a - de + 540) % 360 + 360) % 360 - 180; }

  private Vista vistaDe(Pais p) {
    // Con país, la información ocupa la izquierda y el planeta se corre a la derecha
    double zx = p == null ? ancho * 0.36 : ancho * PANEL, zw = ancho - zx, zy = p == null ? alto * 0.04 : alto * 0.07, zh = p == null ? alto * 0.92 : alto * 0.78;
    double base = Math.tan(FOV / 2 * RAD), ty = base * zh / alto, tx = base * zw / alto;
    double entero = 1 / Math.sin(Math.atan(Math.min(tx, ty))) - 1;
    Vista v = new Vista();
    v.cx = zx + zw / 2; v.cy = zy + zh / 2; v.d = entero;
    if (p == null) return v;
    double lat = (p.caja[1] + p.caja[3]) / 2, ax = (p.caja[2] - p.caja[0]) / 2 * Math.cos(lat * RAD), ay = (p.caja[3] - p.caja[1]) / 2;
    double tam = Math.max(ax, ay), min = tam < 0.25 ? 0.9 : tam < 0.5 ? 1.8 : 2.4;
    v.lon = (p.caja[0] + p.caja[2]) / 2; v.lat = lat;
    v.d = Math.min(Math.max(cabe(Math.max(ax * 1.22, min), tx), cabe(Math.max(ay * 1.22, min), ty)), entero * 1.02);
    return v;
  }
  private static double cabe(double a, double t) { a = Math.min(a, 90) * RAD; return Math.sin(a) / t - (1 - Math.cos(a)); }

  private final float[] giro4 = new float[16], tmp = new float[16], ver = new float[16], proy = new float[16], vp = new float[16], mvp = new float[16], giro3 = new float[9], ojo = new float[3];

  private void colocar(double desvio) {
    double i = mezcla(43, 0, suave(0.12, 1.7, vista.d)) * RAD, d = vista.d;
    Matrix.setRotateM(giro4, 0, (float) vista.lat, 1, 0, 0);
    Matrix.setRotateM(tmp, 0, (float) -vista.lon, 0, 1, 0);
    Matrix.multiplyMM(ver, 0, giro4, 0, tmp, 0);
    System.arraycopy(ver, 0, giro4, 0, 16);
    for (int c = 0; c < 3; c++) for (int f = 0; f < 3; f++) giro3[c * 3 + f] = giro4[c * 4 + f];
    ojo[0] = (float) (d * Math.sin(i) * Math.sin(desvio)); ojo[1] = (float) (-d * Math.sin(i) * Math.cos(desvio)); ojo[2] = (float) (1 + d * Math.cos(i));
    Matrix.setLookAtM(ver, 0, ojo[0], ojo[1], ojo[2], 0, 0, 1, 0, 1, 0);
    Matrix.perspectiveM(proy, 0, FOV, (float) ancho / alto, (float) Math.max(0.004, d * 0.15), 60);
    proy[8] -= (float) (2 * (vista.cx - ancho / 2.0) / ancho);
    proy[9] += (float) (2 * (vista.cy - alto / 2.0) / alto);
    Matrix.multiplyMM(vp, 0, proy, 0, ver, 0);
    Matrix.multiplyMM(mvp, 0, vp, 0, giro4, 0);
  }

  // ---------- PAÍS ELEGIDO ----------
  /** Se puede llamar desde cualquier hilo. */
  void ir(Pais p) { pedido = p; hayPedido = true; }
  void tocar(float x, float y) { golpe = new float[] {x, y}; }

  /** Dónde cae una coordenada en la pantalla; false si está detrás del horizonte. */
  boolean enPantalla(float lon, float lat, float[] q) {
    float[] p = punto(lon, lat);
    float x = giro4[0] * p[0] + giro4[4] * p[1] + giro4[8] * p[2], y = giro4[1] * p[0] + giro4[5] * p[1] + giro4[9] * p[2], z = giro4[2] * p[0] + giro4[6] * p[1] + giro4[10] * p[2];
    float vx = ojo[0] - x, vy = ojo[1] - y, vz = ojo[2] - z;
    if ((x * vx + y * vy + z * vz) / Matrix.length(vx, vy, vz) < 0.12f) return false;
    float w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    q[0] = ((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w + 1) / 2 * ancho;
    q[1] = (1 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w) / 2 * alto;
    return true;
  }

  private Pais paisEn(float x, float y) {
    float[] inv = new float[16], a = new float[4], b = new float[4];
    if (!Matrix.invertM(inv, 0, mvp, 0)) return null;
    float nx = 2 * x / ancho - 1, ny = 1 - 2 * y / alto;
    Matrix.multiplyMV(a, 0, inv, 0, new float[] {nx, ny, -1, 1}, 0);
    Matrix.multiplyMV(b, 0, inv, 0, new float[] {nx, ny, 0.9f, 1}, 0);
    double[] o = new double[3], d = new double[3];
    double l = 0, od = 0, oo = 0;
    for (int i = 0; i < 3; i++) { o[i] = a[i] / a[3]; d[i] = b[i] / b[3] - o[i]; l += d[i] * d[i]; }
    l = Math.sqrt(l);
    for (int i = 0; i < 3; i++) { d[i] /= l; od += o[i] * d[i]; oo += o[i] * o[i]; }
    double disc = od * od - oo + 1;
    if (disc < 0) return null;
    double t = -od - Math.sqrt(disc);
    double lat = Math.asin(Math.max(-1, Math.min(1, o[1] + t * d[1]))) / RAD * 100, lon = Math.atan2(o[0] + t * d[0], o[2] + t * d[2]) / RAD * 100;
    Pais cerca = null; double menos = 0.6 + vista.d * 1.2;       // las islas pequeñas se aciertan aunque el dedo caiga al lado
    for (Pais p : paises) {
      boolean dentro = false;
      for (short[] r : p.anillos) for (int i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
        if ((r[i + 1] > lat) != (r[j + 1] > lat) && lon < (double) (r[j] - r[i]) * (lat - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) dentro = !dentro;
      if (dentro) return p;
      double dx = giroCorto(p.etiqueta[0], lon / 100) * Math.cos(lat / 100 * RAD), q = Math.hypot(dx, p.etiqueta[1] - lat / 100);
      if (p.caja[3] - p.caja[1] < 4 && q < menos) { menos = q; cerca = p; }
    }
    return cerca;
  }

  private void salir(Pais p, long ahora) {
    saliente = elegido; elegido = p; libre = false; rotulos.quitar();
    desde = new Vista(vista); hasta = vistaDe(p);
    if (p == null) { hasta.lon = desde.lon + 40; hasta.lat = 12; }
    dLon = giroCorto(desde.lon, hasta.lon); dLat = hasta.lat - desde.lat;
    angulo = Math.hypot(dLon * Math.cos((desde.lat + hasta.lat) / 2 * RAD), dLat);
    inicio = ahora; dura = (long) ((1900 + 1700 * Math.min(1, angulo / 110)) * 1e6 / prisa);
    noche0 = noche;
    cerrarMedida("vuelo " + (p == null ? "al mundo" : p.nombre));
    juego = 1 - juego;
    for (int k = 0; k < 2; k++) {
      Recorte r = recortes[juego * 2 + k];
      synchronized (r) { r.visible = false; r.llego = false; r.subido = 0; r.de = p; }
    }
    revelar = 0;
    if (p == null) return;
    int j = juego;
    lector.execute(() -> { cargar(recortes[j * 2], p, p.amplia, "_n"); cargar(recortes[j * 2 + 1], p, p.justa, "_d"); });
  }

  private void cargar(Recorte r, Pais p, float[] caja, String cual) {
    if (caja == null || r.de != p) return;
    try (InputStream e = archivos.open("planeta/" + p.archivo + cual + ".jpg")) {
      Bitmap b = BitmapFactory.decodeStream(e);
      if (r.datos == null) r.datos = ByteBuffer.allocateDirect(LADO * LADO * 4).order(ByteOrder.nativeOrder());
      r.datos.clear();
      b.copyPixelsToBuffer(r.datos);
      synchronized (r) {
        if (r.de != p) return;        // ya se pidió otro país
        r.w = b.getWidth(); r.h = b.getHeight();
        r.llego = true;
      }
      b.recycle();
    } catch (Exception e) { Log.e("Globo", p.iso + cual, e); }
  }

  /** Sube como mucho una franja por cuadro. */
  private void subir(long ahora) {
    for (int k = 0; k < 2; k++) {
      Recorte r = recortes[juego * 2 + k];
      if (!r.llego || r.visible) continue;
      GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, r.tex);
      int filas = Math.min(FRANJA, r.h - r.subido);
      r.datos.position(r.subido * r.w * 4);
      GLES20.glTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, r.subido, r.w, filas, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, r.datos);
      r.subido += filas;
      if (r.subido < r.h) return;
      float[] c = k == 0 ? r.de.amplia : r.de.justa;
      borrar(r.malla);
      r.malla = rejilla(c[0], c[1], c[2], c[3], 40, 40);
      r.u = (r.w - 0.5f) / LADO; r.v = (r.h - 0.5f) / LADO;
      float[] q = r.de.caja;
      double lat = (q[1] + q[3]) / 2;
      r.centro = punto((q[0] + q[2]) / 2, lat);
      r.radio = Math.max(0.8, Math.hypot((q[2] - q[0]) / 2 * Math.cos(lat * RAD), (q[3] - q[1]) / 2)) * RAD;
      r.listoEn = ahora; r.visible = true;
      return;
    }
  }

  // ---------- CADA CUADRO ----------
  private double sx = -1, sy; private boolean porRotular;
  @Override public void onDrawFrame(GL10 g) {
    long ahora = System.nanoTime();
    int us = (int) ((ahora - previo) / 1000);
    double paso = Math.min(0.05, us / 1e6);
    previo = ahora;
    if (n < tiempos.length) tiempos[n++] = us;
    if (hayPedido) { hayPedido = false; salir(pedido, ahora); }
    subir(ahora);
    double desvio = 0;
    if (desde != null) {
      double t = Math.min(1, (ahora - inicio) / (double) dura), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
      double alt = 2.3 * suave(8, 75, angulo), d = Math.exp(mezcla(Math.log(desde.d), Math.log(hasta.d), e));
      vista.lon = desde.lon + dLon * e; vista.lat = desde.lat + dLat * e;
      vista.d = d + Math.max(0, alt - d) * Math.pow(Math.max(0, Math.sin(Math.PI * e)), 1.4);
      vista.cx = mezcla(desde.cx, hasta.cx, e); vista.cy = mezcla(desde.cy, hasta.cy, e);
      noche = (float) mezcla(noche0, elegido != null ? 1 : 0, suave(0.1, 0.75, t));
      if (t > 0.72) revelar = (float) suave(0, 1, (t - 0.72) / 0.28) * 0.35f;
      if (t >= 1) {
        desde = null; saliente = null; llegada = ahora;
        cerrarMedida(elegido == null ? "mundo quieto" : elegido.nombre + " quieto");
        if (elegido != null) porRotular = true;
      }
    } else if (elegido != null) {
      revelar = (float) Math.min(1, revelar + paso * 0.62);
      double s = (ahora - llegada) / 1e6;
      if (!libre) desvio = Math.sin(s / 5200) * 0.11 * suave(0, 2500, s);
    } else if (!tocando) vista.lon += paso * 3.4;
    mover();
    colocar(desvio);
    if (porRotular) { porRotular = false; colocar(0); rotulos.preparar(elegido); colocar(desvio); }
    float[] t = golpe;
    if (t != null) {
      golpe = null;
      int l = rotulos.tocado(t[0], t[1]);
      Pais p = l >= 0 || desde != null ? null : paisEn(t[0], t[1]);
      if (l >= 0 || p != null) alTocar.en(p, l);
    }
    dibujar(ahora);
    rotulos.dibujar(ahora, desde != null);
    if (prisa > 1 && elegido != null && desde == null) revision = elegido.archivo + "|" + (elegido.amplia == null || recortes[juego * 2].visible ? 1 : 0) + "|" + (recortes[juego * 2 + 1].visible ? 1 : 0) + "|" + rotulos.resumen();
  }

  private void mover() {
    float z = pellizco; pellizco = 1;
    if (z != 1 && desde == null) { vista.d = Math.max(0.10, Math.min(4.2, vista.d / z)); if (elegido != null) libre = true; }
    if (!tocando || desde != null) { sx = -1; if (elegido == null) libre = false; return; }
    double x = dedoX, y = dedoY;
    if (sx >= 0 && (x != sx || y != sy)) {
      double k = 2 * Math.tan(FOV / 2 * RAD) * Math.min(vista.d, 2.4) / alto / RAD;
      vista.lon -= (x - sx) * k / Math.max(0.3, Math.cos(vista.lat * RAD));
      vista.lat = Math.max(-85, Math.min(85, vista.lat + (y - sy) * k));
      libre = true;
    }
    sx = x; sy = y;
  }

  private static int u(int p, String n) { return GLES20.glGetUniformLocation(p, n); }
  private void usar(int p, float[] matriz) { GLES20.glUseProgram(p); GLES20.glUniformMatrix4fv(u(p, "mvp"), 1, false, matriz, 0); }
  private static void atar(Malla m, int segundo) {
    int paso = segundo == 3 ? 24 : 20;
    GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, m.bv);
    GLES20.glEnableVertexAttribArray(0); GLES20.glEnableVertexAttribArray(1);
    GLES20.glVertexAttribPointer(0, 3, GLES20.GL_FLOAT, false, paso, 0);
    GLES20.glVertexAttribPointer(1, segundo, GLES20.GL_FLOAT, false, paso, 12);
    if (m.bi != 0) GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, m.bi);
  }
  private static void imagen(int unidad, int t) { GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + unidad); GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t); }
  static final float[] SOL = {-0.8219f, 0.3699f, 0.4315f};

  private void dibujar(long ahora) {
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
    usar(pEstrella, vp);
    atar(estrellas, 3);
    GLES20.glDrawArrays(GLES20.GL_POINTS, 0, estrellas.n);

    // Atmósfera
    GLES20.glEnable(GLES20.GL_BLEND);
    GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE);
    GLES20.glDisable(GLES20.GL_CULL_FACE);
    float D = Matrix.length(ojo[0], ojo[1], ojo[2]), nx = ojo[0] / D, ny = ojo[1] / D, nz = ojo[2] / D;
    float l = (float) Math.hypot(ny, nz), ay = nz / l, az = -ny / l;                 // eje perpendicular, desde (1,0,0)
    usar(pAire, vp);
    GLES20.glUniform3f(u(pAire, "n"), nx, ny, nz);
    GLES20.glUniform3f(u(pAire, "e1"), 0, ay, az);
    GLES20.glUniform3f(u(pAire, "e2"), ny * az - nz * ay, -nx * az, nx * ay);
    GLES20.glUniform3fv(u(pAire, "sol"), 1, SOL, 0);
    GLES20.glUniform1f(u(pAire, "dist"), D);
    GLES20.glUniform1f(u(pAire, "tope"), Math.min(0.25f, (D - 1) * 0.98f));
    GLES20.glUniform1f(u(pAire, "noche"), noche);
    atar(aire, 2);
    GLES20.glDrawElements(GLES20.GL_TRIANGLES, aire.n, GLES20.GL_UNSIGNED_SHORT, 0);
    GLES20.glEnable(GLES20.GL_CULL_FACE);
    GLES20.glDisable(GLES20.GL_BLEND);

    // Planeta. De noche basta una imagen en vez de dos
    int p = noche >= 0.999f ? pNoche : pTierra;
    usar(p, mvp);
    GLES20.glUniformMatrix3fv(u(p, "giro"), 1, false, giro3, 0);
    GLES20.glUniform3fv(u(p, "ojo"), 1, ojo, 0);
    GLES20.glUniform3fv(u(p, "sol"), 1, SOL, 0);
    GLES20.glUniform1f(u(p, "noche"), noche);
    if (p == pTierra) { GLES20.glUniform1i(u(p, "dia"), 1); imagen(1, tDia); }
    GLES20.glUniform1i(u(p, "osc"), 0);
    imagen(0, tNoche);
    atar(esfera, 2);
    GLES20.glDrawElements(GLES20.GL_TRIANGLES, esfera.n, GLES20.GL_UNSIGNED_SHORT, 0);

    // Recortes: el juego que se va se apaga al empezar el vuelo; el nuevo aparece al llegar
    GLES20.glEnable(GLES20.GL_BLEND);
    GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA);
    float apaga = desde == null ? 0 : (float) Math.max(0, 1 - (ahora - inicio) / 420e6);
    if (saliente != null && apaga > 0) for (int k = 0; k < 2; k++) recorte(recortes[(1 - juego) * 2 + k], apaga, 1, 1);
    if (elegido != null) {
      double t = desde == null ? 1 : (ahora - inicio) / (double) dura;
      Recorte a = recortes[juego * 2], b = recortes[juego * 2 + 1];
      if (t > 0.45) recorte(a, (float) (suave(0.45, 0.8, t) * suave(0, 500e6, ahora - a.listoEn)), 1, 1);
      if (revelar > 0) recorte(b, 1, revelar, revelar >= 1 ? 1 : 0);
    }
    GLES20.glDisable(GLES20.GL_BLEND);
  }

  private void recorte(Recorte r, float fuerza, float onda, float entero) {
    if (!r.visible || fuerza <= 0) return;
    usar(pRecorte, mvp);
    GLES20.glUniformMatrix3fv(u(pRecorte, "giro"), 1, false, giro3, 0);
    GLES20.glUniform3fv(u(pRecorte, "ojo"), 1, ojo, 0);
    GLES20.glUniform3fv(u(pRecorte, "centro"), 1, r.centro, 0);
    GLES20.glUniform4f(u(pRecorte, "onda"), onda, (float) r.radio, fuerza, entero);
    GLES20.glUniform2f(u(pRecorte, "escala"), r.u, r.v);
    GLES20.glUniform1i(u(pRecorte, "osc"), 0);
    imagen(0, r.tex);
    atar(r.malla, 2);
    GLES20.glDrawElements(GLES20.GL_TRIANGLES, r.malla.n, GLES20.GL_UNSIGNED_SHORT, 0);
  }

  // El promedio engaña: lo que se nota son los tirones, por eso también el 95 % y el peor
  private void cerrarMedida(String siguiente) {
    if (n > 20) {
      int[] t = Arrays.copyOfRange(tiempos, 1, n);
      long s = 0; for (int x : t) s += x;
      Arrays.sort(t);
      medida = String.format(java.util.Locale.US, "%s: %.0f fps, 95%% %.0f ms, peor %.0f ms (%d)", etiqueta, 1e6 * t.length / s, t[(int) (t.length * 0.95)] / 1000.0, t[t.length - 1] / 1000.0, t.length);
      Log.i("Globo", medida);
    }
    n = 0; etiqueta = siguiente;
  }
}
