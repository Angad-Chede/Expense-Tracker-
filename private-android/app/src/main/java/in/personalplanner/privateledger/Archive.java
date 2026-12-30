package in.personalplanner.privateledger;

import java.io.*;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.*;
import javax.crypto.spec.*;

final class Archive {
    static final int LIMIT = 8 * 1024 * 1024;
    private static final SecureRandom RNG = new SecureRandom();

    static byte[] read(InputStream input) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = input.read(chunk)) != -1) {
            if (out.size() + n > LIMIT) throw new IOException("File too large");
            out.write(chunk,0,n);
        }
        return out.toByteArray();
    }

    // PLN1 | 16-byte salt | 12-byte IV | authenticated ciphertext and tag
    static byte[] crypt(boolean seal, char[] pass, byte[] input) throws Exception {
        if (pass.length < 12 || pass.length > 256 || input.length > LIMIT - (seal ? 48 : 0))
            throw new IOException("Invalid password length or file size");
        byte[] header = new byte[32];
        if (seal) {
            RNG.nextBytes(header);
            header[0]='P'; header[1]='L'; header[2]='N'; header[3]='1';
        } else {
            if (input.length < 48 || input[0]!='P' || input[1]!='L' || input[2]!='N' || input[3]!='1')
                throw new IOException("Unknown backup");
            System.arraycopy(input,0,header,0,32);
        }
        PBEKeySpec spec = new PBEKeySpec(pass,Arrays.copyOfRange(header,4,20),600000,256);
        try {
            byte[] raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            SecretKeySpec key = new SecretKeySpec(raw,"AES");
            Arrays.fill(raw,(byte)0);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(seal ? Cipher.ENCRYPT_MODE : Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,header,20,12));
            cipher.updateAAD(header);
            if (!seal) return cipher.doFinal(input,32,input.length-32);
            byte[] file = Arrays.copyOf(header,48+input.length);
            cipher.doFinal(input,0,input.length,file,32);
            return file;
        } finally { spec.clearPassword(); }
    }
}
