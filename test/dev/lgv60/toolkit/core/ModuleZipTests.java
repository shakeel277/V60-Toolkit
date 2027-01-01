package dev.lgv60.toolkit.core;
import java.io.*;
import java.nio.file.Files;
import java.util.*;
import java.util.zip.*;

public final class ModuleZipTests {
    private static int checks;
    private static void ok(boolean b,String label){if(!b)throw new AssertionError(label);checks++;}
    private static byte[] prop(String id,int code)throws Exception{return ("id="+id+"\nname=Test module\nversion=v"+code+"\nversionCode="+code+"\nauthor=Test\n").getBytes("UTF-8");}
    private static File zip(String[] names,byte[][] data)throws Exception{
        File f=File.createTempFile("v60-module-test-",".zip");f.deleteOnExit();
        try(ZipOutputStream z=new ZipOutputStream(new FileOutputStream(f))){
            for(int i=0;i<names.length;i++){z.putNextEntry(new ZipEntry(names[i]));z.write(data[i]);z.closeEntry();}
        }return f;
    }
    private static boolean reject(File f){try{ModuleZip.inspect(f,null);return false;}catch(Exception e){return true;}}
    public static void main(String[] args)throws Exception{
        File good=zip(new String[]{"module.prop","service.sh","system/etc/file"},new byte[][]{prop("test.mod",2),"# script".getBytes(),new byte[]{1,2}});
        ModuleZip.Info i=ModuleZip.inspect(good,null);
        ok("test.mod".equals(i.prop.id)&&i.prop.versionCode==2&&i.entries==3&&i.scripts,"valid module");
        ok(i.sha256.matches("[0-9a-f]{64}"),"SHA-256");
        ok(ModuleZip.update(ModuleZip.properties(prop("test.mod",1)),i.prop),"exact ID higher");
        ok(!ModuleZip.update(ModuleZip.properties(prop("Test.mod",1)),i.prop),"case mismatch");
        ok(!ModuleZip.update(ModuleZip.properties(prop("test.mod",3)),i.prop),"downgrade");
        ok(reject(zip(new String[]{"folder/module.prop"},new byte[][]{prop("test.mod",2)})),"module.prop must be top level");
        ok(reject(zip(new String[]{"module.prop","../bad"},new byte[][]{prop("test.mod",2),new byte[0]})),"path traversal");
        ok(reject(zip(new String[]{"module.prop","/absolute"},new byte[][]{prop("test.mod",2),new byte[0]})),"absolute path");
        ok(reject(zip(new String[]{"module.prop","file","file/child"},new byte[][]{prop("test.mod",2),new byte[0],new byte[0]})),"file parent collision");
        ok(reject(zip(new String[]{"module.prop","MODULE.PROP"},new byte[][]{prop("test.mod",2),new byte[0]})),"case duplicate");
        ok(reject(zip(new String[]{"module.prop"},new byte[][]{("id=test.mod\n"+new String(prop("test.mod",2),"UTF-8")).getBytes("UTF-8")})),"duplicate property");
        byte[] bad=Files.readAllBytes(good.toPath());
        for(int p=0;p+46<bad.length;p++)if((bad[p]&255)==0x50&&(bad[p+1]&255)==0x4b&&(bad[p+2]&255)==1&&(bad[p+3]&255)==2){bad[p+40]=0;bad[p+41]=(byte)0xa0;break;}
        File symlink=File.createTempFile("v60-module-link-",".zip");symlink.deleteOnExit();Files.write(symlink.toPath(),bad);
        ok(reject(symlink),"symlink external attributes rejected");
        bad=Files.readAllBytes(good.toPath());bad[0]=0;File broken=File.createTempFile("v60-module-broken-",".zip");broken.deleteOnExit();Files.write(broken.toPath(),bad);
        ok(reject(broken),"local header mismatch");
        ok(ModuleCatalog.repo("aqbaloch6205/QcloudDualSim_Volte_Petch"),"valid repo");
        ok(!ModuleCatalog.repo("evil/../root")&&!ModuleCatalog.repo("https://example.org/a"),"repo path");
        ok(!ModuleCatalog.safeUpdate("https://raw.githubusercontent.com/a/b/main/update.json").isEmpty(),"canonical update source");
        ok(ModuleCatalog.safeUpdate("https://127.0.0.1/update.json").isEmpty(),"private source rejected");
        ok(ModuleCatalog.safeUpdate("https://raw.githubusercontent.com/a/b/main/update.json?token=x").isEmpty(),"query rejected");
        System.out.println("Module ZIP and catalog checks passed: "+checks);
    }
}
