package app.dsh.xunlv;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;

/** Decodes, downscales and stores the picked wallpaper as JPEG. */
final class Wallpaper {
    private static final int MAX_EDGE = 1080;

    private Wallpaper() {
    }

    private static File file(Context c) {
        File f = new File(c.getFilesDir(), "wallpaper.jpg");
        if (f.exists()) return f;
        File legacy = new File(c.getFilesDir(), "bg.jpg");
        return legacy.exists() ? legacy : f;
    }

    static boolean exists(Context c) {
        return file(c).exists();
    }

    static boolean saveFromUri(Context c, Uri uri) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            java.io.InputStream in = c.getContentResolver().openInputStream(uri);
            BitmapFactory.decodeStream(in, null, bounds);
            if (in != null) in.close();
            int sample = 1;
            while (bounds.outWidth / (sample * 2) >= MAX_EDGE || bounds.outHeight / (sample * 2) >= MAX_EDGE) {
                sample *= 2;
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            in = c.getContentResolver().openInputStream(uri);
            Bitmap bmp = BitmapFactory.decodeStream(in, null, opts);
            if (in != null) in.close();
            if (bmp == null) return false;
            int w = bmp.getWidth(), h = bmp.getHeight();
            float k = Math.min(1f, MAX_EDGE / (float) Math.max(w, h));
            if (k < 1f) {
                bmp = Bitmap.createScaledBitmap(bmp, Math.max(1, Math.round(w * k)),
                        Math.max(1, Math.round(h * k)), true);
            }
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 82, bo);
            try (FileOutputStream fo = new FileOutputStream(new File(c.getFilesDir(), "wallpaper.jpg"))) {
                fo.write(bo.toByteArray());
            }
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    static String dataUrl(Context c) {
        try {
            File f = file(c);
            if (!f.exists()) return "";
            byte[] buf = new byte[(int) f.length()];
            try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
                int off = 0, n;
                while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) off += n;
            }
            return "data:image/jpeg;base64," + Base64.encodeToString(buf, Base64.NO_WRAP);
        } catch (Throwable t) {
            return "";
        }
    }

    static void clear(Context c) {
        file(c).delete();
    }
}
