package dev.lgv60.toolkit.core;
import java.io.*;
import java.nio.file.*;
import org.json.*;

public final class BackupVaultTests {
    private static void ok(boolean b){if(!b)throw new AssertionError();}
    private static final Job job=new Job(){public void emit(String s,Object...d){}};
    interface Action{void run()throws Exception;}
    private static void reject(Action a)throws Exception{try{a.run();}catch(IOException e){return;}throw new AssertionError("accepted bad archive");}
    public static void main(String[] args)throws Exception{
        File root=Files.createTempDirectory("vault-test").toFile(), vault=new File(root,"private"), backups=new File(root,"backups"), src=new File(backups,"original");
        ok(src.mkdirs());File image=new File(src,"boot.img");byte[] b=new byte[1024*1024+31];new java.util.Random(42).nextBytes(b);Files.write(image.toPath(),b);
        Io.writeText(new File(src,Backup.INFO),new JSONObject().put("parts",new JSONArray().put(new JSONObject().put("file","boot.img").put("name","boot").put("size",b.length).put("sha256",Io.hex(Io.sha().digest(b))))).toString());
        BackupVault v=new BackupVault(vault,backups);
        reject(()->v.seal("partition","../original","password123",job));
        reject(()->v.seal("partition","original","short",job));
        String id=v.seal("partition","original","password123",job);
        ok(v.list().length()==1);
        reject(()->v.verify(id,"badpassword",job));
        ok(v.verify(id,"password123",job).getBoolean("verified"));
        JSONObject restored=v.restore(id,"password123",job);
        File output=new File(backups,restored.getString("folder"));
        ok(!output.equals(src)&&java.util.Arrays.equals(Files.readAllBytes(new File(output,"boot.img").toPath()),b));
        JSONObject again=v.restore(id,"password123",job);ok(!again.getString("folder").equals(output.getName()));
        File archive=new File(vault,id);byte[] enc=Files.readAllBytes(archive.toPath());ok(!new String(enc,java.nio.charset.StandardCharsets.ISO_8859_1).contains("boot.img"));
        int before=backups.list().length;
        enc[enc.length-10]^=1;Files.write(archive.toPath(),enc);
        reject(()->v.verify(id,"password123",job));reject(()->v.restore(id,"password123",job));ok(backups.list().length==before);
        Files.write(archive.toPath(),java.util.Arrays.copyOf(enc,enc.length-90));reject(()->v.restore(id,"password123",job));ok(backups.list().length==before);
        Files.write(image.toPath(),new byte[]{1});reject(()->v.seal("partition","original","password123",job));
        System.out.println("BackupVault: encrypted multi-chunk round trip, wrong password, tamper, truncation, unique imports, no partial output and damaged source rejection passed");
    }
}
