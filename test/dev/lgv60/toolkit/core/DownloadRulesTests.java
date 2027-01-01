package dev.lgv60.toolkit.core;

import java.io.IOException;
import java.net.InetAddress;

/** Offline validation tests: no sockets or remote downloads. */
public final class DownloadRulesTests {
    private static int checks;
    private static void ok(boolean v, String what) {
        if (!v) throw new AssertionError(what);
        checks++;
    }
    private static boolean url(String raw, boolean redirect) {
        try { DownloadRules.url(raw, redirect); return true; } catch (IOException e) { return false; }
    }
    private static long range(long offset, long previous, String old, String current, String identity, String newIdentity, String cr, long length) {
        return DownloadRules.resumeTotal(offset, previous, old, current, identity, newIdentity, cr, length);
    }
    public static void main(String[] args) throws Exception {
        String id = "https://example.com/rom.zip";
        ok(url(id, false), "direct HTTPS");
        ok(!url("http://example.com/a.zip", false), "no cleartext");
        ok(!url("https://user:pass@example.com/a.zip", false), "no URL credentials");
        ok(!url("https://example.com/a?token=secret", false), "no user query credentials");
        ok(url("https://cdn.example.com/a?signature=opaque", true), "ephemeral HTTPS redirect query allowed");
        ok(!url("https://example.com/#fragment", false), "no fragment");
        ok(!url("https://localhost/a", false) && !url("https://foo.LOCAL/a", false), "no local host");
        ok(!url("https://127.0.0.1/a", false) && !url("https://[::1]/a", false), "no IP literals");
        ok(!url("https://example.com:444/a", false), "standard port only");
        ok(!DownloadRules.publicAddress(InetAddress.getByAddress(new byte[]{10,0,0,1})), "RFC1918 blocked");
        ok(!DownloadRules.publicAddress(InetAddress.getByAddress(new byte[]{100,64,0,1})), "carrier NAT blocked");
        ok(!DownloadRules.publicAddress(InetAddress.getByAddress(new byte[]{(byte)169,(byte)254,1,1})), "link-local blocked");
        ok(DownloadRules.publicAddress(InetAddress.getByAddress(new byte[]{8,8,8,8})), "public IPv4");
        ok(!DownloadRules.safeName("../a.zip") && !DownloadRules.safeName("foo/bar.zip"), "no file path");
        ok(DownloadRules.safeName("my ROM-5.7.zip"), "safe name");
        ok(DownloadRules.safeHash("") && !DownloadRules.safeHash("xyz"), "optional trusted hash");
        String digest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        ok("verified".equals(DownloadRules.hashState(digest, digest)), "matching expected hash");
        ok("unverified".equals(DownloadRules.hashState("", digest)), "missing expected hash stays unverified");
        ok("mismatch".equals(DownloadRules.hashState(digest, digest.replace('a', '1'))), "mismatching expected hash");
        ok("mismatch".equals(DownloadRules.hashState("", "not-a-digest")), "invalid digest fails closed");
        String etag = "\"version1\"";
        ok(DownloadRules.strongEtag(etag).equals(etag) && DownloadRules.strongEtag("W/" + etag).isEmpty(), "strong only");
        ok(range(50, 100, etag, etag, id, id, "bytes 50-99/100", 50) == 100, "validated full range accepted");
        ok(range(50, -1, etag, etag, id, id, "bytes 50-99/100", -1) == 100, "validated unknown length");
        ok(range(50, 100, etag, etag, id, id, "bytes 49-99/100", 51) == -1, "bad offset");
        ok(range(50, 100, etag, etag, id, id, "bytes 50-90/100", 41) == -1, "only entire remainder");
        ok(range(50, 100, etag, etag, id, id, "bytes 50-99/100", 49) == -1, "bad length");
        ok(range(50, 100, etag, "\"version2\"", id, id, "bytes 50-99/100", 50) == -1, "changed validator");
        ok(range(50, 100, etag, etag, id, "https://different.com/rom.zip", "bytes 50-99/100", 50) == -1, "changed resource");
        ok(range(50, 101, etag, etag, id, id, "bytes 50-99/100", 50) == -1, "changed total");
        ok(range(50, -1, etag, etag, id, id, "bytes 50-999999999999999999999/100", 50) == -1, "integer overflow");
        ok(!DownloadRules.hasSpace(DownloadRules.RESERVE - 1, -1), "reserve enforced");
        ok(!DownloadRules.hasSpace(DownloadRules.RESERVE + 500, 501), "remaining length enforced");
        ok(DownloadRules.hasSpace(DownloadRules.RESERVE + 500, 500), "sufficient reserve");
        System.out.println("Download rules: " + checks + " offline checks passed");
    }
}
