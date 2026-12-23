package studio.inelanetian.wildfall;

import android.webkit.JavascriptInterface;

// JavaScript interface "AndroidLan" used only by the Wildfall game running inside the app.
public final class LanBridge {
    private final LanHub hub;

    public LanBridge(LanHub hub) { this.hub = hub; }

    @JavascriptInterface public String startHost(String label) { return hub.startHost(label); }
    @JavascriptInterface public void stopHost() { hub.stopHost(); }
    @JavascriptInterface public String hostInfo() { return hub.hostInfo(); }
    @JavascriptInterface public void sendClient(int id, String text) { hub.sendToClient(id, text); }
    @JavascriptInterface public void closeClient(int id) { hub.closeClient(id); }
    @JavascriptInterface public String scan() { return hub.scan(); }
    @JavascriptInterface public String join(String ip, int port) { return hub.join(ip, port); }
    @JavascriptInterface public void send(String text) { hub.send(text); }
    @JavascriptInterface public void leave() { hub.leave(); }
}
