import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.*;

public class Sign {
  public static void main(String[] a) throws Exception {
    String in=a[0], out=a[1], ks=a[2], alias=a[3], pass=a.length > 4 ? a[4] : System.getenv("XLV_SIGN_PASSWORD");
    KeyStore keyStore = KeyStore.getInstance("PKCS12");
    try (FileInputStream f = new FileInputStream(ks)) { keyStore.load(f, pass.toCharArray()); }
    PrivateKey key = (PrivateKey) keyStore.getKey(alias, pass.toCharArray());
    List<X509Certificate> chain = new ArrayList<X509Certificate>();
    for (java.security.cert.Certificate c : keyStore.getCertificateChain(alias)) chain.add((X509Certificate) c);
    ApkSigner.SignerConfig cfg = new ApkSigner.SignerConfig.Builder("DSH", key, chain).build();
    new ApkSigner.Builder(Arrays.asList(cfg))
        .setInputApk(new File(in)).setOutputApk(new File(out))
        .setV1SigningEnabled(true).setV2SigningEnabled(true).setV3SigningEnabled(true)
        .setMinSdkVersion(21).build().sign();
    ApkVerifier.Result r = new ApkVerifier.Builder(new File(out)).setMinCheckedPlatformVersion(21).build().verify();
    System.out.println("verified=" + r.isVerified() + " v1=" + r.isVerifiedUsingV1Scheme() + " v2=" + r.isVerifiedUsingV2Scheme() + " v3=" + r.isVerifiedUsingV3Scheme());
    for (Object t : r.getErrors()) System.out.println("ERR " + t);
    if (!r.isVerified()) throw new GeneralSecurityException("APK verification failed");
  }
}
