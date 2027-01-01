package dev.lgv60.toolkit.core;

import java.io.*;
import java.util.*;
import java.security.MessageDigest;
import org.json.*;

/** Local encrypted copies. A verified archive is imported as a separate backup, never flashed. */
public final class BackupVault {
    private static final String EXT = ".v60vault";
    private final File vault, backups;
    public BackupVault(File vault, File backups) { this.vault = vault; this.backups = backups; }
    private static boolean name(String s) { return s != null && s.matches("[A-Za-z0-9 _.-]{1,180}") && !s.startsWith(".") && !s.endsWith("."); }
    private static boolean app(String n) { return n.endsWith(AppPack.EXT) || n.endsWith(DataPack.EXT); }
    private static File child(File root, String n) throws IOException {
        if (!name(n)) throw new Fail("E_NOT_SAFE");
        File f = new File(root,n);
        if (!f.getCanonicalFile().equals(new File(root.getCanonicalFile(),n))) throw new Fail("E_NOT_SAFE");
        return f;
    }
    private static void mkdir(File f) throws IOException { if (!f.isDirectory() && !f.mkdirs()) throw new Fail("E_FOLDER"); }
    public JSONArray list() throws IOException, JSONException {
        mkdir(vault);
        JSONArray r = new JSONArray();
        File[] fs=vault.listFiles();
        if(fs!=null) { Arrays.sort(fs, new Comparator<File>() { @Override public int compare(File a, File b) { return a.getName().compareTo(b.getName()); } }); for(File f:fs) {
            if(name(f.getName()) && f.getName().endsWith(EXT) && child(vault,f.getName()).isFile())
                r.put(new JSONObject().put("id",f.getName()).put("size",f.length()).put("time",f.lastModified()));
        }}
        return r;
    }
    private File archive(String id) throws IOException {
        File f=child(vault,id);
        if(!id.endsWith(EXT)||!f.isFile()) throw new Fail("E_NOT_FOUND");
        return f;
    }
    private static void clean(File f) { if(f==null)return; File[] fs=f.listFiles(); if(fs!=null) for(File x:fs)x.delete(); f.delete(); }
    public String seal(String kind,String source,String password,Job job) throws Exception {
        mkdir(vault);
        Safe.Key key=Safe.Key.create(password);
        boolean single=kind.equals("app");
        if(!single&&!kind.equals("partition")) throw new Fail("E_NOT_SAFE");
        File src=child(single?new File(backups,"Apps"):backups,source);
        List<File> files=new ArrayList<>();
        if(single) {
            if(!app(source)||!src.isFile())throw new Fail("E_NOT_SAFE");
            if(source.endsWith(AppPack.EXT))AppPack.info(src);else DataPack.info(src);
            files.add(src);
        } else {
            JSONObject info=Backup.info(src);

            files.add(child(src,Backup.INFO));
            JSONArray parts=info.getJSONArray("parts");
            Set<String> seen=new HashSet<>();
            seen.add(Backup.INFO);
            for(int i=0;i<parts.length();i++) {
                String n=parts.getJSONObject(i).getString("file");
                if(!seen.add(n))throw new Fail("E_NOT_SAFE");
                files.add(child(src,n));
            }
            if(Backup.verify(src,job).length()!=0)throw new Fail("E_SAFE_DAMAGED");
        }
        if(files.size()>4096||files.isEmpty()) throw new Fail("E_NOT_SAFE");
        long total=0; for(File f:files){if(!f.isFile()||f.length()<0||f.length()>Long.MAX_VALUE-total)throw new Fail("E_NOT_SAFE");total+=f.length();}
        File tmp=File.createTempFile(".vault-", ".part",vault);
        String id=UUID.randomUUID().toString()+EXT;
        byte[] buf=new byte[Io.BUF];
        try {
            try(DataOutputStream out=new DataOutputStream(new BufferedOutputStream(Safe.lock(new FileOutputStream(tmp),key),Io.BUF))) {
                out.writeUTF("V60VAULT1");out.writeUTF(kind);out.writeUTF(source);out.writeInt(files.size());out.writeLong(total);
                long done=0;
                for(File f:files) {
                    long remain=f.length();out.writeUTF(f.getName());out.writeLong(remain);MessageDigest hash=Io.sha();
                    try(InputStream in=new FileInputStream(f)) {
                        while(remain>0){job.check();int n=in.read(buf,0,(int)Math.min(remain,buf.length));if(n<0)throw new Fail("E_SAFE_DAMAGED");out.write(buf,0,n);hash.update(buf,0,n);remain-=n;done+=n; progress(job,done,total);}
                        if(in.read()!=-1)throw new Fail("E_SAFE_DAMAGED");
                    } out.write(hash.digest());
                }
                if(done!=total)throw new Fail("E_SAFE_DAMAGED");
                out.writeUTF("END");
            }
            job.check();
            if(!tmp.renameTo(child(vault,id)))throw new Fail("E_WRITE");
            return id;
        }finally{tmp.delete();}
    }
    private static void progress(Job job,long done,long total) { job.emit("bytes","name","Vault","dev","","done",done,"size",total,"all",done,"total",total); }
    public JSONObject verify(String id,String password,Job job) throws Exception { return read(id,password,false,job); }
    public JSONObject restore(String id,String password,Job job) throws Exception { return read(id,password,true,job); }
    private JSONObject read(String id,String password,boolean restore,Job job) throws Exception {
        File f=archive(id), work=null;
        try(InputStream raw=new FileInputStream(f); DataInputStream in=new DataInputStream(new BufferedInputStream(Safe.open(raw,null,password),Io.BUF))) {
            if(!in.readUTF().equals("V60VAULT1"))throw new Fail("E_NOT_SAFE");
            String kind=in.readUTF(), source=in.readUTF();
            boolean single=kind.equals("app");
            if(!name(source)||(!single&&!kind.equals("partition"))||single&&!app(source))throw new Fail("E_NOT_SAFE");
            int count=in.readInt();long total=in.readLong();
            if(count<1||count>4096||single&&count!=1||total<0||total>f.length())throw new Fail("E_NOT_SAFE");
            File dir=single?new File(backups,"Apps"):backups;
            if(restore) {
                mkdir(dir);
                if(total>Math.max(0,dir.getUsableSpace()-16L*1024*1024))throw new Fail("E_WRITE");
                work=File.createTempFile(".vault-restore-", ".part",dir);
                if(!work.delete()||!work.mkdir())throw new Fail("E_FOLDER");
            }
            byte[] buf=new byte[Io.BUF];long done=0;
            Set<String> seen=new HashSet<>();
            for(int i=0;i<count;i++){
                job.check();
                String n=in.readUTF();long left=in.readLong();
                if(!name(n)||!seen.add(n)||single&&!n.equals(source)||left<0||left>total-done)throw new Fail("E_NOT_SAFE");
                MessageDigest hash=Io.sha();
                try(OutputStream out=restore?new FileOutputStream(child(work,n)):null){
                    while(left>0){job.check();int got=in.read(buf,0,(int)Math.min(left,buf.length));if(got<0)throw new Fail("E_SAFE_DAMAGED");hash.update(buf,0,got);if(out!=null)out.write(buf,0,got);left-=got;done+=got;progress(job,done,total);}
                }
                byte[] expected=new byte[32];in.readFully(expected);
                if(!MessageDigest.isEqual(expected,hash.digest()))throw new Fail("E_SAFE_DAMAGED");
            }
            if(done!=total||!single&&!seen.contains(Backup.INFO)||!in.readUTF().equals("END")||in.read()!=-1)throw new Fail("E_SAFE_DAMAGED");
            JSONObject result=new JSONObject().put("verified",true).put("count",count).put("size",total).put("kind",kind);
            if(restore){
                job.check();
                if(single){
                    File one=child(work,source);
                    if(source.endsWith(AppPack.EXT))AppPack.info(one);else DataPack.info(one);
                    String ext=source.endsWith(AppPack.EXT)?AppPack.EXT:DataPack.EXT;
                    File to=File.createTempFile("vault-restored-",ext,dir);
                    // createTempFile reserves our unique name; no pre-existing backup can be overwritten.
                    try { if(!one.renameTo(to))throw new Fail("E_WRITE"); } catch(Exception ex){to.delete();throw ex;}
                    result.put("folder","Apps/"+to.getName());
                }else{
                    if(Backup.verify(work,job).length()!=0)throw new Fail("E_SAFE_DAMAGED");
                    File to=child(dir,"vault-restored-"+UUID.randomUUID());
                    if(!to.mkdir())throw new Fail("E_WRITE");
                    try { if(!work.renameTo(to))throw new Fail("E_WRITE"); }catch(Exception ex){to.delete();throw ex;}
                    result.put("folder",to.getName());
                }
            }
            return result;
        } catch(EOFException e){throw new Fail("E_SAFE_DAMAGED");} finally{clean(work);}
    }
}
