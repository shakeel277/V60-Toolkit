package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;
import org.json.*;

/** Explicit same-phone Magisk operations; no automatic root grant, toggling or reboot. */
public final class ModuleOps {
    private ModuleOps(){}
    private static void root(Shell sh)throws IOException{
        if(sh==null||!sh.isRoot())throw new Fail("E_NEED_ROOT");
        Shell.Result r=sh.run("id -u");if(!r.ok()||!"0".equals(r.text.trim()))throw new Fail("E_NEED_ROOT");
    }
    /** Read only root-managed module IDs, flags and bounded module.prop. */
    public static JSONArray installed(Shell sh)throws Exception{
        root(sh);
        String cmd="i=0; for d in /data/adb/modules/*; do [ -d \"$d\" ] && [ ! -L \"$d\" ] || continue; "
            +"i=$((i+1)); [ \"$i\" -le 200 ] || break; id=${d##*/}; case \"$id\" in *[!A-Za-z0-9._-]*) continue;; esac; "
            +"dis=0; rem=0; [ -e \"$d/disable\" ] && dis=1; [ -e \"$d/remove\" ] && rem=1; "
            +"printf 'M|%s|%s|%s|' \"$id\" \"$dis\" \"$rem\"; p=\"$d/module.prop\"; "
            +"if [ -f \"$p\" ] && [ ! -L \"$p\" ]; then head -c 16385 \"$p\" | base64 | tr -d '\\r\\n'; fi; printf '\\n'; done; true";
        Shell.Result r=sh.run(cmd);if(!r.ok())throw new Fail("E_NEED_ROOT");
        JSONArray out=new JSONArray();
        for(String line:r.text.split("\\n")){
            if(!line.startsWith("M|"))continue;String[] parts=line.split("\\|",-1);
            if(parts.length!=5||!ModuleZip.id(parts[1]))continue;
            JSONObject item=new JSONObject().put("id",parts[1]).put("disabled","1".equals(parts[2])).put("removed","1".equals(parts[3])).put("known",false).put("sourceKnown",false);
            try{
                if(parts[4].length()>22500)throw new IOException();
                ModuleZip.Prop p=ModuleZip.properties(Base64.decode(parts[4]));
                if(!parts[1].equals(p.id))throw new IOException();
                String source=ModuleCatalog.safeUpdate(p.updateJson);
                item.put("known",true).put("name",p.name).put("version",p.version).put("versionCode",p.versionCode).put("author",p.author).put("sourceKnown",!source.isEmpty()).put("updateSource",source);
            }catch(Exception invalid){ /* show exact directory ID, unknown metadata */ }
            out.put(item);
        }
        return out;
    }
    public static JSONObject checkUpdate(Shell sh,String id)throws Exception{
        if(!ModuleZip.id(id))throw new Fail("E_NOT_FOUND","module");
        JSONArray items=installed(sh);
        for(int i=0;i<items.length();i++){
            JSONObject x=items.getJSONObject(i);
            if(id.equals(x.optString("id"))&&x.optBoolean("known")&&x.optBoolean("sourceKnown"))
                return ModuleCatalog.checkUpdate(id,x.getLong("versionCode"),x.optString("updateSource"));
        }
        return new JSONObject().put("error","source");
    }

    /** Stage into an unpredictable root-only directory, hash again on root and invoke exactly Magisk's supported flag. */
    public static void install(Shell sh,File validated,ModuleZip.Info info,Job job)throws Exception{
        root(sh); job.check();
        Shell.Result support=sh.run("command -v magisk >/dev/null && magisk -V 2>/dev/null");
        if(!support.ok()||!support.text.trim().matches("[0-9]{1,12}"))throw new Fail("E_OTHER","Supported Magisk command unavailable; no module installed");
        Shell.Result help=sh.run("magisk --help 2>&1");
        if(!help.text.contains("--install-module"))throw new Fail("E_OTHER","This Magisk CLI does not advertise module installation; no module installed");
        JSONArray list=installed(sh);
        for(int i=0;i<list.length();i++){
            JSONObject x=list.getJSONObject(i);
            if(info.prop.id.equals(x.optString("id"))&&x.optBoolean("known")&&x.optLong("versionCode")>info.prop.versionCode)
                throw new Fail("E_OTHER","Downgrade refused; no module installed");
        }
        String dir="/data/adb/v60-module-"+UUID.randomUUID().toString(),zip=dir+"/module.zip";
        Shell.Result make=sh.run("umask 077; mkdir -m 700 "+Shell.q(dir));
        if(!make.ok())throw new Fail("E_COPY","module staging");
        try{
            job.emit("phase","phase","mmStage","name",info.prop.id);
            try(InputStream in=new FileInputStream(validated)){
                sh.put(in,validated.length(),zip,new Shell.Progress(){public void at(long n,long size)throws IOException{job.check();job.emit("bytes","all",n,"total",size);}});
            }
            Shell.Result sum=sh.run("chmod 600 "+Shell.q(zip)+" && sha256sum "+Shell.q(zip));
            if(!sum.ok()||!sum.text.trim().split("\\s+",2)[0].equalsIgnoreCase(info.sha256))
                throw new Fail("E_VERIFY","module ZIP");
            job.check();
            // Once the module script starts, interrupting can leave system state damaged.
            job.lock(true);
            try{
                job.emit("phase","phase","mmInstall","name",info.prop.id);
                Shell.Result run=sh.run("magisk --install-module "+Shell.q(zip)+" >/dev/null 2>&1");
                if(!run.ok())throw new Fail("E_OTHER","Magisk module installer returned "+run.code+"; changes may be incomplete. Check Magisk before restarting.");
                job.emit("result","id",info.prop.id,"versionCode",info.prop.versionCode,"version",info.prop.version);
            }finally{job.lock(false);}
        }finally{
            // Only the root-private staging directory created above, never any installed module directory.
            try{sh.run("rm -rf "+Shell.q(dir));}catch(Exception ignored){}
        }
    }
}
