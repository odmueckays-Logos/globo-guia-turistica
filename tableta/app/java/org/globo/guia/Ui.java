package org.globo.guia;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.TextView;

/** Colores, letras y piezas pequeñas compartidas. Los mismos de la página. */
final class Ui {
  static final int LUZ = 0xFFFFC566, TEXTO = 0xFFF4F7FB, TENUE = 0xFFA9BBD1, TINTA = 0xFF1C1405, NOCHE = 0xFF0B1A30, ROJO = 0xFFE5484D, VERDE = 0xFF56C98A;
  static Typeface titulos, texto, medio, fuerte;
  static float k;

  static void abrir(Context c) {
    AssetManager a = c.getAssets();
    titulos = Typeface.createFromAsset(a, "letras/Titulos.ttf"); texto = Typeface.createFromAsset(a, "letras/Texto.ttf");
    medio = Typeface.createFromAsset(a, "letras/Medio.ttf"); fuerte = Typeface.createFromAsset(a, "letras/Fuerte.ttf");
    k = c.getResources().getDisplayMetrics().density;
  }
  static int dp(double v) { return (int) Math.round(v * k); }

  /** Tamaños en dp: la app se ve igual aunque la tablet tenga la letra del sistema agrandada. */
  static TextView letra(Context c, float dp, Typeface t, int color) {
    TextView v = new TextView(c);
    v.setTextSize(TypedValue.COMPLEX_UNIT_DIP, dp); v.setTypeface(t); v.setTextColor(color); v.setIncludeFontPadding(false);
    return v;
  }
  static TextView boton(Context c, String s, boolean principal) {
    TextView v = letra(c, 16, principal ? fuerte : medio, principal ? TINTA : TEXTO);
    v.setText(s); v.setGravity(Gravity.CENTER); v.setPadding(dp(14), dp(12), dp(14), dp(12)); v.setMinHeight(dp(46));
    GradientDrawable f = new GradientDrawable();
    f.setCornerRadius(dp(6)); f.setColor(principal ? LUZ : 0x00000000); f.setStroke(dp(1), principal ? LUZ : 0xFF7D95B5);
    v.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x55FFFFFF), f, null));
    return v;
  }

  /** Oscurece solo detrás del texto; el planeta sigue por debajo. */
  static final class Velo extends View {
    private final Paint a = new Paint(), b = new Paint(), c = new Paint();
    Velo(Context x) { super(x); }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
      float col = w * Planeta.PANEL;
      a.setShader(new LinearGradient(0, 0, col * 1.42f, 0, new int[] {0xF703070F, 0xEE03070F, 0x9003070F, 0x0003070F}, new float[] {0, 0.52f, 0.76f, 1}, Shader.TileMode.CLAMP));
      b.setShader(rincon(w, h, w * 0.42f)); c.setShader(rincon(w, 0, w * 0.30f));
    }
    private static Shader rincon(float x, float y, float r) { return new RadialGradient(x, y, r, new int[] {0xE603070F, 0x8C03070F, 0x0003070F}, new float[] {0, 0.5f, 1}, Shader.TileMode.CLAMP); }
    @Override protected void onDraw(Canvas l) {
      int w = getWidth(), h = getHeight();
      l.drawRect(0, 0, w * Planeta.PANEL * 1.42f, h, a);
      l.save(); l.scale(1, 0.42f, w, h); l.drawRect(w * 0.58f, -h * 2, w, h, b); l.restore();
      l.save(); l.scale(1, 0.32f, w, 0); l.drawRect(w * 0.70f, 0, w, h * 3, c); l.restore();
    }
    @Override public boolean hasOverlappingRendering() { return false; }
  }

  static final class Micro extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private boolean oye; private float nivel;
    Micro(Context c) { super(c); setContentDescription("Hablar"); setClickable(true); }
    void oyendo(boolean o) { oye = o; nivel = 0; invalidate(); }
    void nivel(float n) { nivel = Math.max(n, nivel * 0.7f); invalidate(); }
    @Override protected void onDraw(Canvas c) {
      float x = getWidth() / 2f, y = getHeight() / 2f, r = x - dp(14), u = r / 12 * 1.04f;
      p.setStyle(Paint.Style.FILL);
      if (oye) { p.setColor(0x59E5484D); c.drawCircle(x, y, r + dp(3) + dp(11) * nivel, p); }   // el anillo crece con la voz
      p.setColor(oye ? ROJO : isPressed() ? 0xFFFFDDA0 : LUZ); c.drawCircle(x, y, r, p);
      p.setColor(oye ? 0xFFFFFFFF : TINTA);
      u *= 0.52f; c.save(); c.translate(x - 12 * u, y - 12 * u); c.scale(u, u);
      c.drawRoundRect(new RectF(9, 3, 15, 14), 3, 3, p);
      p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.7f); p.setStrokeCap(Paint.Cap.ROUND);
      Path t = new Path(); t.arcTo(new RectF(5.5f, 5, 18.5f, 18), 180, -180, true); t.moveTo(12, 18); t.lineTo(12, 21.2f);
      c.drawPath(t, p); c.restore();
    }
    @Override protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }
  }
}
