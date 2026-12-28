package com.zhulin014.clocktower;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.TextView;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.List;

/** A transient camera preview. Only the decoded invitation is returned to the game. */
@SuppressWarnings("deprecation")
public final class ScanActivity extends Activity implements TextureView.SurfaceTextureListener,
        DisplayManager.DisplayListener {
    private static final int CAMERA_PERMISSION = 21;
    private final HandlerThread thread = new HandlerThread("Clocktower-QR");
    private final QRCodeReader reader = new QRCodeReader();
    private Handler worker;
    private TextureView preview;
    private boolean resumed, asked, started, finished;
    private int rotation;
    private volatile int generation;
    private float previewRatio;
    // Accessed only on the camera thread.
    private Camera camera;
    private long nextFrame;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        setResult(RESULT_CANCELED);
        thread.start();
        worker = new Handler(thread.getLooper());
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff091416);
        preview = new TextureView(this);
        preview.setSurfaceTextureListener(this);
        root.addView(preview, -1, -1);
        root.addView(new Finder(), -1, -1);

        TextView title = new TextView(this);
        title.setText("扫描房间邀请二维码");
        title.setTextSize(18);
        title.setTextColor(Color.WHITE);
        title.setGravity(Gravity.CENTER);
        title.getPaint().setFakeBoldText(true);
        title.setShadowLayer(6, 0, 1, Color.BLACK);
        root.addView(title, new FrameLayout.LayoutParams(-2, dp(48), Gravity.TOP | Gravity.CENTER_HORIZONTAL));

        Button cancel = new Button(this);
        cancel.setText("取消");
        cancel.setTextSize(15);
        cancel.setTextColor(0xffffcf70);
        cancel.setBackgroundColor(0xb80b181c);
        cancel.setOnClickListener(view -> finishScan(null, null));
        FrameLayout.LayoutParams pos = new FrameLayout.LayoutParams(dp(84), dp(48), Gravity.LEFT | Gravity.TOP);
        pos.leftMargin = dp(16);
        root.addView(cancel, pos);
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.view.DisplayCutout cutout = insets.getDisplayCutout();
                pos.leftMargin = dp(16) + (cutout == null ? 0 : cutout.getSafeInsetLeft());
                pos.topMargin = cutout == null ? 0 : cutout.getSafeInsetTop();
                cancel.setLayoutParams(pos);
                return insets;
            });
        }
        setContentView(root);
    }

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private final class Finder extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        Finder() { super(ScanActivity.this); }
        @Override protected void onDraw(Canvas canvas) {
            float w = getWidth(), h = getHeight(), r = Math.min(w, h) * 0.31f;
            float left = w/2-r, top = h/2-r, right = w/2+r, bottom = h/2+r;
            paint.setColor(0x90040e12);
            canvas.drawRect(0, 0, w, top, paint);
            canvas.drawRect(0, bottom, w, h, paint);
            canvas.drawRect(0, top, left, bottom, paint);
            canvas.drawRect(right, top, w, bottom, paint);
            paint.setColor(0xffffc348);
            paint.setStrokeWidth(dp(3));
            paint.setStrokeCap(Paint.Cap.SQUARE);
            for (int i = 0; i < 4; i++) {
                float x = (i & 1) == 0 ? left : right, y = i < 2 ? top : bottom;
                canvas.drawLine(x, y, x + ((i & 1) == 0 ? 1 : -1)*dp(22), y, paint);
                canvas.drawLine(x, y, x, y + (i < 2 ? 1 : -1)*dp(22), paint);
            }
            paint.setTextSize(dp(14));
            paint.setColor(Color.WHITE);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText("将邀请码对准取景框", w/2, bottom + dp(30), paint);
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        getSystemService(DisplayManager.class).registerDisplayListener(this, null);
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            startIfReady();
        } else if (!asked) {
            asked = true;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION);
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != CAMERA_PERMISSION) return;
        if (results.length == 0 || results[0] != PackageManager.PERMISSION_GRANTED)
            finishScan(null, "相机权限未开启，可直接输入房间码。");
        else startIfReady();
    }

    private void finishScan(String value, String error) {
        if (finished || isFinishing() || isDestroyed()) return;
        finished = true;
        stopPreview();
        if (value != null) setResult(RESULT_OK, new Intent().putExtra("value", value));
        else if (error != null) setResult(RESULT_CANCELED, new Intent().putExtra("error", error));
        finish();
    }

    private void startIfReady() {
        if (!resumed || finished || started || !preview.isAvailable()
                || checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return;
        SurfaceTexture surface = preview.getSurfaceTexture();
        if (surface == null) return;
        rotation = getWindowManager().getDefaultDisplay().getRotation();
        final int degrees = rotation * 90, ticket = ++generation;
        started = true;
        worker.post(() -> open(surface, degrees, ticket));
    }

    private void open(SurfaceTexture surface, int degrees, int ticket) {
        if (generation != ticket) return;
        try {
            Camera.CameraInfo info = new Camera.CameraInfo();
            int index = -1;
            for (int i=0; i<Camera.getNumberOfCameras(); i++) {
                Camera.getCameraInfo(i, info);
                if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) { index = i; break; }
            }
            if (index < 0) throw new IllegalStateException("No rear camera");
            Camera c = camera = Camera.open(index);
            if (ticket != generation) { releaseCamera(); return; }
            c.setErrorCallback((err, owner) -> cameraError(ticket));
            int angle = (info.orientation - degrees + 360) % 360;
            c.setDisplayOrientation(angle);
            Camera.Parameters p = c.getParameters();
            Camera.Size size = p.getPreviewSize();
            double best = Double.MAX_VALUE;
            for (Camera.Size s : p.getSupportedPreviewSizes()) {
                double cost = Math.abs(s.width-1280) + Math.abs(s.height-720);
                if (cost < best) { size = s; best = cost; }
            }
            p.setPreviewFormat(ImageFormat.NV21);
            p.setPreviewSize(size.width, size.height);
            List<String> modes = p.getSupportedFocusModes();
            if (modes != null && modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            else if (modes != null && modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO))
                p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO);
            c.setParameters(p);
            Camera.Size actual = c.getParameters().getPreviewSize();
            int w = actual.width, h = actual.height;
            runOnUiThread(() -> {
                if (ticket != generation) return;
                previewRatio = angle % 180 == 0 ? (float)w/h : (float)h/w;
                scalePreview();
            });
            c.setPreviewTexture(surface);
            c.setPreviewCallbackWithBuffer((data, owner) -> decode(owner, data, w, h, ticket));
            c.addCallbackBuffer(new byte[w*h*3/2]);
            c.startPreview();
        } catch (Exception ex) { cameraError(ticket); }
    }

    private void scalePreview() {
        if (previewRatio <= 0 || preview.getWidth() == 0 || preview.getHeight() == 0) return;
        float w = preview.getWidth(), h = preview.getHeight(), ratio = previewRatio*h/w;
        Matrix matrix = new Matrix();
        matrix.setScale(Math.max(1f,ratio), Math.max(1f,1f/ratio), w/2, h/2);
        preview.setTransform(matrix);
    }

    private void decode(Camera owner, byte[] bytes, int width, int height, int ticket) {
        if (generation != ticket || owner != camera) return;
        if (bytes == null) { cameraError(ticket); return; }
        long now = SystemClock.elapsedRealtime();
        if (now >= nextFrame) {
            nextFrame = now + 125;
            try {
                // QRCodeReader detects the rotation directly in the sensor luminance plane.
                int side = Math.min(width, height) * 4 / 5;
                PlanarYUVLuminanceSource y = new PlanarYUVLuminanceSource(bytes, width, height,
                        (width-side)/2, (height-side)/2, side, side, false);
                String raw = reader.decode(new BinaryBitmap(new HybridBinarizer(y))).getText();
                if (raw != null && !raw.isEmpty()) {
                    runOnUiThread(() -> { if (generation == ticket) finishScan(raw, null); });
                    return;
                }
            } catch (ReaderException | RuntimeException notFound) {
                // Partial or blurred code. Try the next frame.
            } finally { reader.reset(); }
        }
        if (generation == ticket && camera == owner) {
            try { owner.addCallbackBuffer(bytes); }
            catch (RuntimeException closed) { cameraError(ticket); }
        }
    }

    private void cameraError(int ticket) {
        if (generation != ticket) return;
        releaseCamera();
        runOnUiThread(() -> {
            if (generation == ticket) finishScan(null, "无法打开相机，请手动输入房间码。");
        });
    }

    private void releaseCamera() {
        Camera c = camera;
        camera = null;
        if (c == null) return;
        try { c.setPreviewCallbackWithBuffer(null); } catch (RuntimeException ignored) {}
        try { c.stopPreview(); } catch (RuntimeException ignored) {}
        try { c.release(); } catch (RuntimeException ignored) {}
    }
    private void stopPreview() {
        if (!started) return;
        generation++;
        started = false;
        worker.post(this::releaseCamera);
    }
    @Override public void onSurfaceTextureAvailable(SurfaceTexture s, int w, int h) { startIfReady(); }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int h) { scalePreview(); }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture s) {}
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s) {
        stopPreview();
        return !worker.post(s::release);
    }
    @Override public void onDisplayAdded(int id) {}
    @Override public void onDisplayRemoved(int id) {}
    @Override public void onDisplayChanged(int id) {
        if (started && rotation != getWindowManager().getDefaultDisplay().getRotation()) {
            stopPreview(); startIfReady();
        }
    }
    @Override protected void onPause() {
        resumed = false;
        getSystemService(DisplayManager.class).unregisterDisplayListener(this);
        stopPreview();
        super.onPause();
    }
    @Override protected void onDestroy() {
        stopPreview();
        thread.quitSafely();
        super.onDestroy();
    }
}
