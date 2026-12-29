package org.globo.guia;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.graphics.drawable.GradientDrawable;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import android.os.Handler;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.File;

/** Une todo: planeta, información, voz y globo. */
public final class Pantalla extends Activity {
  static final int COMPLETA = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
      | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
  private static final int CAMBIO_DE_FOTO = 8000;
  private Datos datos;
  private GLSurfaceView lienzo;
  private Planeta planeta;
  private Voz voz;
  private Enlace enlace;
  private FichaVista ficha;
  private View velo, punto;
  private Ui.Micro micro;
  private LinearLayout hablar, dicho;
  private TextView invitacion, frase, estado, mundo;
  private Datos.Ficha actual;
  private int lugar;
  private Planeta.Pais encuadre;      // lo que mira la cámara: el país o un lugar suyo que queda lejos
  private boolean oyendo;
  private Runnable alCambiarGlobo = () -> { };
  private final Handler reloj = new Handler();
  private final Runnable paseo = this::siguienteFoto;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    getWindow().setBackgroundDrawable(null);
    getWindow().getDecorView().setSystemUiVisibility(COMPLETA);
    Ui.abrir(this);
    try { datos = new Datos(this); } catch (Exception e) { throw new RuntimeException(e); }

    planeta = new Planeta(getAssets());
    planeta.paises = datos.paises;
    planeta.rotulos = new Rotulos(planeta, Ui.k, Ui.medio, Ui.fuerte);
    planeta.alTocar = (p, l) -> runOnUiThread(() -> { if (l >= 0) verLugar(l, true); else if (actual == null || encuadre != p) ir(datos.porIso.get(p.iso)); });
    FrameLayout raiz = new FrameLayout(this);
    lienzo = lienzo();
    raiz.addView(lienzo);
    velo = new Ui.Velo(this); velo.setAlpha(0); raiz.addView(velo);

    invitacion = Ui.letra(this, 74, Ui.titulos, Ui.TEXTO);
    invitacion.setText("Di el\nnombre de\nun país"); invitacion.setLineSpacing(0, 0.84f); invitacion.setLetterSpacing(-0.02f);
    FrameLayout.LayoutParams pi = new FrameLayout.LayoutParams(-2, -2, Gravity.LEFT | Gravity.CENTER_VERTICAL); pi.leftMargin = Ui.dp(28); pi.bottomMargin = Ui.dp(70); raiz.addView(invitacion, pi);

    ficha = new FichaVista(this, (i, dedo) -> verLugar(i, dedo));
    ficha.setAlpha(0); ficha.setVisibility(View.INVISIBLE);
    raiz.addView(ficha, new FrameLayout.LayoutParams(Math.round(getResources().getDisplayMetrics().widthPixels * (Planeta.PANEL - 0.005f)), -1));

    LinearLayout barra = new LinearLayout(this); barra.setGravity(Gravity.CENTER_VERTICAL);
    mundo = enlaceBarra(barra, "Ver el mundo", v -> verMundo()); mundo.setVisibility(View.GONE);
    enlaceBarra(barra, "Ángulos", v -> alCambiarGlobo = Paneles.angulos(this, datos, enlace, () -> { alCambiarGlobo = () -> { }; }));
    punto = new View(this); LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(Ui.dp(10), Ui.dp(10)); pp.leftMargin = Ui.dp(12); pp.rightMargin = Ui.dp(8); barra.addView(punto, pp);
    estado = Ui.letra(this, 16, Ui.texto, 0xFFCDDAEA); barra.addView(estado);
    FrameLayout.LayoutParams pb = new FrameLayout.LayoutParams(-2, -2, Gravity.RIGHT | Gravity.TOP); pb.setMargins(0, Ui.dp(6), Ui.dp(24), 0); raiz.addView(barra, pb);

    hablar = new LinearLayout(this); hablar.setGravity(Gravity.CENTER_VERTICAL);
    micro = new Ui.Micro(this); micro.setOnClickListener(v -> tocarMicro()); hablar.addView(micro, new LinearLayout.LayoutParams(Ui.dp(104), Ui.dp(104)));
    dicho = new LinearLayout(this); dicho.setOrientation(LinearLayout.VERTICAL);
    frase = Ui.letra(this, 19, Ui.medio, Ui.TEXTO); frase.setShadowLayer(Ui.dp(5), 0, 0, 0xFF03070F); frase.setMaxLines(2); dicho.addView(frase);
    TextView lista = Ui.letra(this, 17, Ui.fuerte, Ui.LUZ); lista.setText("Elegir en la lista"); lista.setPadding(0, Ui.dp(9), Ui.dp(20), Ui.dp(9)); lista.setShadowLayer(Ui.dp(5), 0, 0, 0xFF03070F);
    lista.setOnClickListener(v -> Paneles.paises(this, datos.fichas, this::ir)); dicho.addView(lista);
    LinearLayout.LayoutParams pd = new LinearLayout.LayoutParams(Ui.dp(236), -2); pd.leftMargin = Ui.dp(2); hablar.addView(dicho, pd);
    raiz.addView(hablar, new FrameLayout.LayoutParams(-2, -2)); colocarHablar(false);

    TextView nasa = Ui.letra(this, 11, Ui.texto, 0xC0A9BBD1); nasa.setText("Imágenes de la Tierra: NASA");
    FrameLayout.LayoutParams pn = new FrameLayout.LayoutParams(-2, -2, Gravity.RIGHT | Gravity.BOTTOM); pn.setMargins(0, 0, Ui.dp(24), Ui.dp(5)); raiz.addView(nasa, pn);
    setContentView(raiz);

    frase.setText("Preparando la voz…"); micro.setAlpha(0.45f);
    requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
    voz = new Voz(this, datos.gramatica, (c, t) -> runOnUiThread(() -> oir(c, t)));
    enlace = new Enlace(this, (c, t) -> runOnUiThread(() -> globo(c, t)));
    globo("buscando", "");
  }

  private GLSurfaceView lienzo() {
    GLSurfaceView l = new GLSurfaceView(this);
    l.setEGLContextClientVersion(2);
    l.setEGLConfigChooser((egl, d) -> {
      javax.microedition.khronos.egl.EGLConfig[] c = new javax.microedition.khronos.egl.EGLConfig[1];
      int[] n = new int[1];
      for (int m : new int[] {4, 0}) {   // suavizado de bordes: en esta tarjeta casi no cuesta
        egl.eglChooseConfig(d, new int[] {0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3040, 4, 0x3032, m > 0 ? 1 : 0, 0x3031, m, 0x3038}, c, 1, n);
        if (n[0] > 0) return c[0];
      }
      throw new RuntimeException("Sin configuración gráfica");
    });
    l.setPreserveEGLContextOnPause(true);
    l.setRenderer(planeta);
    ScaleGestureDetector zoom = new ScaleGestureDetector(this, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
      @Override public boolean onScale(ScaleGestureDetector g) { planeta.pellizco *= g.getScaleFactor(); return true; }
    });
    float[] bajo = new float[3];
    l.setOnTouchListener((v, e) -> {
      zoom.onTouchEvent(e);
      int a = e.getActionMasked();
      if (a == MotionEvent.ACTION_DOWN) { bajo[0] = e.getX(); bajo[1] = e.getY(); bajo[2] = 1; planeta.tocando = false; }
      if (a == MotionEvent.ACTION_POINTER_DOWN) bajo[2] = 2;
      if (bajo[2] == 1 && Math.hypot(e.getX() - bajo[0], e.getY() - bajo[1]) > Ui.dp(9)) { bajo[2] = 3; pausar(); }
      planeta.dedoX = e.getX(); planeta.dedoY = e.getY();
      if (bajo[2] == 3) planeta.tocando = true;
      if (bajo[2] == 2) planeta.tocando = false;
      if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) { planeta.tocando = false; if (bajo[2] == 1 && a == MotionEvent.ACTION_UP) planeta.tocar(e.getX(), e.getY()); }
      return true;
    });
    return l;
  }
  private TextView enlaceBarra(LinearLayout b, String t, View.OnClickListener a) {
    TextView v = Ui.letra(this, 16, Ui.texto, 0xFFCDDAEA); v.setText(t); v.setPadding(Ui.dp(12), Ui.dp(14), Ui.dp(12), Ui.dp(14)); v.setOnClickListener(a); b.addView(v); return v;
  }
  private void colocarHablar(boolean conPais) {
    FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) hablar.getLayoutParams();
    p.gravity = Gravity.BOTTOM | (conPais ? Gravity.RIGHT : Gravity.LEFT);
    p.setMargins(conPais ? 0 : Ui.dp(14), 0, conPais ? Ui.dp(8) : 0, Ui.dp(12));
    hablar.setLayoutParams(p);
  }
  private static void fundir(View v, boolean ver) {
    if (ver) v.setVisibility(View.VISIBLE);
    v.animate().alpha(ver ? 1 : 0).setDuration(ver ? 900 : 350).withEndAction(() -> { if (!ver) v.setVisibility(View.INVISIBLE); });
  }

  // ---------- PAÍS ----------
  private void ir(Datos.Ficha f) {
    boolean primero = actual == null;
    actual = f; lugar = 0;
    planeta.ir(encuadre = f.pais);
    planeta.rotulos.activo = 0;
    if (primero) { colocarHablar(true); fundir(invitacion, false); fundir(velo, true); mundo.setVisibility(View.VISIBLE); }
    frase.setText("Toca el micrófono y di otro país");
    ficha.animate().cancel(); ficha.setAlpha(0); ficha.setVisibility(View.VISIBLE);
    ficha.mostrar(f);
    ficha.animate().alpha(1).setDuration(800).setStartDelay(150);
    int i = 0; while (i < f.lugares.length && !f.lugares[i].foto) i++;
    if (i == f.lugares.length) i = 0;
    lugar = i; planeta.rotulos.activo = i;
    ficha.verLugar(i);
    mandarGlobo();
    reloj.removeCallbacks(paseo);
    reloj.postDelayed(paseo, CAMBIO_DE_FOTO + 4000);
  }
  private void mandarGlobo() { if (actual != null) { enlace.mandar(String.valueOf(datos.angulo(Datos.indice(actual.continente)))); globo("orden", ""); } }

  private void verLugar(int i, boolean dedo) {
    if (actual == null) return;
    if (dedo) pausar();
    // Si el lugar queda fuera del encuadre (Galápagos), la cámara va hasta allá y luego vuelve
    Planeta.Pais a = actual.lugares[i].lejos != null ? actual.lugares[i].lejos : actual.pais;
    lugar = i;
    planeta.rotulos.activo = i;
    ficha.verLugar(i);
    if (encuadre != a) planeta.ir(encuadre = a);
  }
  private void pausar() { reloj.removeCallbacks(paseo); }
  private void siguienteFoto() {
    if (actual == null) return;
    int n = actual.lugares.length;
    for (int k = 1; k < n; k++) { int i = (lugar + k) % n; if (actual.lugares[i].foto) { verLugar(i, false); break; } }
    reloj.postDelayed(paseo, CAMBIO_DE_FOTO + (actual.lugares[lugar].lejos != null ? 3000 : 0));
  }
  private void verMundo() {
    if (actual == null) return;
    actual = null; pausar();
    planeta.ir(null);
    fundir(ficha, false); fundir(velo, false); fundir(invitacion, true);
    mundo.setVisibility(View.GONE); colocarHablar(false);
    frase.setText(voz.lista() ? "Toca el micrófono y habla" : "Preparando la voz…");
    globo(enlace.conectado() ? "llego" : "", estado.getText().toString());
  }
  @Override public void onBackPressed() { if (actual != null) verMundo(); else super.onBackPressed(); }

  // ---------- VOZ ----------
  private void tocarMicro() { if (!voz.lista()) return; if (oyendo) voz.parar(); else voz.escuchar(); }
  private void oir(String clase, String t) {
    if (!clase.equals("parcial") && !clase.equals("nivel")) Log.i("Globo", "voz " + clase + ": " + t);
    switch (clase) {
      case "lista": micro.setAlpha(1); frase.setText(actual == null ? "Toca el micrófono y habla" : "Toca el micrófono y di otro país"); break;
      case "oyendo": oyendo = true; micro.oyendo(true); frase.setText("Te escucho. Di un país"); break;
      case "nivel": micro.nivel(Float.parseFloat(t)); break;
      case "parcial": Datos.Ficha q = datos.buscar(t); if (q != null) frase.setText("«" + q.pais.nombre + "»"); break;
      case "dicho": Datos.Ficha f = datos.buscar(t); if (f != null) ir(f); else frase.setText("No reconocí el país. Prueba otra vez"); break;
      case "nada": frase.setText("No te oí. Toca y prueba otra vez"); break;
      case "error": frase.setText(t + ". Elige en la lista"); break;
      case "fin": oyendo = false; micro.oyendo(false); break;
    }
  }

  // ---------- GLOBO ----------
  private void globo(String clase, String t) {
    int color = 0; String s;
    if (enlace == null || !enlace.conectado()) { s = clase.equals("error") ? t : "Buscando el globo…"; }
    else if (enlace.girando()) { color = Ui.LUZ; s = actual != null ? "Girando hacia " + Datos.NOMBRES[Datos.indice(actual.continente)] + "…" : "Girando…"; }
    else { color = Ui.VERDE; s = enlace.posicion == null ? "Globo conectado" : "Globo en " + Paneles.limpio(enlace.posicion).replace('.', ',').replace('-', '−') + "°"; }
    estado.setText(s);
    GradientDrawable g = new GradientDrawable(); g.setShape(GradientDrawable.OVAL);
    if (color == 0) g.setStroke(Ui.dp(1.6), Ui.TENUE); else g.setColor(color);
    punto.setBackground(g);
    alCambiarGlobo.run();
    if (clase.equals("conectado")) mandarGlobo();       // si se conectó tarde, alcanza al país que ya está en pantalla
  }

  // ---------- PRUEBAS DESDE EL COMPUTADOR ----------
  /** am start -n org.globo.guia/.Pantalla  --es ir EC | --ei lugar 1 | --ez mundo true | --es oir carpeta | --ez recorrer true */
  @Override protected void onNewIntent(Intent i) {
    String iso = i.getStringExtra("ir"), carpeta = i.getStringExtra("oir");
    if (iso != null) ir(datos.porIso.get(iso));
    if (i.hasExtra("lugar")) verLugar(i.getIntExtra("lugar", 0), true);
    if (i.getBooleanExtra("mundo", false)) verMundo();
    if (i.getBooleanExtra("recorrer", false)) recorrer(0);
    if (i.getBooleanExtra("volar", false)) { Log.i("Globo", "FORMAS " + datos.revisarFormas()); planeta.prisa = 6; volar(new java.util.ArrayList<>(), 0); }
    if (carpeta != null) new Thread(() -> {
      File[] fs = new File(carpeta).listFiles();
      java.util.Arrays.sort(fs);
      for (File f : fs) try { Log.i("Globo", "WAV " + f.getName() + "|" + voz.archivo(f)); } catch (Exception e) { Log.e("Globo", f.getName(), e); }
      Log.i("Globo", "WAV fin");
    }).start();
  }
  /** Vuela rápido por los 193 países y sus lugares lejanos. No mueve el globo. */
  private void volar(java.util.List<Planeta.Pais> todos, int k) {
    if (k == 0) for (Datos.Ficha f : datos.fichas) { todos.add(f.pais); for (Datos.Lugar l : f.lugares) if (l.lejos != null) todos.add(l.lejos); }
    if (k == todos.size()) { Log.i("Globo", "VUELO fin"); planeta.prisa = 1; planeta.ir(null); return; }
    Planeta.Pais p = todos.get(k);
    planeta.ir(p);
    long t = System.currentTimeMillis();
    reloj.postDelayed(new Runnable() { @Override public void run() {
      String[] r = planeta.revision.split("\\|");
      boolean bien = r.length == 5 && r[0].equals(p.archivo) && r[1].equals("1") && r[2].equals("1");
      if (!bien && System.currentTimeMillis() - t < 5000) { reloj.postDelayed(this, 60); return; }
      Log.i("Globo", "VUELO " + p.archivo + "|" + (bien ? "bien" : "MAL") + "|" + planeta.revision + "|" + (System.currentTimeMillis() - t));
      volar(todos, k + 1);
    } }, 300);
  }
  /** Revisa que la información de los 193 países entre completa. No mueve el planeta ni el globo. */
  private void recorrer(int k) {
    if (k == 0) { ficha.setVisibility(View.VISIBLE); ficha.setAlpha(1); velo.setVisibility(View.VISIBLE); velo.setAlpha(1); }
    if (k == datos.fichas.size()) { Log.i("Globo", "ENTRA fin"); fundir(ficha, false); fundir(velo, false); return; }
    Datos.Ficha f = datos.fichas.get(k);
    ficha.mostrar(f);
    Log.i("Globo", String.format(java.util.Locale.US, "ENTRA %s|%.2f|%d", f.pais.iso, ficha.escala, ficha.altoFoto));
    reloj.postDelayed(() -> recorrer(k + 1), 30);
  }

  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) getWindow().getDecorView().setSystemUiVisibility(COMPLETA); }
  @Override protected void onResume() { super.onResume(); lienzo.onResume(); if (actual != null) { pausar(); reloj.postDelayed(paseo, CAMBIO_DE_FOTO); } }
  @Override protected void onPause() { super.onPause(); lienzo.onPause(); voz.parar(); pausar(); }
  @Override protected void onDestroy() { super.onDestroy(); enlace.cerrar(); }
}
