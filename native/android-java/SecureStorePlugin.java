package com.ncs.accounts;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "SecureStore")
public class SecureStorePlugin extends Plugin {
    private static final String PREFS = "ncs_secure_auth";
    private static final String VALUE = "encrypted_value";
    private static final String ALIAS = "ncs_device_auth_key_v1";

    private SecretKey getKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        java.security.Key existing = store.getKey(ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build());
        return generator.generateKey();
    }

    @PluginMethod
    public void get(PluginCall call) {
        try {
            String encoded = getContext().getSharedPreferences(PREFS, 0).getString(VALUE, null);
            JSObject result = new JSObject();
            if (encoded != null) {
                byte[] packed = Base64.decode(encoded, Base64.NO_WRAP);
                ByteBuffer buffer = ByteBuffer.wrap(packed);
                byte[] iv = new byte[buffer.getInt()]; buffer.get(iv);
                byte[] cipherText = new byte[buffer.remaining()]; buffer.get(cipherText);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, getKey(), new GCMParameterSpec(128, iv));
                result.put("value", new String(cipher.doFinal(cipherText), StandardCharsets.UTF_8));
            } else result.put("value", JSObject.NULL);
            call.resolve(result);
        } catch (Exception e) { call.reject("Could not read secure device data", e); }
    }

    @PluginMethod
    public void set(PluginCall call) {
        try {
            String value = call.getString("value");
            if (value == null || value.length() > 2000000) { call.reject("Invalid secure data"); return; }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, getKey());
            byte[] iv = cipher.getIV();
            byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            ByteBuffer packed = ByteBuffer.allocate(4 + iv.length + encrypted.length);
            packed.putInt(iv.length).put(iv).put(encrypted);
            String encoded = Base64.encodeToString(packed.array(), Base64.NO_WRAP);
            boolean ok = getContext().getSharedPreferences(PREFS, 0).edit().putString(VALUE, encoded).commit();
            if (!ok) { call.reject("Could not save secure device data"); return; }
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject("Could not save secure device data", e); }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        boolean ok = getContext().getSharedPreferences(PREFS, 0).edit().remove(VALUE).commit();
        if (!ok) { call.reject("Could not clear secure device data"); return; }
        JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
    }
}
