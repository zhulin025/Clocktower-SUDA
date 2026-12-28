package com.zhulin014.clocktower;

import android.os.Handler;
import android.os.Looper;

import org.json.JSONException;
import org.json.JSONObject;

import java.net.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** One active room per game view. The JS client owns the hello/resume protocol. */
final class RoomChannel {
    interface Sink { void deliver(JSONObject message); }

    private static final String LEAVE = "{\"type\":\"leave\"}";
    private final Handler main = new Handler(Looper.getMainLooper());
    private final OkHttpClient internet = new OkHttpClient.Builder()
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .connectTimeout(10, TimeUnit.SECONDS)
            .writeTimeout(10, TimeUnit.SECONDS)
            .pingInterval(12, TimeUnit.SECONDS)
            .build();
    private final OkHttpClient local = internet.newBuilder().proxy(Proxy.NO_PROXY).build();
    private Sink sink;
    private Connection current;

    RoomChannel(Sink sink) {
        this.sink = sink;
    }

    static String publicUrl(String room) {
        if (room == null || !("new".equals(room) || room.matches("[0-9A-F]{6}"))) return null;
        return "wss://suda.halili.win/fps/play/" + room;
    }

    static String lanUrl(String address) {
        if (address == null || address.length() > 21) return null;
        String[] parts = address.split(":", -1);
        if (parts.length != 2 || !parts[1].matches("[1-9][0-9]{0,4}")
                || Integer.parseInt(parts[1]) > 65535) return null;
        String[] octets = parts[0].split("\\.", -1);
        if (octets.length != 4) return null;
        for (String octet : octets) {
            if (!octet.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(octet) > 255) return null;
        }
        int a = Integer.parseInt(octets[0]), b = Integer.parseInt(octets[1]);
        if (!(a == 10 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168))) return null;
        return "ws://" + address + "/play";
    }

    // Main-thread entry points. OkHttp queues writes in call order.
    void handle(JSONObject message) {
        int id = message.optInt("id", 0);
        if (sink == null || id <= 0) return;
        String op = message.optString("op");
        if ("connect".equals(op) || "connectPublic".equals(op)) {
            stop(false);
            boolean cloud = "connectPublic".equals(op);
            String url = cloud ? publicUrl(message.optString("room")) : lanUrl(message.optString("host"));
            Connection c = new Connection(id, cloud);
            current = c;
            if (url == null) {
                c.finish(1008, cloud ? "无效的公网房间码。" : "仅支持 Mac 局域网地址。");
                return;
            }
            try {
                Request request = new Request.Builder().url(url).build();
                c.socket = (cloud ? internet : local).newWebSocket(request, c);
            } catch (RuntimeException error) {
                c.finish(1006, c.unavailable);
            }
            return;
        }
        Connection c = current;
        if (c == null || c.id != id) return;
        if ("disconnect".equals(op)) {
            stop(message.optBoolean("leaving", true));
        } else if ("send".equals(op)) {
            String text = message.optString("text", "");
            if (text.isEmpty() || text.length() > 4096
                    || text.getBytes(StandardCharsets.UTF_8).length > 4096) return;
            if (c.socket.queueSize() > 32768 || !c.socket.send(text)) {
                c.socket.cancel();
                c.finish(1006, "网络繁忙，请重新连接。");
            } else if (LEAVE.equals(text)) {
                c.sentLeave = true;
            }
        }
    }

    private void stop(boolean leaving) {
        Connection c = current;
        current = null;
        if (c == null || c.socket == null) return;
        if (leaving) {
            if (!c.sentLeave) c.socket.send(LEAVE);
            // A graceful close drains the leave command before the close frame.
            c.socket.close(1000, "left");
        } else {
            // Retain the room seat for a token-based reconnect.
            c.socket.cancel();
        }
    }

    void destroy() {
        sink = null;
        stop(true);
        main.removeCallbacksAndMessages(null);
    }

    private final class Connection extends WebSocketListener {
        final int id;
        final String unavailable;
        final AtomicInteger pending = new AtomicInteger();
        WebSocket socket;
        boolean sentLeave;

        Connection(int id, boolean cloud) {
            this.id = id;
            unavailable = cloud ? "无法连接公网房间，请检查网络后重试。"
                    : "无法连接 Mac，请检查同一 Wi-Fi、地址和本地网络权限。";
        }

        @Override public void onMessage(WebSocket ws, String text) {
            if (text.length() > 1048576 || pending.incrementAndGet() > 90) {
                main.post(() -> finish(1009, "网络繁忙，请重新连接。"));
                ws.cancel();
                return;
            }
            main.post(() -> {
                pending.decrementAndGet();
                if (current != this || sink == null) return;
                try {
                    sink.deliver(new JSONObject().put("op", "message").put("id", id).put("text", text));
                } catch (JSONException impossible) {
                    throw new AssertionError(impossible);
                }
            });
        }

        @Override public void onMessage(WebSocket ws, ByteString bytes) {
            ws.close(1003, "text required");
            main.post(() -> finish(1003, "房间协议不兼容。"));
        }

        @Override public void onClosing(WebSocket ws, int code, String reason) {
            ws.close(1000, null);
            main.post(() -> finish(code, unavailable));
        }

        @Override public void onClosed(WebSocket ws, int code, String reason) {
            main.post(() -> finish(code, unavailable));
        }

        @Override public void onFailure(WebSocket ws, Throwable failure, Response response) {
            main.post(() -> finish(1006, unavailable));
        }

        void finish(int code, String reason) {
            if (current != this || sink == null) return;
            current = null;
            try {
                sink.deliver(new JSONObject().put("op", "closed").put("id", id)
                        .put("code", code).put("reason", reason));
            } catch (JSONException impossible) {
                throw new AssertionError(impossible);
            }
        }
    }
}
