package dev.lgv60.toolkit.core;

import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure, testable validation for the private download manager; no HTTP or file operations. */
public final class DownloadRules {
    private DownloadRules() {}
    public static final long MAX_BYTES = 32L * 1024 * 1024 * 1024;
    public static final long RESERVE = 64L * 1024 * 1024;
    private static final Pattern RANGE = Pattern.compile("bytes ([0-9]+)-([0-9]+)/([0-9]+)");

    /** User-entered links have no credentials or query. HTTPS redirects may use transient signed queries. */
    public static URL url(String raw, boolean redirect) throws IOException {
        try {
            if (raw == null || raw.length() > 8192) throw new IOException("bad-url");
            URI u = new URI(raw);
            String host = u.getHost();
            if (host != null) host = host.toLowerCase(java.util.Locale.ROOT);
            if (!"https".equalsIgnoreCase(u.getScheme()) || host == null
                    || u.getRawUserInfo() != null || u.getRawFragment() != null
                    || (!redirect && u.getRawQuery() != null)
                    || u.getPort() != -1 && u.getPort() != 443
                    || !host.matches("(?i)[a-z0-9-]+(?:\\.[a-z0-9-]+)+")
                    || host.matches("[0-9.]+") || host.endsWith(".local")
                    || host.endsWith(".localhost") || host.endsWith(".internal")
                    || host.endsWith(".lan")) throw new IOException("bad-url");
            return u.toURL();
        } catch (Exception bad) {
            throw new IOException("bad-url");
        }
    }

    public static boolean publicAddress(InetAddress a) {
        if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress()
                || a.isSiteLocalAddress() || a.isMulticastAddress()) return false;
        byte[] b = a.getAddress();
        int x = b[0] & 255, y = b[1] & 255;
        if (b.length == 4) {
            // Carrier/private, documentation, reserved, benchmarking and link-local ranges.
            if (x == 0 || x == 10 || x == 127 || x >= 224 || x == 100 && y >= 64 && y <= 127
                    || x == 169 && y == 254 || x == 172 && y >= 16 && y <= 31
                    || x == 192 && (y == 168 || y == 0)
                    || x == 198 && (y == 18 || y == 19 || y == 51 && (b[2] & 255) == 100)
                    || x == 203 && y == 0 && (b[2] & 255) == 113) return false;
        } else {
            // IPv6 ULA, mapped/translated/NAT64 and non-global address families.
            if ((x & 0xe0) != 0x20 || x == 0x20 && y == 0x02
                    || x == 0x20 && y == 0x01 && ((b[2] & 255) == 0x0d && (b[3] & 255) == 0xb8)) return false;
        }
        return true;
    }

    /** Strong ETag only; never resume on a weak validator. */
    public static String strongEtag(String etag) {
        return etag != null && etag.length() >= 2 && etag.length() <= 512
                && etag.matches("\"[^\\r\\n\"]*\"") ? etag : "";
    }
    public static String identity(URL u) {
        return u.getProtocol().toLowerCase(java.util.Locale.ROOT) + "://"
                + u.getHost().toLowerCase(java.util.Locale.ROOT) + u.getPath();
    }

    /** Accept only an entire remaining tail and exact stored strong ETag/resource identity. */
    public static long resumeTotal(long offset, long previousTotal, String oldTag, String newTag,
                                   String oldIdentity, String newIdentity, String contentRange, long length) {
        if (offset <= 0 || strongEtag(oldTag).length() == 0
                || !oldTag.equals(strongEtag(newTag)) || oldIdentity == null || !oldIdentity.equals(newIdentity)
                || contentRange == null) return -1;
        Matcher m = RANGE.matcher(contentRange);
        if (!m.matches()) return -1;
        try {
            long start = Long.parseLong(m.group(1)), end = Long.parseLong(m.group(2));
            long total = Long.parseLong(m.group(3));
            if (start != offset || total <= offset || total > MAX_BYTES || end != total - 1
                    || previousTotal > 0 && previousTotal != total || length >= 0 && length != total - start)
                return -1;
            return total;
        } catch (NumberFormatException bad) { return -1; }
    }

    public static boolean safeName(String s) {
        return s != null && s.length() <= 120 && s.matches("[A-Za-z0-9][A-Za-z0-9._ -]*")
                && !s.endsWith(".") && !s.endsWith(" ") && !s.contains("..");
    }
    public static boolean safeHash(String s) { return s != null && (s.isEmpty() || s.matches("(?i)[a-f0-9]{64}")); }
    public static String hashState(String expected, String actual) {
        if (!safeHash(expected) || actual == null || !actual.matches("(?i)[a-f0-9]{64}")) return "mismatch";
        if (expected.isEmpty()) return "unverified";
        return expected.equalsIgnoreCase(actual) ? "verified" : "mismatch";
    }
    public static boolean hasSpace(long available, long remaining) {
        return available >= RESERVE && (remaining < 0 || remaining <= available - RESERVE);
    }
}
