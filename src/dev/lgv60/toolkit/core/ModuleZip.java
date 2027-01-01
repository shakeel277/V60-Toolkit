package dev.lgv60.toolkit.core;

import java.io.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.*;

/** Strict, bounded read-only validation of ordinary Magisk module ZIPs. It does not vet scripts. */
public final class ModuleZip {
    private ModuleZip() {}
    public static final long MAX_ZIP = 128L * 1024 * 1024, MAX_EXPANDED = 512L * 1024 * 1024;
    public static final int MAX_PROP = 16384;
    public static final class Prop {
        public final String id,name,version,author,updateJson; public final long versionCode;
        Prop(String id,String name,String version,long code,String author,String updateJson) {
            this.id=id; this.name=name; this.version=version; this.versionCode=code; this.author=author; this.updateJson=updateJson;
        }
    }
    public static final class Info {
        public final Prop prop; public final String sha256; public final int entries; public final boolean scripts;
        Info(Prop prop,String sha,int entries,boolean scripts) { this.prop=prop; this.sha256=sha; this.entries=entries; this.scripts=scripts; }
    }
    public static boolean id(String s) { return s != null && s.matches("[A-Za-z][A-Za-z0-9._-]{0,79}") && !s.contains(".."); }
    public static Prop properties(byte[] data) throws IOException {
        if(data.length==0 || data.length>MAX_PROP) throw bad();
        String s=new String(data,"UTF-8");
        if(s.indexOf('\ufffd')>=0 || s.indexOf('\0')>=0) throw bad();
        Map<String,String> m=new HashMap<String,String>();
        for(String line:s.split("\\r?\\n")) {
            if(line.isEmpty() || line.startsWith("#")) continue;
            int k=line.indexOf('=');
            if(k<1) throw bad();
            String key=line.substring(0,k), value=line.substring(k+1);
            if(!key.matches("[A-Za-z][A-Za-z0-9_]{0,63}") || value.length()>1024 || value.matches("(?s).*\\p{Cntrl}.*") || m.put(key,value)!=null) throw bad();
        }
        String id=m.get("id"), name=m.get("name"), version=m.get("version"), code=m.get("versionCode");
        if(!id(id) || name==null || name.trim().isEmpty() || name.length()>160 || version==null || version.trim().isEmpty() || version.length()>160 || code==null || !code.matches("[0-9]{1,10}")) throw bad();
        long c;
        try { c=Long.parseLong(code); } catch(NumberFormatException e){throw bad();}
        if(c<0 || c>2147483647L) throw bad();
        String author=m.get("author");
        return new Prop(id,name,version,c,author==null?"":author.substring(0,Math.min(160,author.length())), m.containsKey("updateJson")?m.get("updateJson"):"");
    }
    /** Numeric update comparison uses exact, case-sensitive module ID only. */
    public static boolean update(Prop installed,Prop candidate) {
        return installed!=null && candidate!=null && installed.id.equals(candidate.id) && candidate.versionCode>installed.versionCode;
    }
    private static IOException bad(){ return new IOException("Invalid or unsupported module ZIP / module.prop"); }
    private static long u32(byte[] b,int p){ return (b[p]&255L)|((b[p+1]&255L)<<8)|((b[p+2]&255L)<<16)|((b[p+3]&255L)<<24); }
    private static int u16(byte[] b,int p){ return (b[p]&255)|((b[p+1]&255)<<8); }
    private static byte[] read(RandomAccessFile f,long off,int n)throws IOException{
        if(off<0 || n<0 || off>f.length()-n)throw bad(); byte[] b=new byte[n]; f.seek(off); f.readFully(b);return b;
    }
    private static String path(byte[] b)throws IOException{
        if(b.length==0 || b.length>240)throw bad();
        for(byte x:b) if(x<32||x>126)throw bad();
        String s=new String(b,"US-ASCII");
        if(s.startsWith("/")||s.contains("\\")||s.contains(":")||s.contains("//"))throw bad();
        String[] parts=s.split("/",-1);
        for(int i=0;i<parts.length;i++) if(parts[i].equals(".")||parts[i].equals("..")||parts[i].endsWith(".")||parts[i].endsWith(" ")||(parts[i].isEmpty()&&i!=parts.length-1))throw bad();
        return s;
    }
    private static void extras(byte[] b)throws IOException{
        int p=0; Set<Integer> seen=new HashSet<Integer>();
        while(p<b.length){
            if(p+4>b.length)throw bad(); int id=u16(b,p), n=u16(b,p+2); p+=4;
            // Only conventional timestamp/uid-gid extras; reject ZIP64, alternate UTF names,
            // Unix link metadata and unfamiliar extensions rather than guess.
            if(p+n>b.length || !seen.add(id) || id!=0x5455&&id!=0x7875&&id!=0x000a)throw bad(); p+=n;
        }
    }
    private static final class Entry { String name; long off,csize,size,crc; int flags,method; }
    public static Info inspect(File zip,Job j)throws Exception {
        if(!zip.isFile()||zip.length()<22||zip.length()>MAX_ZIP)throw bad();
        List<Entry> entries=new ArrayList<Entry>(); Set<String> seen=new HashSet<String>(), files=new HashSet<String>();
        try(RandomAccessFile f=new RandomAccessFile(zip,"r")) {
            int tailN=(int)Math.min(65557, f.length()); byte[] tail=read(f,f.length()-tailN,tailN); int e=-1;
            for(int i=tail.length-22;i>=0;i--) if(u32(tail,i)==0x06054b50L && i+22+u16(tail,i+20)==tail.length){e=i;break;}
            if(e<0||u16(tail,e+4)!=0||u16(tail,e+6)!=0||u16(tail,e+8)!=u16(tail,e+10)) throw bad();
            int count=u16(tail,e+10); long cdSize=u32(tail,e+12),cdOff=u32(tail,e+16),cdEnd=cdOff+cdSize;
            if(count<=0||count>10000||cdSize>12*1024*1024||cdEnd!=f.length()-tailN+e)throw bad();
            long p=cdOff,total=0;
            for(int i=0;i<count;i++){
                if(j!=null)j.check(); byte[] h=read(f,p,46); if(u32(h,0)!=0x02014b50L)throw bad();
                int nl=u16(h,28),xl=u16(h,30),cl=u16(h,32); if(u16(h,34)!=0||p+46L+nl+xl+cl>cdEnd)throw bad();
                Entry x=new Entry(); x.flags=u16(h,8); x.method=u16(h,10); x.crc=u32(h,16); x.csize=u32(h,20); x.size=u32(h,24); x.off=u32(h,42);
                if((x.flags&~0x80e)!=0 || (x.method!=0&&x.method!=8)||x.csize>MAX_ZIP||x.size>MAX_EXPANDED-total)throw bad();
                x.name=path(read(f,p+46,nl)); extras(read(f,p+46+nl,xl)); p+=46L+nl+xl+cl;
                String key=x.name.endsWith("/")?x.name.substring(0,x.name.length()-1):x.name;
                if(!seen.add(key.toLowerCase(Locale.ROOT)))throw bad();
                if(!x.name.endsWith("/"))files.add(key.toLowerCase(Locale.ROOT));
                long attrs=u32(h,38); int unix=(int)(attrs>>>16)&0170000;
                if(unix!=0&&unix!=0100000&&unix!=0040000 || (unix==0040000)!=x.name.endsWith("/")&&unix!=0 || x.name.endsWith("/")&&x.size!=0)throw bad();
                if(x.method==0&&x.csize!=x.size)throw bad(); total+=x.size; entries.add(x);
            }
            if(p!=cdEnd)throw bad();
            // An ordinary file must never be a parent directory of another entry.
            for(String key:seen){ int slash=key.indexOf('/'); while(slash>0){
                if(files.contains(key.substring(0,slash)))throw bad(); slash=key.indexOf('/',slash+1);
            }}
            // Local records must match central records, with no hidden records/gaps or aliases.
            Collections.sort(entries,new Comparator<Entry>(){public int compare(Entry a,Entry b){return Long.compare(a.off,b.off);}});
            long end=0;
            for(Entry x:entries){
                if(x.off!=end)throw bad();
                byte[] h=read(f,x.off,30); int nl=u16(h,26),xl=u16(h,28);
                if(u32(h,0)!=0x04034b50L||u16(h,6)!=x.flags||u16(h,8)!=x.method||!x.name.equals(path(read(f,x.off+30,nl))))throw bad();
                extras(read(f,x.off+30+nl,xl)); end=x.off+30L+nl+xl+x.csize;
                if(end>cdOff)throw bad();
                if((x.flags&8)==0){if(u32(h,14)!=x.crc||u32(h,18)!=x.csize||u32(h,22)!=x.size)throw bad();}
                else{
                    if(u32(h,14)!=0&&u32(h,14)!=x.crc||u32(h,18)!=0&&u32(h,18)!=x.csize||u32(h,22)!=0&&u32(h,22)!=x.size)throw bad();
                    byte[] d=read(f,end,12); if(u32(d,0)==0x08074b50L){end+=4; d=read(f,end,12);}
                    if(u32(d,0)!=x.crc||u32(d,4)!=x.csize||u32(d,8)!=x.size)throw bad();end+=12;
                }
            }
            if(end!=cdOff)throw bad();
        }
        // Check actual inflated size and CRC on every entry, not just central metadata.
        byte[] prop=null,b=new byte[65536]; boolean scripts=false;
        try(ZipInputStream in=new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)))){
            for(Entry x:entries){
                if(j!=null)j.check(); ZipEntry z=in.getNextEntry();
                if(z==null||!x.name.equals(z.getName())||z.getMethod()!=x.method)throw bad();
                CRC32 crc=new CRC32();long n=0;int k; ByteArrayOutputStream meta="module.prop".equals(x.name)?new ByteArrayOutputStream():null;
                while((k=in.read(b))!=-1){
                    if(j!=null)j.check();n+=k;if(n>x.size||meta!=null&&n>MAX_PROP)throw bad();crc.update(b,0,k);if(meta!=null)meta.write(b,0,k);
                }
                if(n!=x.size||crc.getValue()!=x.crc)throw bad();
                if(meta!=null)prop=meta.toByteArray();in.closeEntry();
                if(x.name.endsWith(".sh")||x.name.endsWith("update-binary")||x.name.endsWith("sepolicy.rule"))scripts=true;
            }
            if(in.getNextEntry()!=null)throw bad();
        }
        if(prop==null)throw bad();
        MessageDigest md=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(zip)){int n;while((n=in.read(b))!=-1){if(j!=null)j.check();md.update(b,0,n);}}
        return new Info(properties(prop),Io.hex(md.digest()),entries.size(),scripts);
    }
}
