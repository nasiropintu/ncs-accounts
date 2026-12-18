package com.ncs.accounts;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "NativeDownloads", permissions = {
    @Permission(alias = "legacyStorage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
})
public class NativeDownloadsPlugin extends Plugin {
    @PluginMethod
    public void saveZip(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q &&
                getPermissionState("legacyStorage") != PermissionState.GRANTED) {
            requestPermissionForAlias("legacyStorage", call, "storagePermission");
            return;
        }
        writeZip(call);
    }

    @PermissionCallback
    private void storagePermission(PluginCall call) {
        if (getPermissionState("legacyStorage") != PermissionState.GRANTED) {
            call.reject("Storage permission is required to save to Downloads.");
            return;
        }
        writeZip(call);
    }

    private void writeZip(PluginCall call) {
        Uri uri = null;
        ContentResolver resolver = getContext().getContentResolver();
        try {
            String stem = call.getString("name", "NCS_Invoices")
                .replaceAll("(?i)\\.zip$", "").replaceAll("[^a-zA-Z0-9_-]", "");
            if (stem.isEmpty()) stem = "NCS_Invoices";
            stem = stem.substring(0, Math.min(stem.length(), 80));
            byte[] bytes = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            if (bytes.length == 0) throw new Exception("Empty ZIP.");
            String filename = stem + ".zip";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/zip");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);
                uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) throw new Exception("Could not create Downloads file.");
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new Exception("Could not open Downloads file.");
                    out.write(bytes);
                }
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, values, null, null);
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("Could not open Downloads.");
                File file = null;
                for (int i = 1; i < 1000; i++) {
                    File candidate = new File(dir, stem + (i == 1 ? "" : "_" + i) + ".zip");
                    if (candidate.createNewFile()) { file = candidate; break; }
                }
                if (file == null) throw new Exception("Could not create ZIP file.");
                filename = file.getName();
                try (FileOutputStream out = new FileOutputStream(file)) { out.write(bytes); }
                catch (Exception e) { file.delete(); throw e; }
            }
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("filename", filename);
            call.resolve(result);
        } catch (Exception e) {
            if (uri != null) try { resolver.delete(uri, null, null); } catch (Exception ignored) {}
            call.reject("Could not save ZIP to Downloads: " + e.getMessage());
        }
    }
}
