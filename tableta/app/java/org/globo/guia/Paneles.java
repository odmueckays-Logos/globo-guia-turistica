package org.globo.guia;

import android.app.Dialog;
import android.content.Context;
import android.graphics.BitmapFactory;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.GridView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.InputStream;
import java.text.Collator;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Las dos ventanas: la lista de países y los ángulos del globo. */
final class Paneles {
  interface AlElegir { void pais(Datos.Ficha f); }

  private static Dialog ventana(Context c, View v, int ancho, int alto) {
    Dialog d = new Dialog(c, android.R.style.Theme_Material_Dialog_NoActionBar);
    d.requestWindowFeature(Window.FEATURE_NO_TITLE);
    d.setContentView(v);
    Window w = d.getWindow();
    w.setBackgroundDrawable(new ColorDrawable(0)); w.setLayout(ancho, alto); w.setDimAmount(0.72f);
    // Sin esto, la barra del sistema aparece al abrir la ventana
    w.setFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
    d.setOnShowListener(x -> {
      w.getDecorView().setSystemUiVisibility(Pantalla.COMPLETA);
      w.clearFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
    });
    return d;
  }
  private static LinearLayout caja(Context c) {
    LinearLayout l = new LinearLayout(c); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(Ui.dp(24), Ui.dp(20), Ui.dp(24), Ui.dp(16));
    GradientDrawable f = new GradientDrawable(); f.setColor(0xFF0D1D35); f.setCornerRadius(Ui.dp(12)); l.setBackground(f);
    return l;
  }

  static void paises(Context c, List<Datos.Ficha> fichas, AlElegir a) {
    List<Datos.Ficha> f = new ArrayList<>(fichas);
    Collator o = Collator.getInstance(new Locale("es"));
    Collections.sort(f, (x, y) -> o.compare(x.pais.nombre, y.pais.nombre));
    LinearLayout l = caja(c);
    TextView t = Ui.letra(c, 32, Ui.titulos, Ui.TEXTO); t.setText("Elige un país"); l.addView(t);
    LinearLayout abc = new LinearLayout(c); abc.setPadding(0, Ui.dp(8), 0, Ui.dp(8)); l.addView(abc, new LinearLayout.LayoutParams(-1, -2));
    GridView g = new GridView(c); g.setNumColumns(3); g.setVerticalSpacing(Ui.dp(2)); g.setHorizontalSpacing(Ui.dp(10)); g.setSelector(new ColorDrawable(0x33FFFFFF));
    l.addView(g, new LinearLayout.LayoutParams(-1, 0, 1));
    char antes = 0;
    for (int i = 0; i < f.size(); i++) {
      char x = Normalizer.normalize(f.get(i).pais.nombre, Normalizer.Form.NFD).charAt(0);
      if (x == antes) continue;
      antes = x;
      int donde = i;
      TextView b = Ui.letra(c, 17, Ui.fuerte, Ui.LUZ); b.setText(String.valueOf(x)); b.setGravity(Gravity.CENTER); b.setPadding(0, Ui.dp(9), 0, Ui.dp(9));
      b.setOnClickListener(v -> g.setSelection(donde));
      abc.addView(b, new LinearLayout.LayoutParams(0, -2, 1));
    }
    Dialog d = ventana(c, l, (int) (c.getResources().getDisplayMetrics().widthPixels * 0.86), (int) (c.getResources().getDisplayMetrics().heightPixels * 0.92));
    g.setAdapter(new BaseAdapter() {
      @Override public int getCount() { return f.size(); }
      @Override public Object getItem(int i) { return f.get(i); }
      @Override public long getItemId(int i) { return i; }
      @Override public View getView(int i, View v, ViewGroup p) {
        if (v == null) {
          LinearLayout r = new LinearLayout(c); r.setGravity(Gravity.CENTER_VERTICAL); r.setPadding(Ui.dp(6), 0, Ui.dp(6), 0); r.setMinimumHeight(Ui.dp(48));
          ImageView b = new ImageView(c); LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(Ui.dp(33), Ui.dp(22)); lb.rightMargin = Ui.dp(11); r.addView(b, lb);
          TextView n = Ui.letra(c, 17, Ui.medio, Ui.TEXTO); n.setMaxLines(2); r.addView(n, new LinearLayout.LayoutParams(0, -2, 1));
          v = r;
        }
        Planeta.Pais q = f.get(i).pais;
        try (InputStream e = c.getAssets().open("planeta/fotos/" + q.iso + ".png")) { ((ImageView) ((ViewGroup) v).getChildAt(0)).setImageBitmap(BitmapFactory.decodeStream(e)); } catch (Exception e) { ((ImageView) ((ViewGroup) v).getChildAt(0)).setImageBitmap(null); }
        ((TextView) ((ViewGroup) v).getChildAt(1)).setText(q.nombre);
        return v;
      }
    });
    g.setOnItemClickListener((p, v, i, id) -> { d.dismiss(); a.pais(f.get(i)); });
    d.show();
  }

  /** Devuelve lo que hay que ejecutar cada vez que cambia el estado del globo. */
  static Runnable angulos(Context c, Datos datos, Enlace e, Runnable alCerrar) {
    LinearLayout l = caja(c);
    TextView t = Ui.letra(c, 30, Ui.titulos, Ui.TEXTO); t.setText("Ángulo de cada continente"); l.addView(t);
    TextView pos = Ui.letra(c, 16, Ui.texto, Ui.TENUE); pos.setPadding(0, Ui.dp(5), 0, Ui.dp(6)); l.addView(pos);
    EditText[] en = new EditText[5];
    List<View> usan = new ArrayList<>();
    TextView msg = Ui.letra(c, 16, Ui.medio, Ui.LUZ);
    for (int i = 0; i < 5; i++) {
      LinearLayout r = new LinearLayout(c); r.setGravity(Gravity.CENTER_VERTICAL); r.setPadding(0, Ui.dp(3), 0, Ui.dp(3));
      TextView n = Ui.letra(c, 18, Ui.medio, Ui.TEXTO); n.setText(Datos.NOMBRES[i]); r.addView(n, new LinearLayout.LayoutParams(0, -2, 1));
      EditText x = en[i] = new EditText(c);
      x.setText(limpio(datos.angulo(i))); x.setTypeface(Ui.medio); x.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 18); x.setTextColor(Ui.TEXTO); x.setSelectAllOnFocus(true); x.setSingleLine(true);
      x.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_SIGNED | InputType.TYPE_NUMBER_FLAG_DECIMAL); x.setImeOptions(0x02000000 | 6);
      x.setContentDescription("Ángulo de " + Datos.NOMBRES[i]);
      GradientDrawable f = new GradientDrawable(); f.setColor(0xFF071224); f.setCornerRadius(Ui.dp(6)); f.setStroke(Ui.dp(1), 0xFF587294); x.setBackground(f); x.setPadding(Ui.dp(12), Ui.dp(10), Ui.dp(12), Ui.dp(10));
      r.addView(x, new LinearLayout.LayoutParams(Ui.dp(104), Ui.dp(46)));
      TextView p = Ui.boton(c, "Probar", false), u = Ui.boton(c, "Usar posición actual", false);
      p.setOnClickListener(v -> { Double g = numero(x); if (g == null) msg.setText("Escribe un número entre -360 y 360."); else { msg.setText(""); e.mandar(String.valueOf(g)); } });
      u.setOnClickListener(v -> { if (e.posicion != null) x.setText(limpio(e.posicion)); });
      for (TextView b : new TextView[] {p, u}) { LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, Ui.dp(46)); lp.leftMargin = Ui.dp(8); r.addView(b, lp); usan.add(b); }
      l.addView(r, new LinearLayout.LayoutParams(-1, -2));
    }
    LinearLayout m = new LinearLayout(c); m.setGravity(Gravity.CENTER_VERTICAL); m.setPadding(0, Ui.dp(9), 0, 0);
    TextView q = Ui.letra(c, 16, Ui.fuerte, Ui.TEXTO); q.setText("Mover poco a poco"); m.addView(q, new LinearLayout.LayoutParams(0, -2, 1));
    String[][] o = {{"−5°", "j -5"}, {"−1°", "j -1"}, {"+1°", "j 1"}, {"+5°", "j 5"}, {"Aquí es 0°", "z"}};
    for (String[] x : o) { TextView b = Ui.boton(c, x[0], false); b.setOnClickListener(v -> e.mandar(x[1])); LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, Ui.dp(46)); lp.leftMargin = Ui.dp(8); m.addView(b, lp); usan.add(b); }
    l.addView(m, new LinearLayout.LayoutParams(-1, -2));
    LinearLayout pie = new LinearLayout(c); pie.setGravity(Gravity.CENTER_VERTICAL); pie.setPadding(0, Ui.dp(10), 0, 0);
    pie.addView(msg, new LinearLayout.LayoutParams(0, -2, 1));
    TextView cerrar = Ui.boton(c, "Cerrar", false), guardar = Ui.boton(c, "Guardar ángulos", true);
    pie.addView(cerrar); LinearLayout.LayoutParams lg = new LinearLayout.LayoutParams(-2, -2); lg.leftMargin = Ui.dp(8); pie.addView(guardar, lg);
    l.addView(pie, new LinearLayout.LayoutParams(-1, -2));
    android.widget.ScrollView s = new android.widget.ScrollView(c); s.addView(l);      // con el teclado abierto se puede deslizar
    Dialog d = ventana(c, s, Ui.dp(700), -2);
    cerrar.setOnClickListener(v -> d.dismiss());
    guardar.setOnClickListener(v -> {
      double[] a = new double[5];
      for (int i = 0; i < 5; i++) { Double g = numero(en[i]); if (g == null) { msg.setText("Revisa el ángulo de " + Datos.NOMBRES[i] + ": va de -360 a 360."); return; } a[i] = g; }
      datos.guardar(a); msg.setText("Ángulos guardados.");
    });
    Runnable ver = () -> {
      boolean quieto = e.conectado() && !e.girando();
      pos.setText("Posición del globo: " + (!e.conectado() ? "sin conectar" : e.girando() ? "girando…" : e.posicion == null ? "sin datos" : limpio(e.posicion) + "°"));
      for (View b : usan) { b.setEnabled(quieto); b.setAlpha(quieto ? 1 : 0.4f); }
    };
    ver.run();
    d.setOnDismissListener(x -> alCerrar.run());
    d.show();
    return ver;
  }
  static String limpio(double g) { return g == Math.rint(g) ? String.valueOf((long) g) : String.valueOf(g); }
  private static Double numero(EditText x) {
    try { double g = Double.parseDouble(x.getText().toString().trim().replace(',', '.')); return g >= -360 && g <= 360 ? g : null; } catch (NumberFormatException e) { return null; }
  }
}
