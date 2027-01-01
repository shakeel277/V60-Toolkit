package dev.lgv60.toolkit.core;
public final class StartupLookTests {
    static void ok(boolean b, String what) { if (!b) throw new AssertionError(what); }
    static void run() throws Exception {
        ok(StartupLook.resolve(null,true,false).theme.equals("command"),"default dark");
        ok(StartupLook.prepaint("{\"design\":\"ember\",\"mode\":\"light\"}",true,false).theme.equals("commandlight"),"first launch command light prepaint");
        ok(StartupLook.prepaint("{\"design\":\"ember\",\"layoutGeneration\":1}",true,false).theme.equals("ember"),"later personal prepaint retained");
        ok(StartupLook.resolve("{\"design\":\"command\",\"mode\":\"light\",\"light\":\"commandlight\"}",true,false).color==0xffedf3f8,"saved light");
        ok(StartupLook.resolve("{\"design\":\"carbon\",\"mode\":\"auto\",\"light\":\"mint\"}",true,true).color==0xff000000,"auto night");
        ok(StartupLook.resolve("{\"design\":\"carbon\",\"mode\":\"auto\",\"light\":\"mint\"}",true,false).color==0xffdcf1e8,"auto day");
        ok(StartupLook.resolve("{\"design\":\"pearl\"}",true,false).light,"legacy light");
        ok(StartupLook.resolve("{\"design\":\"classy\",\"light\":\"pearl\",\"dash\":\"duo\"}",false,true).theme.equals("command"),"legacy default migration");
        ok(StartupLook.resolve("{\"design\":\"<script>\"}",true,false).theme.equals("command"),"invalid theme cannot enter HTML");
        String css=new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("assets/ui/style.css")),"UTF-8");
        java.util.regex.Matcher m=java.util.regex.Pattern.compile("\\[data-theme=(\\w+)\\]\\s*\\{[^}]*?--bg\\s*:\\s*([^;}]+)").matcher(css);
        java.util.Map<String,String> last=new java.util.HashMap<String,String>();while(m.find())last.put(m.group(1),m.group(2).trim());
        ok(last.keySet().containsAll(java.util.Arrays.asList("classy","frost","liquid","aurora","ember","rose","circuit","carbon","pearl","prism","mint","sky","obsidian","matrix","command","commandlight")),"all shipped theme declarations");
        for(String t:last.keySet())ok(last.get(t).equals(StartupLook.background(t)),"native and WebView disagree: "+t);
        System.out.println("StartupLook: saved day/night, migration, invalid ID and all 16 palette backgrounds passed.");
    }
    public static void main(String[] args) throws Exception { run(); }
}
