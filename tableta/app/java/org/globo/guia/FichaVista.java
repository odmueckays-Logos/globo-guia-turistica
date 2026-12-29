package org.globo.guia;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Información del país. Ajusta el tamaño de la letra para que todo entre sin deslizar. */
final class FichaVista extends LinearLayout {
  interface Elegir { void lugar(int i, boolean conElDedo); }
  private final Elegir alElegir;
  private final TextView nombre, continente, comida, dato, aviso, pie, credito;
  private final TextView[] datos = new TextView[4], numeros = new TextView[3], textos = new TextView[3];
  private final LinearLayout[] filas = new LinearLayout[3];
  private final ImageView bandera, fotoA, fotoB;
  private final FrameLayout marco;
  private final List<TextView> letras = new ArrayList<>();
  private final List<Float> tamanos = new ArrayList<>();
  private final ExecutorService lector = Executors.newSingleThreadExecutor();
  private final Handler ui = new Handler(Looper.getMainLooper());
  private Datos.Ficha ficha;
  private int turno;
  float escala = 1; int altoFoto;          // para las pruebas

  FichaVista(Context c, Elegir e) {
    super(c);
    alElegir = e;
    setOrientation(VERTICAL); setClickable(true);
    setPadding(Ui.dp(24), Ui.dp(18), 0, Ui.dp(16));
    nombre = poner(this, 48, Ui.titulos, Ui.TEXTO, 0); nombre.setLineSpacing(0, 0.86f);

    LinearLayout origen = fila(this, 7);
    origen.setGravity(Gravity.CENTER_VERTICAL);
    bandera = new ImageView(c); bandera.setAdjustViewBounds(true);
    LayoutParams lb = new LayoutParams(-2, Ui.dp(20)); lb.rightMargin = Ui.dp(9); origen.addView(bandera, lb);
    continente = poner(origen, 17, Ui.texto, Ui.TENUE, 0);

    String[] t = {"Capital", "Idioma", "Moneda", "Mejor época para ir"};
    for (int f = 0; f < 2; f++) {
      LinearLayout r = fila(this, f == 0 ? 10 : 6);
      for (int i = f * 2; i < f * 2 + 2; i++) {
        LinearLayout q = columna(r, i % 2 == 0 ? 1f : 1.15f, i % 2 == 0 ? 0 : 14);
        poner(q, 13.5f, Ui.texto, Ui.TENUE, 0).setText(t[i]);
        datos[i] = poner(q, 16.5f, Ui.medio, Ui.TEXTO, 0); datos[i].setMaxLines(3);
      }
    }

    marco = new FrameLayout(c);
    GradientDrawable fondo = new GradientDrawable(); fondo.setColor(Ui.NOCHE); fondo.setCornerRadius(Ui.dp(8)); marco.setBackground(fondo);
    marco.setOutlineProvider(new ViewOutlineProvider() { @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), Ui.dp(8)); } });
    marco.setClipToOutline(true);
    fotoA = foto(); fotoB = foto();
    LinearLayout bajo = new LinearLayout(c); bajo.setGravity(Gravity.BOTTOM); bajo.setPadding(Ui.dp(12), Ui.dp(26), Ui.dp(12), Ui.dp(7));
    bajo.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0x0003070F, 0xD903070F}));
    pie = Ui.letra(c, 19, Ui.titulos, Ui.TEXTO); bajo.addView(pie, new LayoutParams(0, -2, 1.35f));
    credito = Ui.letra(c, 11.5f, Ui.texto, 0xE0F4F7FB); credito.setGravity(Gravity.RIGHT); credito.setMaxLines(2); credito.setEllipsize(TextUtils.TruncateAt.END);
    LayoutParams lc = new LayoutParams(0, -2, 1f); lc.leftMargin = Ui.dp(10); bajo.addView(credito, lc);
    marco.addView(bajo, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
    LayoutParams lm = new LayoutParams(-1, 0, 1); lm.topMargin = Ui.dp(11); addView(marco, lm);

    for (int i = 0; i < 3; i++) {
      LinearLayout f = filas[i] = fila(this, i == 0 ? 6 : 0);
      int yo = i;
      f.setPadding(0, Ui.dp(4), 0, Ui.dp(4)); f.setClickable(true); f.setOnClickListener(v -> alElegir.lugar(yo, true));
      numeros[i] = Ui.letra(c, 14, Ui.fuerte, Ui.TEXTO); numeros[i].setText(String.valueOf(i + 1)); numeros[i].setGravity(Gravity.CENTER);
      LayoutParams ln = new LayoutParams(Ui.dp(27), Ui.dp(27)); ln.rightMargin = Ui.dp(10); f.addView(numeros[i], ln);
      textos[i] = Ui.letra(c, 16, Ui.texto, Ui.TENUE); anotar(textos[i], 16); textos[i].setLineSpacing(0, 0.98f);
      LayoutParams lt = new LayoutParams(0, -2, 1); lt.gravity = Gravity.CENTER_VERTICAL; f.addView(textos[i], lt);
    }

    LinearLayout par = fila(this, 7), uno = columna(par, 1f, 0), dos = columna(par, 1.15f, 14);
    poner(uno, 19, Ui.titulos, Ui.LUZ, 0).setText("Qué comer"); comida = poner(uno, 15.5f, Ui.texto, Ui.TEXTO, 1);
    poner(dos, 19, Ui.titulos, Ui.LUZ, 0).setText("¿Sabías que…?"); dato = poner(dos, 15.5f, Ui.texto, Ui.TEXTO, 1);
    aviso = poner(this, 13.5f, Ui.texto, Ui.TENUE, 6);
    aviso.setText("Antes de viajar, revisa las recomendaciones de seguridad de tu cancillería.");
  }

  private void anotar(TextView v, float t) { letras.add(v); tamanos.add(t); }
  private TextView poner(LinearLayout en, float dp, Typeface t, int color, int arriba) {
    TextView v = Ui.letra(getContext(), dp, t, color);
    LayoutParams p = new LayoutParams(-2, -2); p.topMargin = Ui.dp(arriba); en.addView(v, p); anotar(v, dp);
    return v;
  }
  private LinearLayout fila(LinearLayout en, int arriba) { LinearLayout f = new LinearLayout(getContext()); LayoutParams p = new LayoutParams(-1, -2); p.topMargin = Ui.dp(arriba); en.addView(f, p); return f; }
  private LinearLayout columna(LinearLayout en, float peso, int izq) {
    LinearLayout f = new LinearLayout(getContext()); f.setOrientation(VERTICAL);
    LayoutParams p = new LayoutParams(0, -2, peso); p.leftMargin = Ui.dp(izq); en.addView(f, p); return f;
  }
  private ImageView foto() { ImageView v = new ImageView(getContext()); v.setScaleType(ImageView.ScaleType.CENTER_CROP); v.setAlpha(0f); marco.addView(v, new FrameLayout.LayoutParams(-1, -1)); return v; }

  void mostrar(Datos.Ficha f) {
    ficha = f; turno++;
    nombre.setText(f.pais.nombre);
    int palabra = 0; for (String w : f.pais.nombre.split(" ")) palabra = Math.max(palabra, w.length());
    tamanos.set(0, f.pais.nombre.length() > 19 ? 31f : f.pais.nombre.length() > 11 || palabra > 9 ? 39f : 52f);
    continente.setText(Datos.NOMBRES[Datos.indice(f.continente)]);
    datos[0].setText(f.capital); datos[1].setText(f.idioma); datos[2].setText(f.moneda); datos[3].setText(f.epoca);
    comida.setText(f.comida); dato.setText(f.dato); aviso.setVisibility(f.aviso ? VISIBLE : GONE);
    boolean hay = false;
    for (int i = 0; i < 3; i++) {
      filas[i].setVisibility(i < f.lugares.length ? VISIBLE : GONE);
      if (i < f.lugares.length) hay |= f.lugares[i].foto;
    }
    marco.setVisibility(hay ? VISIBLE : INVISIBLE);
    for (ImageView v : new ImageView[] {fotoA, fotoB}) { v.animate().cancel(); v.setAlpha(0f); }
    pie.setText(""); credito.setText("");
    bandera.setImageBitmap(abrir("planeta/fotos/" + f.pais.iso + ".png"));
    marcar(0);
    ajustar();
  }

  /** La foto merece al menos 118 dp de alto: si el texto no lo permite, se achica un poco. */
  private void ajustar() {
    int w = getWidth(), h = getHeight();
    if (w == 0) return;
    for (float e = 1; ; e -= 0.03f) {
      for (int i = 0; i < letras.size(); i++) letras.get(i).setTextSize(TypedValue.COMPLEX_UNIT_DIP, tamanos.get(i) * e);
      measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY));
      escala = e; altoFoto = Math.round(marco.getMeasuredHeight() / Ui.k);
      if (altoFoto >= 118 || e < 0.83f) break;
    }
    requestLayout();
  }
  @Override protected void onSizeChanged(int w, int h, int ow, int oh) { if (ficha != null) post(this::ajustar); }

  private void marcar(int cual) {
    for (int i = 0; i < ficha.lugares.length; i++) {
      Datos.Lugar l = ficha.lugares[i];
      SpannableString s = new SpannableString(l.nombre + ": " + l.desc);
      s.setSpan(new Fuerte(), 0, l.nombre.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
      s.setSpan(new ForegroundColorSpan(Ui.TEXTO), 0, l.nombre.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
      textos[i].setText(s); textos[i].setTextColor(i == cual ? Ui.TEXTO : Ui.TENUE);
      GradientDrawable g = new GradientDrawable(); g.setShape(GradientDrawable.OVAL);
      if (i == cual) g.setColor(Ui.LUZ); else g.setStroke(Ui.dp(1), Ui.TENUE);
      numeros[i].setBackground(g); numeros[i].setTextColor(i == cual ? Ui.TINTA : Ui.TEXTO);
    }
  }
  private static final class Fuerte extends android.text.style.MetricAffectingSpan {
    @Override public void updateDrawState(android.text.TextPaint p) { p.setTypeface(Ui.fuerte); }
    @Override public void updateMeasureState(android.text.TextPaint p) { p.setTypeface(Ui.fuerte); }
  }

  void verLugar(int i) {
    marcar(i);
    Datos.Lugar l = ficha.lugares[i];
    String archivo = "planeta/fotos/" + ficha.pais.iso + "_" + i + ".jpg";
    int mio = ++turno;
    if (!l.foto) { pie.setText(l.nombre + ": sin foto disponible"); credito.setText(""); for (ImageView v : new ImageView[] {fotoA, fotoB}) v.animate().alpha(0).setDuration(700); return; }
    lector.execute(() -> {
      Bitmap b = abrir(archivo);
      ui.post(() -> {
        if (mio != turno || b == null) return;
        ImageView entra = fotoA.getAlpha() < fotoB.getAlpha() ? fotoA : fotoB, sale = entra == fotoA ? fotoB : fotoA;
        entra.setImageBitmap(b); entra.setAlpha(0.01f);
        marco.removeView(entra); marco.addView(entra, 1);          // la nueva va encima de la anterior
        entra.animate().alpha(1).setDuration(900).withEndAction(() -> { sale.setAlpha(0f); sale.setImageBitmap(null); });
        pie.setText(l.nombre); credito.setText(l.credito);
      });
    });
  }

  private Bitmap abrir(String n) {
    BitmapFactory.Options o = new BitmapFactory.Options();
    try (InputStream e = getContext().getAssets().open(n)) { return BitmapFactory.decodeStream(e, null, o); }
    catch (Exception e) { Log.e("Globo", "sin " + n); return null; }
  }
}
