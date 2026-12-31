package dev.lgv60.toolkit.core;

import java.io.IOException;

/** Two bulk endpoints of a USB interface. */
public interface UsbPipe {
    /** Reads one transfer of at most len bytes. Returns the count, or -1 when nothing came in time. */
    int read(byte[] b, int off, int len, int timeoutMs) throws IOException;
    void write(byte[] b, int off, int len, int timeoutMs) throws IOException;
    int maxPacket();
    boolean open();
    void close();
}
