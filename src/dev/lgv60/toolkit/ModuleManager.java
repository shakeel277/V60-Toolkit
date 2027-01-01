package dev.lgv60.toolkit;

import android.content.Context;
import dev.lgv60.toolkit.core.*;
import java.io.*;
import org.json.*;

final class ModuleManager {
    private ModuleManager(){}
    private static void production(Context c)throws Fail{
        if(!"dev.lgv60.toolkit".equals(c.getPackageName()))throw new Fail("E_NOT_ALLOWED","Preview: root/install disabled");
    }
    static Object publicCall(String m,JSONObject a)throws Exception{return ModuleCatalog.call(m,a);}
    static Object installed(Context c,Shell sh)throws Exception{production(c);return ModuleOps.installed(sh);}
    static Object checkUpdate(Context c,Shell sh,JSONObject a)throws Exception{production(c);return ModuleOps.checkUpdate(sh,a.optString("id"));}
    private static File stage(Context c,Src src,UiJob j)throws Exception{
        if(src.size<22||src.size>ModuleZip.MAX_ZIP)throw new Fail("E_TOO_LONG");
        if(c.getCacheDir().getUsableSpace()<src.size+16L*1024*1024)throw new Fail("E_SPACE",Long.toString(src.size));
        File f=File.createTempFile("v60-module-", ".zip", c.getCacheDir()); boolean ok=false;
        try(InputStream in=src.open();FileOutputStream out=new FileOutputStream(f)){
            byte[] b=new byte[65536];int n;long all=0;
            while((n=in.read(b))!=-1){if(j!=null)j.check();all+=n;if(all>src.size)throw new Fail("E_COPY");out.write(b,0,n);}
            out.getFD().sync();if(all!=src.size)throw new Fail("E_COPY");ok=true;
        }finally{if(!ok)f.delete();}
        return f;
    }
    private static ModuleZip.Info inspectFile(File f,UiJob j)throws Exception{
        try{return ModuleZip.inspect(f,j);}catch(Fail e){throw e;}catch(Exception e){throw new Fail("E_OTHER","ZIP/module.prop rejected: invalid, unsafe, oversized or unsupported structure");}
    }
    static Object inspect(Context c,Src src)throws Exception{
        File f=stage(c,src,null);
        try{ModuleZip.Info i=inspectFile(f,null);return new JSONObject().put("prop",ModuleCatalog.prop(i.prop)).put("sha256",i.sha256).put("entries",i.entries).put("scripts",i.scripts).put("size",src.size);}
        finally{f.delete();}
    }
    static Object inspectDownloaded(Context c,String id)throws Exception{
        try(Src src=SmartDownloads.moduleSource(c,id)){return inspect(c,src);}
    }
    static void install(Context c,Shell sh,Src src,JSONObject a,UiJob j)throws Exception{
        production(c);
        String id=a.optString("id"), expected=a.optString("sha256").toLowerCase(java.util.Locale.ROOT);
        if(!a.optBoolean("confirmed")||!ModuleZip.id(id)||!id.equals(a.optString("confirmId"))||!expected.matches("[0-9a-f]{64}"))
            throw new Fail("E_OTHER","An independent trusted SHA-256 and explicit module ID confirmation are required");
        j.emit("phase","phase","mmCheck","name",id);
        File f=stage(c,src,j);
        try{
            ModuleZip.Info checked=inspectFile(f,j);
            if(!id.equals(checked.prop.id)||!expected.equals(checked.sha256))throw new Fail("E_VERIFY","module ZIP");
            ModuleOps.install(sh,f,checked,j);
        }finally{f.delete();}
    }
    static void installDownloaded(Context c,Shell sh,JSONObject a,UiJob j)throws Exception{
        production(c);
        try(Src src=SmartDownloads.moduleSource(c,a.optString("downloadId"))){install(c,sh,src,a,j);}
    }
}
