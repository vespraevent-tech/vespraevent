package com.vespraevent.videobooth;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.webkit.JavascriptInterface;
import android.app.PendingIntent;
import android.content.pm.PackageInstaller;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.text.InputType;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Vespra Vidéobooth — l'écran du vidéobooth en plein écran sur une tablette Android.
 * L'application ne contient aucun écran : elle ouvre le site (toujours à jour) et laisse passer la caméra et le micro.
 */
public class MainActivity extends Activity {
    private static final String ADRESSE = "https://www.vespraevent.fr/videobooth/";
    private static final String HOTE = "vespraevent.fr";
    private static final int CODE_PERMISSIONS = 7;

    /* Code pour quitter le mode tablette dédiée (le même que le menu du vidéobooth) */
    private static final String CODE_SORTIE = "0104";
    private WebView web;
    private boolean pinDemande = false;   /* l'épinglage n'est demandé qu'une fois par ouverture (Android affiche une fenêtre de confirmation à chaque demande) */
    private boolean libre = false;   /* après « Quitter » : plus d'épinglage, la tablette est utilisable normalement jusqu'au prochain démarrage de l'application */
    private boolean admin = false;   /* vrai dans les réglages du vidéobooth : la barre du système reste visible */
    private int touches = 0;
    private long premiereTouche = 0;
    private PermissionRequest enAttente;
    private boolean horsLigne = false;
    private boolean pageHorsLigne = false;   /* vrai tant que l'écran « Pas de connexion » est affiché : c'est lui, et non horsLigne, qui commande les nouvelles tentatives */
    private final Handler tempo = new Handler(Looper.getMainLooper());
    private android.net.ConnectivityManager.NetworkCallback reseau;
    private final Runnable reessayer = new Runnable() {
        @Override public void run() { if (pageHorsLigne && web != null) { web.loadUrl(ADRESSE); tempo.postDelayed(this, 6000); } }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        FrameLayout racine = new FrameLayout(this);
        racine.addView(web, new FrameLayout.LayoutParams(-1, -1));
        /* zone cachée en haut à gauche : 5 appuis rapides ouvrent la sortie (réservée au personnel) */
        View coin = new View(this);
        int t = (int) (110 * getResources().getDisplayMetrics().density);
        racine.addView(coin, new FrameLayout.LayoutParams(t, t));
        coin.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { toucheCoin(); } });
        setContentView(racine);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " VespraVideobooth/1.0");
        web.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { return true; } });
        web.setLongClickable(false);

        /* le vidéobooth prévient l'application quand les réglages (après le code) s'ouvrent ou se ferment */
        web.addJavascriptInterface(new Object() {
            /* clé d'application : prouve au site que c'est bien cette application (et non un navigateur) */
            @JavascriptInterface public String cle() { return BuildConfig.APP_KEY; }
            @JavascriptInterface public void code(String c) { if (c != null && c.matches("\\d{4,12}")) getSharedPreferences("vb", MODE_PRIVATE).edit().putString("code", c).apply(); }
            @JavascriptInterface public int versionApk() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; } }
            @JavascriptInterface public void majApk(final String adresse) { new Thread(new Runnable() { @Override public void run() { telechargerMaj(adresse); } }).start(); }
            @JavascriptInterface public void quitter() { runOnUiThread(new Runnable() { @Override public void run() { MainActivity.this.quitter(); } }); }
            @JavascriptInterface public void admin(final boolean on) {
                runOnUiThread(new Runnable() { @Override public void run() { admin = on; plein(); } });
            }
        }, "VespraAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String h = r.getUrl().getHost();
                return !(h != null && (h.equals(HOTE) || h.endsWith("." + HOTE)));   /* seuls les pages du site s'ouvrent */
            }
            @Override public void onPageStarted(WebView v, String u, Bitmap f) { horsLigne = false; if (u != null && u.startsWith("http")) pageHorsLigne = false; }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    horsLigne = true; pageHorsLigne = true;
                    String detail = Build.VERSION.SDK_INT >= 23 ? (e.getErrorCode() + " · " + e.getDescription()) : "";
                    v.loadDataWithBaseURL(null, PAGE_HORS_LIGNE.replace("%DETAIL%", detail.replace("<", "")), "text/html", "utf-8", null);
                    tempo.removeCallbacks(reessayer); tempo.postDelayed(reessayer, 5000);   /* nouvelle tentative toute seule, jusqu'au retour du réseau */
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest r) {
                Uri o = r.getOrigin();
                String h = o == null ? null : o.getHost();
                if (h == null || !(h.equals(HOTE) || h.endsWith("." + HOTE))) { r.deny(); return; }
                if (Build.VERSION.SDK_INT >= 23 && (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)) {
                    enAttente = r;
                    requestPermissions(new String[]{ Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO }, CODE_PERMISSIONS);
                } else r.grant(r.getResources());
            }
        });

        if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[]{ Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO }, CODE_PERMISSIONS);
        if (b != null) web.restoreState(b); else web.loadUrl(ADRESSE);
        inviterApplicationAccueil();
        /* au démarrage de la tablette, le réseau (Wi-Fi ou 4G) arrive parfois après l'application : dès qu'il est là, la page se recharge toute seule */
        try {
            final android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm != null && Build.VERSION.SDK_INT >= 24) {
                reseau = new android.net.ConnectivityManager.NetworkCallback() {
                    @Override public void onAvailable(android.net.Network n) {
                        runOnUiThread(new Runnable() { @Override public void run() { if (pageHorsLigne && web != null) web.loadUrl(ADRESSE); } });
                    }
                };
                cm.registerDefaultNetworkCallback(reseau);
            }
        } catch (Exception e) { }
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] res) {
        if (code != CODE_PERMISSIONS || enAttente == null) return;
        boolean ok = res.length > 0;
        for (int x : res) if (x != PackageManager.PERMISSION_GRANTED) ok = false;
        if (ok) enAttente.grant(enAttente.getResources()); else enAttente.deny();
        enAttente = null;
    }

    /* première ouverture : propose de faire de Vespra Vidéobooth l'application d'accueil (démarrage automatique) */
    private void inviterApplicationAccueil() {
        final SharedPreferences p = getSharedPreferences("vb", MODE_PRIVATE);
        if (p.getBoolean("accueil_propose", false)) return;
        p.edit().putBoolean("accueil_propose", true).apply();
        tempo.postDelayed(new Runnable() { @Override public void run() {
            Toast.makeText(MainActivity.this, "Choisissez « Vespra Vidéobooth » puis « Toujours » pour qu'il s'ouvre au démarrage", Toast.LENGTH_LONG).show();
            try { Intent h = new Intent(Intent.ACTION_MAIN); h.addCategory(Intent.CATEGORY_HOME); startActivity(h); } catch (Exception e) { }
        } }, 2500);
    }

    private void toucheCoin() {
        long n = System.currentTimeMillis();
        if (n - premiereTouche > 3000) { touches = 0; premiereTouche = n; }
        if (++touches < 5) return;
        touches = 0;
        final EditText code = new EditText(this);
        code.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        code.setHint("Code");
        new AlertDialog.Builder(this).setTitle("Sortie du vidéobooth").setView(code)
            .setPositiveButton("Réglages Android", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) {
                if (!codeSortie().equals(code.getText().toString().trim())) { Toast.makeText(MainActivity.this, "Code incorrect", Toast.LENGTH_SHORT).show(); return; }
                try { if (epingle()) stopLockTask(); } catch (Exception e) { }
                startActivity(new Intent(Settings.ACTION_SETTINGS));
            } })
            .setNeutralButton("Application d'accueil", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) {
                if (!codeSortie().equals(code.getText().toString().trim())) { Toast.makeText(MainActivity.this, "Code incorrect", Toast.LENGTH_SHORT).show(); return; }
                try { if (epingle()) stopLockTask(); } catch (Exception e) { }
                try { startActivity(new Intent(Settings.ACTION_HOME_SETTINGS)); } catch (Exception e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
            } })
            .setNegativeButton("Quitter l'application", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) {
                if (!codeSortie().equals(code.getText().toString().trim())) { Toast.makeText(MainActivity.this, "Code incorrect", Toast.LENGTH_SHORT).show(); return; }
                quitter();
            } })
            .show();
    }

    /* sortie complète : épinglage levé, barres visibles, et ouverture de l'écran d'accueil habituel de la tablette (Samsung One UI, sinon choix de l'application d'accueil) */
    private void quitter() {
        libre = true;
        try { if (epingle()) stopLockTask(); } catch (Exception e) { }
        plein();
        /* on ouvre l'écran d'accueil de la tablette (Samsung One UI…) — pas notre propre appli, qui est aussi déclarée comme accueil — puis on ferme le vidéobooth */
        try {
            Intent h = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            for (android.content.pm.ResolveInfo ri : getPackageManager().queryIntentActivities(h, 0)) {
                if (getPackageName().equals(ri.activityInfo.packageName)) continue;
                Intent i = new Intent(h); i.setClassName(ri.activityInfo.packageName, ri.activityInfo.name); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                tempo.postDelayed(new Runnable() { @Override public void run() { finishAndRemoveTask(); } }, 600);
                return;
            }
            startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));   /* aucun autre écran d'accueil trouvé : choix de l'application d'accueil */
        } catch (Exception e) {
            try { startActivity(new Intent(Settings.ACTION_SETTINGS)); } catch (Exception e2) { }
        }
    }

    /* code choisi dans le back-office (Logiciels), mémorisé à chaque connexion ; 0104 tant qu'il n'a jamais été reçu */
    private String codeSortie() { return getSharedPreferences("vb", MODE_PRIVATE).getString("code", CODE_SORTIE); }

    private void message(final String t) { runOnUiThread(new Runnable() { @Override public void run() { Toast.makeText(MainActivity.this, t, Toast.LENGTH_LONG).show(); } }); }

    /* Mise à jour de l'application sans la retélécharger à la main : le fichier est récupéré sur le site (avec la clé de l'application)
       puis remis au système, qui demande une confirmation. Les réglages et les vidéos de la tablette sont conservés. */
    private void telechargerMaj(String adresse) {
        try {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                message("Autorisez d'abord « Vespra Vidéobooth » à installer des applications, puis relancez la mise à jour.");
                runOnUiThread(new Runnable() { @Override public void run() { try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { } } });
                return;
            }
            URL u = new URL(adresse);
            if (!"https".equals(u.getProtocol()) || u.getHost() == null || !(u.getHost().equals(HOTE) || u.getHost().endsWith("." + HOTE))) { message("Adresse de mise à jour refusée."); return; }
            message("Téléchargement de la mise à jour…");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setRequestProperty("x-vespra-app", BuildConfig.APP_KEY);
            c.setConnectTimeout(15000); c.setReadTimeout(60000);
            if (c.getResponseCode() != 200) { message("Mise à jour indisponible (" + c.getResponseCode() + ")."); return; }
            PackageInstaller pi = getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            int id = pi.createSession(sp);
            PackageInstaller.Session se = pi.openSession(id);
            InputStream in = c.getInputStream(); OutputStream out = se.openWrite("maj.apk", 0, -1);
            byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n);
            se.fsync(out); out.close(); in.close();
            Intent r = new Intent(this, InstallReceiver.class);
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            se.commit(PendingIntent.getBroadcast(this, id, r, fl).getIntentSender());
        } catch (Exception e) { message("Mise à jour impossible : " + e.getMessage()); }
    }

    /* Mode kiosque complet : seulement si l'appli est « propriétaire de l'appareil » (activé une fois par adb).
       Barre d'état, boutons Retour / Accueil / Récents, menu d'extinction : tout est bloqué, le tactile fonctionne. */
    private void verrouillerKiosque() {
        try {
            android.app.admin.DevicePolicyManager dpm = (android.app.admin.DevicePolicyManager) getSystemService(DEVICE_POLICY_SERVICE);
            if (dpm == null || !dpm.isDeviceOwnerApp(getPackageName())) return;
            android.content.ComponentName cn = new android.content.ComponentName(this, AdminReceiver.class);
            dpm.setLockTaskPackages(cn, new String[]{ getPackageName() });
            if (Build.VERSION.SDK_INT >= 28) dpm.setLockTaskFeatures(cn, android.app.admin.DevicePolicyManager.LOCK_TASK_FEATURE_NONE);
            /* sécurités permanentes : pas de réinitialisation d'usine, pas de mode sans échec, pas de nouvel utilisateur ; caméra et micro déjà accordés (aucune fenêtre d'autorisation en kiosque) */
            try { dpm.addUserRestriction(cn, android.os.UserManager.DISALLOW_FACTORY_RESET); } catch (Exception e) { }
            try { dpm.addUserRestriction(cn, android.os.UserManager.DISALLOW_SAFE_BOOT); } catch (Exception e) { }
            try { dpm.addUserRestriction(cn, android.os.UserManager.DISALLOW_ADD_USER); } catch (Exception e) { }
            if (Build.VERSION.SDK_INT >= 23) {
                try { dpm.setPermissionGrantState(cn, getPackageName(), Manifest.permission.CAMERA, android.app.admin.DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED); } catch (Exception e) { }
                try { dpm.setPermissionGrantState(cn, getPackageName(), Manifest.permission.RECORD_AUDIO, android.app.admin.DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED); } catch (Exception e) { }
            }
            if (!epingle()) startLockTask();
        } catch (Exception e) { }
    }

    private boolean epingle() {
        try { return ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE; }
        catch (Exception e) { return false; }
    }

    /* Invités : barres masquées ET épinglage de l'application, ce qui empêche le balayage depuis le bas de faire apparaître la barre.
       Réglages (après le code) : épinglage levé, barre visible en permanence. */
    private void plein() {
        if (admin || libre) {
            pinDemande = false;
            try { if (epingle()) stopLockTask(); } catch (Exception e) { }
            if (Build.VERSION.SDK_INT >= 30) {
                getWindow().setDecorFitsSystemWindows(true);
                WindowInsetsController c = getWindow().getInsetsController();
                if (c != null) { c.show(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT); }
            } else {
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            }
            return;
        }
        verrouillerKiosque();
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
        /* plus d'épinglage : Android affichait à chaque ouverture la fenêtre « L'application est épinglée ». Les barres restent masquées (glissement depuis le bord = affichage passager). */
    }
    @Override protected void onResume() { super.onResume(); plein(); web.onResume(); if (pageHorsLigne) web.loadUrl(ADRESSE); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) plein(); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    /* le retour de la tablette ne quitte pas le vidéobooth (les invités ne le ferment pas par erreur) */
    @Override public void onBackPressed() { }
    @Override protected void onDestroy() {
        try { if (reseau != null) ((android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(reseau); } catch (Exception e) { }
        tempo.removeCallbacksAndMessages(null); web.destroy(); super.onDestroy(); }

    private static final String PAGE_HORS_LIGNE = "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><body style=\"margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:sans-serif;background:#fff;color:#0C0F14;text-align:center\"><h1 style='font-size:26px;margin:0 0 10px'>Pas de connexion</h1><p style='color:#646D7C;margin:0'>Vérifiez la connexion de la tablette (Wi-Fi ou 4G). Nouvelle tentative automatique…</p><p style='color:#9aa3b2;margin:18px 0 0;font-size:13px'>%DETAIL%</p></body>";
}
