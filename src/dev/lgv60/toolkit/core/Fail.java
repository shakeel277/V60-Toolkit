package dev.lgv60.toolkit.core;

import java.io.IOException;

/** An error with a code that the interface translates, plus a detail such as a partition name. */
public class Fail extends IOException {
    public final String code;
    public final String detail;

    public Fail(String code) { this(code, ""); }

    public Fail(String code, String detail) {
        super(code + (detail == null || detail.isEmpty() ? "" : ": " + detail));
        this.code = code;
        this.detail = detail == null ? "" : detail;
    }
}
