package {{PACKAGE_NAME}};

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String APP_ORIGIN = "https://memorya.naimjon.uz";
    private static final String START_URL = APP_ORIGIN + "/dashboard";
    private static final String FALLBACK_OFFLINE_URL = "file:///android_asset/index.html";

    private WebView webView;
    private TextToSpeech tts;
    private boolean ttsReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        configureSystemBars();

        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int status) {
                if (status == TextToSpeech.SUCCESS) {
                    ttsReady = true;
                    tts.setLanguage(Locale.US);
                }
            }
        });

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#FAF8F4"));
        setContentView(webView);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setLoadsImagesAutomatically(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        updateWebViewCacheMode();

        webView.addJavascriptInterface(new MemoryaAndroidBridge(), "MemoryaAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String url = uri.toString();

                if ("memorya".equalsIgnoreCase(uri.getScheme())) {
                    handleAuthDeepLink(uri);
                    return true;
                }
                if (url.startsWith("file:///")) {
                    return false;
                }
                if (url.contains("accounts.google.com")) {
                    openInCustomTabOrBrowser(url);
                    return true;
                }
                if (url.startsWith(APP_ORIGIN) || url.startsWith("https://memorya-phi.vercel.app") || url.contains("supabase.co")) {
                    return false;
                }
                openExternal(url);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                flushCookieStore();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    String failing = request.getUrl() != null ? request.getUrl().toString() : "";
                    if (!failing.startsWith("file:///") && !failing.startsWith("memorya://")) {
                        view.loadUrl(FALLBACK_OFFLINE_URL + "?fallback=1");
                    }
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient());

        if (!handleAuthDeepLink(getIntent() != null ? getIntent().getData() : null)) {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null) {
            handleAuthDeepLink(intent.getData());
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateWebViewCacheMode();
    }

    @Override
    protected void onPause() {
        flushCookieStore();
        super.onPause();
    }

    private void updateWebViewCacheMode() {
        if (webView == null) return;
        webView.getSettings().setCacheMode(
            hasNetworkConnection() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK
        );
    }

    private void flushCookieStore() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                CookieManager.getInstance().flush();
            }
        } catch (Exception ignored) {
        }
    }

    private boolean handleAuthDeepLink(Uri uri) {
        if (uri == null || !"memorya".equalsIgnoreCase(uri.getScheme())) {
            return false;
        }
        String fragment = uri.getEncodedFragment();
        String query = uri.getEncodedQuery();
        updateWebViewCacheMode();

        if (fragment != null && !fragment.isEmpty()) {
            webView.loadUrl(APP_ORIGIN + "/auth/android-complete#" + fragment);
            return true;
        }
        if (query != null && !query.isEmpty()) {
            webView.loadUrl(APP_ORIGIN + "/auth/android-complete#" + query);
            return true;
        }
        webView.loadUrl(START_URL);
        return true;
    }

    private void configureSystemBars() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.setStatusBarColor(Color.parseColor("#FAF8F4"));
            window.setNavigationBarColor(Color.parseColor("#FAF8F4"));
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    private void openInCustomTabOrBrowser(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            Bundle extras = new Bundle();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN_MR2) {
                extras.putBinder("android.support.customtabs.extra.SESSION", null);
                intent.putExtras(extras);
                intent.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", Color.parseColor("#FAF8F4"));
            }
            startActivity(intent);
        } catch (Exception ignored) {
            openExternal(url);
        }
    }

    private void openExternal(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    private boolean hasNetworkConnection() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            NetworkInfo info = cm.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (Exception e) {
            return false;
        }
    }

    private class MemoryaAndroidBridge {
        @JavascriptInterface
        public void speak(final String text, final String accent, final float rate) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (!ttsReady || tts == null || text == null || text.trim().isEmpty()) {
                        return;
                    }
                    Locale target = "gb".equalsIgnoreCase(accent) ? Locale.UK : Locale.US;
                    tts.setLanguage(target);
                    tts.setSpeechRate(rate > 0.3f ? rate : 0.95f);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "memorya_utt");
                    } else {
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
                    }
                }
            });
        }

        @JavascriptInterface
        public void stopSpeech() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (tts != null) {
                        tts.stop();
                    }
                }
            });
        }

        @JavascriptInterface
        public void vibrateTap() {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(14, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(14);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean isOnline() {
            return hasNetworkConnection();
        }

        @JavascriptInterface
        public void startGoogleSignIn(final String startUrl) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openInCustomTabOrBrowser(startUrl);
                }
            });
        }

        @JavascriptInterface
        public void flushCookies() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    flushCookieStore();
                }
            });
        }

        @JavascriptInterface
        public void openCloudWorkspace() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    updateWebViewCacheMode();
                    webView.loadUrl(START_URL);
                }
            });
        }

        @JavascriptInterface
        public void openOfflineStudio() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    webView.loadUrl(FALLBACK_OFFLINE_URL);
                }
            });
        }

        @JavascriptInterface
        public void openExternalUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openExternal(url);
                }
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        flushCookieStore();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.onDestroy();
    }
}
