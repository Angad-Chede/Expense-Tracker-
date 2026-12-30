package in.personalplanner.privateledger;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.nio.file.*;

public class ArchiveTest {
    public static void main(String[] args) throws Exception {
        char[] password = "sample-password-2026".toCharArray();
        byte[] data = """
            [{"token":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","date":"2025-02-14",
              "name":"City Cafe","category":"Food & dining","paise":25050,"excluded":false}]
            """.getBytes(StandardCharsets.UTF_8);
        byte[] file = Archive.crypt(true,password,data);
        Files.write(Path.of(args[0]),file);
        assert Arrays.equals(data,Archive.crypt(false,password,file));
        try {
            Archive.crypt(false,"different-password".toCharArray(),file);
            throw new AssertionError();
        } catch (javax.crypto.AEADBadTagException expected) { }
        file[file.length-1] ^= 1;
        try {
            Archive.crypt(false,password,file);
            throw new AssertionError();
        } catch (javax.crypto.AEADBadTagException expected) { }
        System.out.println("Java backup checks passed");
    }
}
