#!/usr/bin/env python3
"""Patch the generated Capacitor MainActivity: pinch zoom + a native print bridge (window.BillauraPrint)."""
import os, re, sys, glob
root = sys.argv[1] if len(sys.argv) > 1 else 'android/app/src/main/java'
files = glob.glob(os.path.join(root, '**', 'MainActivity.java'), recursive=True)
if not files:
    sys.exit('MainActivity.java not found')
main = files[0]
src = open(main).read()
pkg = re.search(r'^\s*package\s+([\w.]+)\s*;', src, re.M).group(1)

bridge = '''package %s;

import android.app.Activity;
import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class BillauraPrintBridge {
    private final Activity activity;
    private WebView keep;

    public BillauraPrintBridge(Activity a) {
        activity = a;
    }

    @JavascriptInterface
    public void print(final String html, final String title) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    final String name = (title == null || title.length() == 0) ? "Billaura" : title;
                    keep = new WebView(activity);
                    keep.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            try {
                                PrintManager pm = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(name);
                                pm.print(name, adapter, new PrintAttributes.Builder().build());
                            } catch (Exception e) {
                            }
                        }
                    });
                    keep.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
                } catch (Exception e) {
                }
            }
        });
    }
}
''' % pkg
open(os.path.join(os.path.dirname(main), 'BillauraPrintBridge.java'), 'w').write(bridge)

if 'BillauraPrintBridge' not in src:
    code = '''
    @Override
    public void onStart() {
        super.onStart();
        try {
            android.webkit.WebView wv = this.getBridge().getWebView();
            android.webkit.WebSettings ws = wv.getSettings();
            ws.setSupportZoom(true);
            ws.setBuiltInZoomControls(true);
            ws.setDisplayZoomControls(false);
            wv.addJavascriptInterface(new BillauraPrintBridge(this), "BillauraPrint");
        } catch (Exception e) {
        }
    }
'''
    if 'onStart' in src:
        sys.exit('MainActivity already has onStart - patch manually')
    m = re.search(r'class\s+MainActivity[^{]*\{', src)
    src = src[:m.end()] + code + src[m.end():]
    open(main, 'w').write(src)
print('patched', main, 'package', pkg)
