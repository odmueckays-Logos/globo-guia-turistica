package org.globo.guia;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.util.Log;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.UUID;

/** Conexión sin cable con el ESP32. Lo busca, lo empareja y se reconecta sola. */
final class Enlace {
  interface Oyente { void estado(String clase, String texto); }
  private static final UUID SERIE = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
  private static final String NOMBRE = "Globo";
  private final Context ctx;
  private final Oyente oyente;
  private final BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
  private volatile BluetoothDevice globo;
  private volatile BluetoothSocket enchufe;
  private volatile boolean vivo = true;
  private final BroadcastReceiver aviso = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) {
      BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
      String n = i.getStringExtra(BluetoothDevice.EXTRA_NAME);
      Log.i("Globo", "bluetooth ve: " + n);
      if (NOMBRE.equals(n) || (d != null && NOMBRE.equals(d.getName()))) { globo = d; bt.cancelDiscovery(); }
    }
  };

  Enlace(Context c, Oyente o) {
    ctx = c; oyente = o;
    IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_FOUND);
    f.addAction(BluetoothDevice.ACTION_NAME_CHANGED);
    c.registerReceiver(aviso, f);
    new Thread(this::vigilar, "enlace").start();
  }

  private void vigilar() {
    while (vivo) {
      try {
        if (bt == null) { oyente.estado("error", "Esta tablet no tiene Bluetooth"); return; }
        if (!bt.isEnabled()) { oyente.estado("buscando", "Encendiendo Bluetooth"); bt.enable(); for (int i = 0; i < 20 && !bt.isEnabled(); i++) Thread.sleep(500); }
        for (BluetoothDevice d : bt.getBondedDevices()) if (NOMBRE.equals(d.getName())) globo = d;
        if (globo == null) {
          oyente.estado("buscando", "Buscando el globo");
          bt.startDiscovery();
          for (int i = 0; i < 26 && globo == null; i++) Thread.sleep(500);
        }
        if (globo != null) conversar(globo);
      } catch (Exception e) { Log.i("Globo", "enlace: " + e.getMessage()); }
      synchronized (this) { enchufe = null; desde = 0; posicion = null; }
      if (vivo) { oyente.estado("sin", "Globo sin conectar"); try { Thread.sleep(3000); } catch (InterruptedException e) { return; } }
    }
  }

  private void conversar(BluetoothDevice d) throws Exception {
    oyente.estado("buscando", "Conectando con el globo");
    bt.cancelDiscovery();
    // Sin exigir emparejamiento seguro: el globo no tiene pantalla para confirmar un código
    try (BluetoothSocket s = d.createInsecureRfcommSocketToServiceRecord(SERIE)) {
      s.connect();
      synchronized (this) { enchufe = s; desde = System.currentTimeMillis(); }   // al conectarse, el globo dice dónde está
      oyente.estado("conectado", "Globo conectado");
      BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
      for (String l; (l = r.readLine()) != null; ) { Log.i("Globo", "globo dice: " + l); if (l.startsWith("Posicion:")) { llego(l); oyente.estado("llego", l); } }
    }
  }

  // El motor atiende las órdenes en fila: mientras gira solo se recuerda la última
  private String pendiente;
  private long desde;
  volatile Double posicion;

  synchronized boolean girando() { return desde > 0 && System.currentTimeMillis() - desde < 60000; }
  boolean conectado() { return enchufe != null; }

  synchronized void mandar(String t) {
    pendiente = t;
    if (enchufe != null && !girando()) enviar();
  }
  private synchronized void enviar() {
    BluetoothSocket s = enchufe;
    String t = pendiente;
    if (s == null || t == null) return;
    try { desde = System.currentTimeMillis(); s.getOutputStream().write((t + "\n").getBytes("UTF-8")); pendiente = null; } catch (Exception e) { desde = 0; Log.i("Globo", "no salió la orden: " + e.getMessage()); }
  }
  private synchronized void llego(String l) {
    desde = 0;
    try { posicion = Double.parseDouble(l.replaceAll("[^0-9.\\-]", "")); } catch (NumberFormatException e) { posicion = null; }
    if (pendiente != null) enviar();
  }

  void cerrar() { vivo = false; try { ctx.unregisterReceiver(aviso); if (enchufe != null) enchufe.close(); } catch (Exception e) { /* ya estaba cerrado */ } }
}
