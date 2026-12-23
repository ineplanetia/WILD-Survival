package studio.inelanetian.wildfall;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Pure Java local Wi-Fi helper for Android WebView multiplayer.
 * Uses only local sockets: TCP carries WebRTC signaling, UDP beacons discover rooms on Wi-Fi.
 * It compiles on plain JDK 17 and never needs the Internet.
 */
public final class LanHub {
    public interface Listener { void onEvent(String json); }

    private static final int UDP_PORT = 47931;
    private static final String MAGIC = "WFLAN1|";
    private static final int MAX_LINE = 32768;

    private final Listener listener;
    private ServerSocket server;
    private DatagramSocket udpIn;
    private Thread acceptThread, beaconThread, udpThread;
    private volatile boolean hosting = false;
    private volatile boolean running = true;
    private volatile int tcpPort = 0;
    private volatile String label = "Лагерь друзей";
    private final AtomicInteger nextClient = new AtomicInteger(1);
    private final Map<Integer, Socket> hostClients = new ConcurrentHashMap<>();
    private final Map<String, Beacon> beacons = new ConcurrentHashMap<>();

    private static final class Beacon {
        String ip, label; int port; long seen;
        Beacon(String ip, int port, String label, long seen) { this.ip = ip; this.port = port; this.label = label; this.seen = seen; }
    }

    private volatile Socket guestSocket;
    private volatile Thread guestThread;
    private volatile boolean joined = false;

    public LanHub(Listener listener) {
        this.listener = listener;
        startUdpListener();
    }

    public synchronized String startHost(String roomLabel) {
        stopHost();
        try {
            label = cleanLabel(roomLabel);
            for (int port = 47940; port < 47952; port++) {
                try { server = new ServerSocket(); server.setReuseAddress(true); server.bind(new InetSocketAddress(port)); tcpPort = port; break; }
                catch (IOException ignored) { server = null; }
            }
            if (server == null) return "{\"ok\":false,\"error\":\"Порты Wi-Fi заняты\"}";
            hosting = true;
            acceptThread = new Thread(this::acceptLoop, "wildfall-lan-accept");
            acceptThread.setDaemon(true); acceptThread.start();
            beaconThread = new Thread(this::beaconLoop, "wildfall-lan-beacon");
            beaconThread.setDaemon(true); beaconThread.start();
            return "{\"ok\":true,\"port\":" + tcpPort + ",\"ips\":[" + quoteList(localIps()) + "]}";
        } catch (Exception e) {
            stopHost();
            return "{\"ok\":false,\"error\":" + quote(e.getMessage() == null ? "Ошибка Wi-Fi" : e.getMessage()) + "}";
        }
    }

    public synchronized String hostInfo() {
        return "{\"port\":" + (hosting ? tcpPort : 0) + ",\"clients\":" + hostClients.size() + ",\"ips\":[" + quoteList(localIps()) + "]}";
    }

    public synchronized void stopHost() {
        hosting = false;
        tcpPort = 0;
        for (Socket s : hostClients.values()) closeQuiet(s);
        hostClients.clear();
        if (server != null) { closeQuiet(server); server = null; }
    }

    private void acceptLoop() {
        while (hosting && server != null) {
            try {
                final Socket socket = server.accept();
                socket.setTcpNoDelay(true);
                final int id = nextClient.getAndIncrement();
                hostClients.put(id, socket);
                emit("{\"type\":\"hostJoin\",\"id\":" + id + "}");
                Thread worker = new Thread(() -> serveClient(id, socket), "wildfall-lan-client-" + id);
                worker.setDaemon(true); worker.start();
            } catch (IOException e) {
                if (!hosting) return;
            }
        }
    }

    private void serveClient(int id, Socket socket) {
        try {
            InputStream in = socket.getInputStream();
            while (hosting && !socket.isClosed()) {
                String line = readLine(in);
                if (line == null) break;
                if (!line.isEmpty()) emit("{\"type\":\"hostData\",\"id\":" + id + ",\"data\":" + quote(line) + "}");
            }
        } catch (Exception ignored) { }
        hostClients.remove(id);
        closeQuiet(socket);
        if (hosting) emit("{\"type\":\"hostLeave\",\"id\":" + id + "}");
    }

    public void sendToClient(int id, String message) {
        Socket s = hostClients.get(id);
        writeLine(s, message);
    }

    public void closeClient(int id) {
        Socket s = hostClients.remove(id);
        if (s != null) closeQuiet(s);
    }

    // Guest side: plain local TCP link to another Android phone running LanHub.
    public synchronized String join(String ip, int port) {
        leave();
        if (!isLocalIpv4(ip) || port < 1024 || port > 65535) return "{\"ok\":false,\"error\":\"Неверный адрес в локальной сети\"}";
        try {
            Socket s = new Socket();
            s.setTcpNoDelay(true);
            s.connect(new InetSocketAddress(InetAddress.getByName(ip), port), 3500);
            guestSocket = s;
            joined = true;
            guestThread = new Thread(() -> guestLoop(s), "wildfall-lan-join");
            guestThread.setDaemon(true); guestThread.start();
            return "{\"ok\":true}";
        } catch (Exception e) {
            leave();
            return "{\"ok\":false,\"error\":\"Не удалось достучаться до телефона по Wi-Fi\"}";
        }
    }

    private void guestLoop(Socket s) {
        try {
            InputStream in = s.getInputStream();
            while (joined && !s.isClosed()) {
                String line = readLine(in);
                if (line == null) break;
                if (!line.isEmpty()) emit("{\"type\":\"guestData\",\"data\":" + quote(line) + "}");
            }
        } catch (Exception ignored) { }
        boolean was; synchronized (this) { was = joined; joined = false; }
        closeQuiet(s);
        if (was) emit("{\"type\":\"guestEnd\"}");
    }

    public void send(String message) {
        Socket s = guestSocket;
        if (s != null) writeLine(s, message);
    }

    public synchronized void leave() {
        joined = false;
        Socket s = guestSocket;
        guestSocket = null;
        if (s != null) closeQuiet(s);
    }

    // UDP auto-discovery of games on the same Wi-Fi.
    private void startUdpListener() {
        udpThread = new Thread(() -> {
            try (DatagramSocket sock = new DatagramSocket(null)) {
                sock.setReuseAddress(true);
                sock.bind(new InetSocketAddress(UDP_PORT));
                udpIn = sock;
                byte[] buf = new byte[1024];
                while (running) {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    try {
                        sock.receive(p);
                        String text = new String(p.getData(), p.getOffset(), p.getLength(), StandardCharsets.UTF_8);
                        if (!text.startsWith(MAGIC)) continue;
                        int a = MAGIC.length(), bar = text.indexOf('|', a);
                        if (bar < 0) continue;
                        int port = Integer.parseInt(text.substring(a, bar));
                        String labelRaw = text.substring(bar + 1);
                        String ip = p.getAddress().getHostAddress();
                        beacons.put(ip + ":" + port, new Beacon(ip, port, labelRaw, System.currentTimeMillis()));
                    } catch (Exception ignored) { }
                }
            } catch (Exception ignored) { }
        }, "wildfall-udp-listen");
        udpThread.setDaemon(true);
        udpThread.start();
    }

    private void beaconLoop() {
        try (DatagramSocket out = new DatagramSocket()) {
            out.setBroadcast(true);
            while (hosting) {
                String msg = MAGIC + tcpPort + "|" + label;
                byte[] data = msg.getBytes(StandardCharsets.UTF_8);
                sendBeacon(out, data, "255.255.255.255");
                for (String addr : broadcastAddresses()) sendBeacon(out, data, addr);
                // Also loop to self on local address for instant self-tests.
                List<String> ips = localIps();
                for (String ip : ips) sendBeacon(out, data, ip);
                Thread.sleep(1200);
            }
        } catch (Exception ignored) { }
    }

    private static void sendBeacon(DatagramSocket out, byte[] data, String address) {
        try { out.send(new DatagramPacket(data, data.length, InetAddress.getByName(address), UDP_PORT)); }
        catch (Exception ignored) { }
    }

    public String scan() {
        long now = System.currentTimeMillis();
        StringBuilder json = new StringBuilder("[");
        boolean first = true;
        for (Map.Entry<String, Beacon> e : beacons.entrySet()) {
            Beacon b = e.getValue();
            if (now - b.seen > 7000) { beacons.remove(e.getKey(), b); continue; }
            if (!first) json.append(',');
            first = false;
            json.append("{\"ip\":").append(quote(b.ip)).append(",\"port\":").append(b.port)
                .append(",\"label\":").append(quote(b.label)).append('}');
        }
        return json.append(']').toString();
    }

    public void destroy() {
        running = false;
        stopHost();
        leave();
        if (udpIn != null) closeQuiet(udpIn);
    }

    static List<String> localIps() {
        List<String> result = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> nets = NetworkInterface.getNetworkInterfaces();
            while (nets != null && nets.hasMoreElements()) {
                NetworkInterface ni = nets.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) result.add(a.getHostAddress());
                }
            }
        } catch (Exception ignored) { }
        if (result.isEmpty()) result.add("127.0.0.1");
        return result;
    }

    private static List<String> broadcastAddresses() {
        List<String> out = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> nets = NetworkInterface.getNetworkInterfaces();
            while (nets != null && nets.hasMoreElements()) {
                NetworkInterface ni = nets.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    InetAddress b = ia.getBroadcast();
                    if (b != null) out.add(b.getHostAddress());
                }
            }
        } catch (Exception ignored) { }
        return out;
    }

    private static boolean isLocalIpv4(String ip) {
        if (ip == null || !ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return false;
        for (String part : ip.split("\\.")) if (Integer.parseInt(part) > 255) return false;
        return ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.") || ip.startsWith("127.") || ip.startsWith("169.254.");
    }

    private static String cleanLabel(String s) {
        String t = s == null ? "Лагерь" : s.replace('\n', ' ').replace('\r', ' ').replace('|', ' ').trim();
        return t.length() > 22 ? t.substring(0, 22) : (t.isEmpty() ? "Лагерь" : t);
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        while (true) {
            int c = in.read();
            if (c < 0) return b.size() == 0 ? null : b.toString(StandardCharsets.UTF_8);
            if (c == '\n') return b.toString(StandardCharsets.UTF_8).replace("\r", "");
            if (b.size() < MAX_LINE) b.write(c);
            else throw new IOException("line too long");
        }
    }

    private static void writeLine(Socket s, String text) {
        if (s == null || s.isClosed()) return;
        String clean = text.replace('\n', ' ').replace('\r', ' ');
        try {
            byte[] bytes = (clean + "\n").getBytes(StandardCharsets.UTF_8);
            synchronized (s) { OutputStream out = s.getOutputStream(); out.write(bytes); out.flush(); }
        } catch (Exception ignored) { }
    }

    private void emit(String json) { try { listener.onEvent(json); } catch (Exception ignored) { } }

    private static String quote(String s) {
        if (s == null) return "\"\"";
        StringBuilder b = new StringBuilder(s.length() + 16).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default: if (c < 32) b.append(String.format("\\u%04x", (int) c)); else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    private static String quoteList(List<String> list) {
        StringBuilder b = new StringBuilder();
        for (String s : list) { if (b.length() > 0) b.append(','); b.append(quote(s)); }
        return b.toString();
    }

    private static void closeQuiet(AutoCloseable c) { try { c.close(); } catch (Exception ignored) { } }
}
