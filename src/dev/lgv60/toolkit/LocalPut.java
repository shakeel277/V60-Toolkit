package dev.lgv60.toolkit;

import dev.lgv60.toolkit.core.Fail;
import dev.lgv60.toolkit.core.Io;
import dev.lgv60.toolkit.core.Shell;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Copies a file into a root-only place on this phone by feeding it to "cat". */
final class LocalPut {
    private LocalPut() {}

    static void put(Shell sh, InputStream src, long size, String path, Shell.Progress p) throws IOException {
        Shell.Proc c = sh.start("cat > " + path + " && echo @@OK");
        try {
            OutputStream o = c.in();
            byte[] b = new byte[Io.BUF];
            long done = 0;
            int n;
            while ((n = src.read(b)) > 0) {
                o.write(b, 0, n);
                done += n;
                if (p != null) p.at(done, size);
            }
            o.close();
            if (!new String(Io.readAll(c.out()), "UTF-8").contains("@@OK")) throw new Fail("E_COPY", path);
        } finally { c.kill(); }
    }
}
