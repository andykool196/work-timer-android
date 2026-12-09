package com.example.worktimer;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import android.media.MediaRecorder;
import android.widget.Toast;
import java.io.OutputStream;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import android.util.Base64;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int CREATE_CSV = 41;
    private static final int CREATE_BACKUP = 42;
    private static final int OPEN_BACKUP = 43;
    private static final int OPEN_IMAGE = 45;
    private static final int REQUEST_NATIVE_AUDIO = 46;
    private WebView webView;
    private String pendingCsv;
    private String pendingBackup;
    private PermissionRequest pendingWebPermission;
    private ValueCallback<Uri[]> pendingFileChooser;
    private MediaRecorder mediaRecorder;
    private File recordingFile;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(Color.rgb(13, 73, 61));
        window.setNavigationBarColor(Color.rgb(245, 247, 245));
        window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(245, 247, 245));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(true);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingFileChooser != null) pendingFileChooser.onReceiveValue(null);
                pendingFileChooser = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(intent, OPEN_IMAGE); return true; }
                catch (Exception e) { pendingFileChooser = null; callback.onReceiveValue(null); return false; }
            }
            @Override public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        boolean wantsAudio = false;
                        for (String resource : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) wantsAudio = true;
                        if (!wantsAudio) { request.deny(); return; }
                        if (android.os.Build.VERSION.SDK_INT < 23 || checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                        else { pendingWebPermission = request; requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 44); }
                    }
                });
            }
        });
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new AndroidBridge(), "Android");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_NATIVE_AUDIO) {
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) startNativeRecording();
            else evaluateJs("window.onNativeRecordingError('麦克风权限未授予，请在系统设置中允许录音')");
            return;
        }
        if (requestCode == 44 && pendingWebPermission != null) {
            if (grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) pendingWebPermission.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pendingWebPermission.deny();
            pendingWebPermission = null;
        }
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void setColors(final String status, final String navigation, final boolean lightStatus) {
            if (!status.matches("#[0-9a-fA-F]{6}") || !navigation.matches("#[0-9a-fA-F]{6}")) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    getWindow().setStatusBarColor(Color.parseColor(status));
                    getWindow().setNavigationBarColor(Color.parseColor(navigation));
                    int flags = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    if (lightStatus) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    getWindow().getDecorView().setSystemUiVisibility(flags);
                    webView.setBackgroundColor(Color.parseColor(navigation));
                }
            });
        }

        @JavascriptInterface
        public void exportBackup(String json) {
            pendingBackup = json;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE, "工作计时完整备份_" + new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.CHINA).format(new java.util.Date()) + ".json");
                    try { startActivityForResult(intent, CREATE_BACKUP); }
                    catch (Exception e) { pendingBackup = null; backupError("无法打开保存位置"); }
                }
            });
        }

        @JavascriptInterface
        public void importBackup() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    try { startActivityForResult(intent, OPEN_BACKUP); }
                    catch (Exception e) { backupError("无法打开文件选择器"); }
                }
            });
        }

        @JavascriptInterface
        public void exportCsv(String csv) {
            pendingCsv = csv;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("text/csv");
                    intent.putExtra(Intent.EXTRA_TITLE, "工作记录_" + new java.text.SimpleDateFormat("yyyyMMdd_HHmm", java.util.Locale.CHINA).format(new java.util.Date()) + ".csv");
                    try {
                        startActivityForResult(intent, CREATE_CSV);
                    } catch (Exception e) {
                        pendingCsv = null;
                        Toast.makeText(MainActivity.this, "无法打开保存位置", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        @JavascriptInterface public void startRecording() {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (android.os.Build.VERSION.SDK_INT >= 23 && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, REQUEST_NATIVE_AUDIO);
                } else startNativeRecording();
            }});
        }

        @JavascriptInterface public void stopRecording() {
            runOnUiThread(new Runnable() { @Override public void run() { stopNativeRecording(); }});
        }
    }

    private void startNativeRecording() {
        try {
            if (mediaRecorder != null) return;
            recordingFile = new File(getCacheDir(), "worktimer-recording-" + System.currentTimeMillis() + ".m4a");
            mediaRecorder = new MediaRecorder();
            mediaRecorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            mediaRecorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            mediaRecorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            mediaRecorder.setAudioEncodingBitRate(64000);
            mediaRecorder.setAudioSamplingRate(44100);
            mediaRecorder.setOutputFile(recordingFile.getAbsolutePath());
            mediaRecorder.setMaxDuration(5 * 60 * 1000);
            mediaRecorder.setOnInfoListener(new MediaRecorder.OnInfoListener() { @Override public void onInfo(MediaRecorder mr, int what, int extra) { if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) stopNativeRecording(); }});
            mediaRecorder.setOnErrorListener(new MediaRecorder.OnErrorListener() { @Override public void onError(MediaRecorder mr, int what, int extra) { releaseRecorder(); clearRecordingFile(); evaluateJs("window.onNativeRecordingError('录音被系统中断，请重试')"); }});
            mediaRecorder.prepare();
            mediaRecorder.start();
            evaluateJs("window.onNativeRecordingStarted()");
        } catch (Exception e) {
            releaseRecorder();
            clearRecordingFile();
            evaluateJs("window.onNativeRecordingError(" + JSONObject.quote("无法启动录音：" + e.getMessage()) + ")");
        }
    }

    private void stopNativeRecording() {
        if (mediaRecorder == null) return;
        try { mediaRecorder.stop(); }
        catch (RuntimeException e) { releaseRecorder(); clearRecordingFile(); evaluateJs("window.onNativeRecordingError('录音时间太短，请录制至少1秒')"); return; }
        releaseRecorder();
        final File finishedFile = recordingFile;
        recordingFile = null;
        new Thread(new Runnable() { @Override public void run() {
            try (FileInputStream input = new FileInputStream(finishedFile); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] chunk = new byte[8192]; int count;
                while ((count = input.read(chunk)) != -1) { if (output.size() + count > 10 * 1024 * 1024) throw new IllegalStateException("录音文件超过10MB"); output.write(chunk, 0, count); }
                final String data = "data:audio/mp4;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
                runOnUiThread(new Runnable() { @Override public void run() { evaluateJs("window.onNativeRecordingSaved(" + JSONObject.quote(data) + ")"); }});
            } catch (Exception e) {
                final String message = "录音保存失败：" + e.getMessage();
                runOnUiThread(new Runnable() { @Override public void run() { evaluateJs("window.onNativeRecordingError(" + JSONObject.quote(message) + ")"); }});
            } finally { if (finishedFile != null) finishedFile.delete(); }
        }}).start();
    }

    private void releaseRecorder() {
        if (mediaRecorder != null) { try { mediaRecorder.reset(); } catch (Exception ignored) {} try { mediaRecorder.release(); } catch (Exception ignored) {} mediaRecorder = null; }
    }

    private void clearRecordingFile() { if (recordingFile != null) { recordingFile.delete(); recordingFile = null; } }

    @Override protected void onPause() {
        // Save the current clip when the user leaves the app; do not keep capturing in the background.
        if (mediaRecorder != null) stopNativeRecording();
        super.onPause();
    }

    private void evaluateJs(String script) { if (webView != null) webView.evaluateJavascript(script, null); }

    private void backupError(String message) {
        if (webView != null) webView.evaluateJavascript("window.onBackupError(" + JSONObject.quote(message) + ")", null);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == OPEN_IMAGE) {
            if (pendingFileChooser != null) pendingFileChooser.onReceiveValue(resultCode == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
            pendingFileChooser = null;
            return;
        }
        if (requestCode == CREATE_BACKUP) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingBackup != null) {
                try (OutputStream output = getContentResolver().openOutputStream(data.getData())) {
                    if (output == null) throw new IllegalStateException("无法写入文件");
                    output.write(pendingBackup.getBytes(StandardCharsets.UTF_8));
                    webView.evaluateJavascript("window.onBackupSaved()", null);
                } catch (Exception e) { backupError("备份保存失败：" + e.getMessage()); }
            }
            pendingBackup = null;
            return;
        }
        if (requestCode == OPEN_BACKUP) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                try (InputStream input = getContentResolver().openInputStream(data.getData()); ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
                    if (input == null) throw new IllegalStateException("无法读取文件");
                    byte[] bytes = new byte[8192];
                    int n;
                    while ((n = input.read(bytes)) != -1) {
                        if (buffer.size() + n > 50 * 1024 * 1024) throw new IllegalStateException("备份文件超过50MB");
                        buffer.write(bytes, 0, n);
                    }
                    String json = new String(buffer.toByteArray(), StandardCharsets.UTF_8);
                    webView.evaluateJavascript("window.onBackupFile(" + JSONObject.quote(json) + ")", null);
                } catch (Exception e) { backupError("读取备份失败：" + e.getMessage()); }
            }
            return;
        }
        if (requestCode != CREATE_CSV) return;
        if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingCsv != null) {
            Uri uri = data.getData();
            try (OutputStream output = getContentResolver().openOutputStream(uri)) {
                if (output == null) throw new IllegalStateException("无法写入文件");
                output.write(pendingCsv.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "表格已保存", Toast.LENGTH_LONG).show();
            } catch (Exception e) {
                Toast.makeText(this, "保存失败：" + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
        pendingCsv = null;
    }

    @Override
    protected void onDestroy() {
        if (pendingFileChooser != null) pendingFileChooser.onReceiveValue(null);
        if (mediaRecorder != null) { try { mediaRecorder.stop(); } catch (Exception ignored) {} releaseRecorder(); }
        clearRecordingFile();
        if (webView != null) {
            webView.removeJavascriptInterface("Android");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
