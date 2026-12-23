package ch.zth.stats;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.StrictMode;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** ZTH Stats : le site https://caloug.github.io/zth/ dans une appli plein écran (les stats se mettent à jour toutes seules). */
// The Android app is a full-screen browser ("WebView") showing the website, so
// updating the site updates the app: no new APK needed.
public class MainActivity extends Activity {
    static final String HOME = "https://caloug.github.io/zth/";
    private WebView web;

    // True if an address belongs to our site (only those open inside the app).
    static boolean isOwn(Uri u) {
        return u != null && "https".equals(u.getScheme()) && "caloug.github.io".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/zth");
    }

    // onCreate runs when the app opens: build the screen, configure the WebView.
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // partage d'image sur Android < 10 : autorise une URI file:// vers le cache de l'appli
        StrictMode.setVmPolicy(new StrictMode.VmPolicy.Builder().build());

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        // Android 15+ dessine sous les barres système : on garde le site hors de la barre d'état et de la barre de navigation
        root.setOnApplyWindowInsetsListener((View v, WindowInsets in) -> {
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in;
        });
        setContentView(root);
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " ZTHStatsApp/1");
        web.addJavascriptInterface(new Bridge(), "ZTHApp");

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (isOwn(u)) return false;                   // pages du site : dans l'appli
                openOutside(u);                                // le reste (guides, liens externes) : dans le navigateur
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                String html = "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'>"
                        + "<body style='margin:0;background:#000;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'>"
                        + "<div><p style='font-size:20px;font-weight:700'>Pas de connexion</p><p style='color:#A1A1AA'>Les stats s'afficheront dès que la tablette sera en ligne.</p>"
                        + "<button onclick=\"location.href='" + HOME + "'\" style='margin-top:12px;padding:12px 24px;border-radius:999px;border:0;background:#EF233C;color:#fff;font-weight:700;font-size:16px'>Réessayer</button></div>";
                v.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            }
        });
        // la carte de stats est un « blob: » : on la lit en JS et on l'enregistre dans la galerie
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url.startsWith("blob:")) {
                web.evaluateJavascript("fetch('" + url + "').then(r=>r.blob()).then(b=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b);}))"
                        + ".then(d=>ZTHApp.saveImage(d.split(',')[1]))", null);
            } else openOutside(Uri.parse(url));
        });

        if (state != null) web.restoreState(state);
        else {
            Uri d = getIntent().getData();
            web.loadUrl(isOwn(d) ? d.toString() : HOME);
        }
    }

    @Override
    // Called when a link to the site is opened while the app is already running.
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        Uri d = i.getData();
        if (isOwn(d)) web.loadUrl(d.toString());
    }

    @Override
    // Keeps the page when the screen rotates; below it, "back" goes back a page.
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }

    private void openOutside(Uri u) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
    }

    private void toast(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_SHORT).show()); }

    /** Enregistre un PNG : galerie (dossier Pictures/ZTH) sur Android 10+, sinon fichier dans le cache. Renvoie l'URI ou null. */
    private Uri savePng(byte[] png) {
        String name = "zth-carte-" + System.currentTimeMillis() + ".png";
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/ZTH");
                Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return null;
                try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(png); }
                return uri;
            }
            File dir = getExternalCacheDir() != null ? getExternalCacheDir() : getCacheDir();
            File f = new File(dir, name);
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(png); }
            return Uri.fromFile(f);
        } catch (Exception e) {
            return null;
        }
    }

    /** Fonctions appelées par le site (window.ZTHApp) quand il tourne dans l'appli. */
    class Bridge {
        @JavascriptInterface
        public void saveImage(String b64) {
            Uri u = savePng(Base64.decode(b64, Base64.DEFAULT));
            if (u == null) { toast("Impossible d'enregistrer l'image"); return; }
            if (Build.VERSION.SDK_INT >= 29) toast("Image enregistrée dans la galerie (dossier ZTH)");
            else shareUri(u, null);
        }

        @JavascriptInterface
        public void shareImage(String b64, String text) {
            Uri u = savePng(Base64.decode(b64, Base64.DEFAULT));
            if (u == null) { toast("Impossible de partager l'image"); return; }
            shareUri(u, text);
        }

        @JavascriptInterface
        public void shareText(String title, String url) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_SUBJECT, title);
            i.putExtra(Intent.EXTRA_TEXT, url);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Partager")));
        }

        private void shareUri(Uri u, String text) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("image/png");
            i.putExtra(Intent.EXTRA_STREAM, u);
            if (text != null) i.putExtra(Intent.EXTRA_TEXT, text);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Partager la carte")));
        }
    }
}
