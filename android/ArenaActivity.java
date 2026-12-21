package studio.cangshan.hotpot.arena;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.IOException;

public final class ArenaActivity extends Activity {
    private WebView game;
    private void fullscreen() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        fullscreen();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Request the fastest mode up to 120 Hz without switching resolution.
        android.view.Display display = getWindowManager().getDefaultDisplay();
        android.view.Display.Mode current = display.getMode();
        float hz = 0f;
        for (android.view.Display.Mode m : display.getSupportedModes()) {
            if (m.getPhysicalWidth() == current.getPhysicalWidth() &&
                m.getPhysicalHeight() == current.getPhysicalHeight() &&
                m.getRefreshRate() <= 120.5f) hz = Math.max(hz, m.getRefreshRate());
        }
        if (hz > 60.5f) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.preferredRefreshRate = hz;
            getWindow().setAttributes(params);
        }
        game = new WebView(this);
        setContentView(game);
        game.setBackgroundColor(0xff251723);
        WebSettings prefs = game.getSettings();
        prefs.setJavaScriptEnabled(true);
        prefs.setDomStorageEnabled(true);
        prefs.setAllowContentAccess(false);
        prefs.setAllowFileAccess(false);
        prefs.setBlockNetworkLoads(false);
        game.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {return true;}
        });
        // Bundle the entire game for offline play, retaining the configured
        // site's origin for the arena WebSocket. Never load remote scripts.
        try (BufferedReader site = new BufferedReader(new InputStreamReader(getAssets().open("arena.url"), "UTF-8"));
             BufferedReader in = new BufferedReader(new InputStreamReader(getAssets().open("Play.html"), "UTF-8"))) {
            StringBuilder html = new StringBuilder(10100000);
            char[] chunk = new char[16384];
            for(int n; (n = in.read(chunk)) != -1;) html.append(chunk,0,n);
            game.loadDataWithBaseURL(site.readLine(),html.toString(),"text/html","UTF-8",null);
        } catch(IOException err) {throw new IllegalStateException(err);}
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if(focused) fullscreen();
    }
    @Override public void onBackPressed() {
        game.evaluateJavascript("window.hotpotBack ? window.hotpotBack() : false", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) finish();
            }
        });
    }
    @Override public void onPause() {
        game.evaluateJavascript("window.dispatchEvent(new Event('blur'))",null);
        game.onPause();
        super.onPause();
    }
    @Override public void onResume() {
        super.onResume();
        game.onResume();
        fullscreen();
    }
    @Override public void onDestroy() {
        game.destroy();
        super.onDestroy();
    }
}
