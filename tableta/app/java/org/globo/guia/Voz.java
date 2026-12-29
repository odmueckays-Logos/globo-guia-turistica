package org.globo.guia;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

/** Escucha sin internet. Solo conoce los nombres de los países y unas pocas palabras de relleno. */
final class Voz {
  interface Oyente { void estado(String clase, String texto); }
  static final int HZ = 16000;
  private final Context ctx;
  private final Oyente oyente;
  private final String gramatica;
  private Model modelo;
  private volatile boolean escuchando;

  Voz(Context c, String gramatica, Oyente o) { ctx = c; oyente = o; this.gramatica = gramatica; new Thread(this::preparar, "voz").start(); }

  private void preparar() {
    try {
      long t0 = System.currentTimeMillis();
      File d = new File(ctx.getFilesDir(), "voz"), listo = new File(d, "listo");
      if (!listo.exists()) { copiar(ctx.getAssets(), "voz", d); listo.createNewFile(); }
      long t1 = System.currentTimeMillis();
      modelo = new Model(d.getPath());
      Log.i("Globo", "voz: copia " + (t1 - t0) + " ms, carga " + (System.currentTimeMillis() - t1) + " ms");
      oyente.estado("lista", "");
    } catch (Throwable e) { Log.e("Globo", "voz", e); oyente.estado("error", "No se pudo preparar la voz"); }
  }

  private static void copiar(AssetManager a, String de, File a2) throws IOException {
    String[] hijos = a.list(de);
    if (hijos.length > 0) { a2.mkdirs(); for (String h : hijos) copiar(a, de + "/" + h, new File(a2, h)); return; }
    try (InputStream e = a.open(de); OutputStream s = new FileOutputStream(a2)) { byte[] b = new byte[65536]; for (int n; (n = e.read(b)) > 0; ) s.write(b, 0, n); }
  }

  boolean lista() { return modelo != null; }
  void parar() { escuchando = false; }

  void escuchar() {
    if (modelo == null || escuchando) return;
    escuchando = true;
    new Thread(() -> {
      AudioRecord r = null;
      try (Recognizer k = new Recognizer(modelo, HZ, gramatica)) {
        int min = AudioRecord.getMinBufferSize(HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        r = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, HZ));
        r.startRecording();
        oyente.estado("oyendo", "");
        short[] b = new short[HZ / 10];
        long fin = System.currentTimeMillis() + 8000;
        double fuerte = 0;
        while (escuchando && System.currentTimeMillis() < fin) {
          int n = r.read(b, 0, b.length);
          if (n <= 0) { Log.e("Globo", "micrófono: " + n); break; }
          double s = 0; for (int i = 0; i < n; i++) s += b[i] * (double) b[i];
          double nivel = Math.sqrt(s / n);
          fuerte = Math.max(fuerte, nivel);
          oyente.estado("nivel", String.valueOf(Math.min(1, nivel / 4000)));
          if (k.acceptWaveForm(b, n) && !texto(k.getResult()).isEmpty()) { Log.i("Globo", "volumen máximo " + (int) fuerte); return; }
          String p = new JSONObject(k.getPartialResult()).optString("partial");
          if (!p.isEmpty()) oyente.estado("parcial", p);
        }
        Log.i("Globo", "volumen máximo " + (int) fuerte);
        if (texto(k.getFinalResult()).isEmpty()) oyente.estado("nada", "");
      } catch (Throwable e) { Log.e("Globo", "escuchar", e); oyente.estado("error", "El micrófono no respondió"); }
      finally { if (r != null) r.release(); escuchando = false; oyente.estado("fin", ""); }
    }, "oido").start();
  }

  private String texto(String json) throws Exception {
    String t = new JSONObject(json).optString("text").replace("[unk]", " ").trim();
    if (!t.isEmpty()) oyente.estado("dicho", t);
    return t;
  }

  /** Para pruebas: reconoce un archivo WAV de 16 kHz y dice cuánto tardó. */
  String archivo(File f) throws Exception {
    byte[] b = new byte[(int) f.length()];
    try (FileInputStream e = new FileInputStream(f)) { int n = 0; while (n < b.length) n += e.read(b, n, b.length - n); }
    try (Recognizer k = new Recognizer(modelo, HZ, gramatica)) {
      long t = System.currentTimeMillis();
      byte[] datos = java.util.Arrays.copyOfRange(b, 44, b.length + HZ);
      k.acceptWaveForm(datos, datos.length);
      String s = new JSONObject(k.getFinalResult()).optString("text");
      return s + "|" + (System.currentTimeMillis() - t) + "|" + datos.length / 32;
    }
  }
}
