package org.globo.guia;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Todo lo que la app sabe: países, lugares, formas de decirlos y ángulos. */
final class Datos {
  static final String[] CONTINENTES = {"America", "Europa", "Africa", "Asia", "Oceania"}, NOMBRES = {"América", "Europa", "África", "Asia", "Oceanía"};
  static final class Lugar { String nombre, desc, credito; boolean foto; Planeta.Pais lejos; }
  static final class Ficha { Planeta.Pais pais; String continente, capital, idioma, moneda, epoca, comida, dato; boolean aviso; Lugar[] lugares; }

  final List<Ficha> fichas = new ArrayList<>();
  final Map<String, Ficha> porIso = new HashMap<>();
  final List<Planeta.Pais> paises = new ArrayList<>();
  final String gramatica;
  private final Map<String, String> formas = new HashMap<>();
  private final SharedPreferences ajustes;
  private final double[] deFabrica = new double[5];

  Datos(Context c) throws Exception {
    AssetManager a = c.getAssets();
    ajustes = c.getSharedPreferences("angulos", 0);
    Map<String, short[][]> anillos = new HashMap<>();
    ByteBuffer m = ByteBuffer.wrap(bytes(a, "mapa.bin"));
    for (int n = m.getInt(); n > 0; n--) {
      byte[] iso = new byte[2]; m.get(iso);
      short[][] r = new short[m.getInt()][];
      for (int i = 0; i < r.length; i++) { r[i] = new short[m.getInt()]; m.asShortBuffer().get(r[i]); m.position(m.position() + r[i].length * 2); }
      anillos.put(new String(iso, "US-ASCII"), r);
    }
    JSONArray ps = new JSONArray(new String(bytes(a, "guia.json"), "UTF-8"));
    for (int i = 0; i < ps.length(); i++) {
      JSONObject o = ps.getJSONObject(i);
      Ficha f = new Ficha();
      Planeta.Pais p = f.pais = encuadre(o);
      p.iso = p.archivo = o.getString("iso"); p.nombre = o.getString("nombre"); p.etiqueta = floats(o.getJSONArray("etiqueta")); p.diminuto = o.getBoolean("diminuto");
      p.anillos = anillos.get(p.iso);
      f.continente = o.getString("continente"); f.capital = o.getString("capital"); f.idioma = o.getString("idioma"); f.moneda = o.getString("moneda");
      f.epoca = o.getString("epoca"); f.comida = o.getString("comida"); f.dato = o.getString("dato"); f.aviso = o.getBoolean("aviso");
      JSONArray ls = o.getJSONArray("lugares");
      f.lugares = new Lugar[ls.length()]; p.lugares = new String[ls.length()]; p.coords = new float[ls.length()][];
      for (int j = 0; j < ls.length(); j++) {
        JSONObject l = ls.getJSONObject(j);
        Lugar u = f.lugares[j] = new Lugar();
        u.nombre = p.lugares[j] = l.getString("nombre"); u.desc = l.getString("desc"); u.credito = l.optString("credito"); u.foto = l.getBoolean("foto");
        if (l.has("coord")) p.coords[j] = floats(l.getJSONArray("coord"));
      }
      for (int j = 0; j < ls.length(); j++) if (ls.getJSONObject(j).has("lejos")) {
        Planeta.Pais q = f.lugares[j].lejos = encuadre(ls.getJSONObject(j).getJSONObject("lejos"));
        q.iso = p.iso; q.nombre = p.nombre; q.archivo = p.iso + "_" + j; q.lugares = p.lugares; q.coords = p.coords; q.etiqueta = p.etiqueta;
      }
      fichas.add(f); porIso.put(p.iso, f); paises.add(p);
    }
    JSONObject v = new JSONObject(new String(bytes(a, "voz.json"), "UTF-8")), f = v.getJSONObject("formas"), an = v.getJSONObject("angulos");
    JSONArray g = new JSONArray();
    for (Iterator<String> k = f.keys(); k.hasNext(); ) { String t = k.next(); formas.put(t, f.getString(t)); g.put(t); }
    for (int i = 0; i < 5; i++) deFabrica[i] = an.getDouble(CONTINENTES[i]);
    JSONArray r = v.getJSONArray("relleno");
    for (int i = 0; i < r.length(); i++) g.put(r.getString(i));
    gramatica = g.put("[unk]").toString();
  }

  private static Planeta.Pais encuadre(JSONObject o) throws Exception {
    Planeta.Pais p = new Planeta.Pais();
    p.caja = floats(o.getJSONArray("caja")); p.justa = floats(o.getJSONArray("justa")); p.amplia = o.has("amplia") ? floats(o.getJSONArray("amplia")) : null;
    return p;
  }
  private static float[] floats(JSONArray a) throws Exception { float[] f = new float[a.length()]; for (int i = 0; i < f.length; i++) f[i] = (float) a.getDouble(i); return f; }
  private static byte[] bytes(AssetManager a, String n) throws Exception {
    try (InputStream e = a.open(n)) { ByteArrayOutputStream s = new ByteArrayOutputStream(); byte[] b = new byte[65536]; for (int k; (k = e.read(b)) > 0; ) s.write(b, 0, k); return s.toByteArray(); }
  }

  /** El último país nombrado en la frase; si dos terminan igual, el nombre más largo («Guinea Ecuatorial» antes que «Guinea»). */
  Ficha buscar(String t) {
    t = " " + t + " ";
    int fin = -1, largo = 0; String iso = null;
    for (Map.Entry<String, String> f : formas.entrySet()) {
      int i = t.lastIndexOf(" " + f.getKey() + " "), l = f.getKey().length();
      if (i >= 0 && (i + l > fin || (i + l == fin && l > largo))) { fin = i + l; largo = l; iso = f.getValue(); }
    }
    return iso == null ? null : porIso.get(iso);
  }

  /** Para pruebas: cada forma de decir un país tiene que llevar a ese país. */
  String revisarFormas() {
    StringBuilder mal = new StringBuilder();
    for (Map.Entry<String, String> f : formas.entrySet()) for (String s : new String[] {"", "llévame a ", "quiero ir a "}) {
      Ficha r = buscar(s + f.getKey());
      if (r == null || !r.pais.iso.equals(f.getValue())) mal.append(s).append(f.getKey()).append("; ");
    }
    return formas.size() + " formas, mal: " + mal;
  }

  static int indice(String continente) { for (int i = 0; i < 5; i++) if (CONTINENTES[i].equals(continente)) return i; return 0; }
  double angulo(int i) { return Double.parseDouble(ajustes.getString(CONTINENTES[i], String.valueOf(deFabrica[i]))); }
  void guardar(double[] a) { SharedPreferences.Editor e = ajustes.edit(); for (int i = 0; i < 5; i++) e.putString(CONTINENTES[i], String.valueOf(a[i])); e.apply(); }
}
