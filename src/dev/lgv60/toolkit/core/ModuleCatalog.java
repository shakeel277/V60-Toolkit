package dev.lgv60.toolkit.core;

import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import java.util.Locale;

/** Bounded unauthenticated public GitHub lookups. All returned names are discovery only. */
public final class ModuleCatalog {
    private ModuleCatalog() {}
    private static JSONObject error(String x)throws JSONException{return new JSONObject().put("error",x);}
    private static String enc(String x)throws Exception{return URLEncoder.encode(x,"UTF-8");}
    public static boolean repo(String s){return s!=null&&s.length()<=180&&s.matches("[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}")&&!s.contains("..")&&!s.endsWith("/.");}
    public static String safeUpdate(String raw){
        if(raw==null||raw.length()>600)return "";
        try{
            URI u=new URI(raw);
            if(!"https".equals(u.getScheme())||!"raw.githubusercontent.com".equals(u.getHost())
                ||u.getRawQuery()!=null||u.getFragment()!=null||u.getUserInfo()!=null||u.getPort()!=-1
                ||!u.getRawPath().matches("/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/[A-Za-z0-9_./-]+\\.json")
                ||u.getRawPath().contains("..")||u.getRawPath().contains("//"))return "";
            return u.toString();
        }catch(Exception e){return "";}
    }
    private static boolean zipUrl(String repo,String raw){
        try{
            URI u=new URI(raw);String[] p=u.getPath().split("/",-1);
            return "https".equals(u.getScheme())&&"github.com".equals(u.getHost())
                &&u.getUserInfo()==null&&u.getRawQuery()==null&&u.getRawFragment()==null&&u.getPort()==-1
                &&p.length==7&&repo.equals(p[1]+"/"+p[2])&&"releases".equals(p[3])&&"download".equals(p[4])
                &&p[5].matches("[A-Za-z0-9_.-]{1,150}")&&!p[5].equals(".")&&!p[5].contains("..")
                &&DownloadRules.safeName(p[6])&&p[6].toLowerCase(Locale.ROOT).endsWith(".zip");
        }catch(Exception ex){return false;}
    }
    private static class Http extends IOException { final String key; Http(String key){this.key=key;} }
    private static byte[] get(String url,int max)throws IOException{
        HttpsURLConnection c=null;
        try{
            URL u=new URL(url);
            if(!"https".equals(u.getProtocol())||!u.getHost().equals("api.github.com")&&!u.getHost().equals("raw.githubusercontent.com"))throw new Http("source");
            c=(HttpsURLConnection)u.openConnection();c.setConnectTimeout(12000);c.setReadTimeout(12000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setRequestMethod("GET");
            c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","V60-Toolkit-module-discovery");
            int code=c.getResponseCode();
            if(code==403||code==429)throw new Http("rate-limit");
            if(code==404)throw new Http("not-found");
            if(code!=200)throw new Http("http");
            String content=c.getHeaderField("Content-Length");
            if(content!=null&&Long.parseLong(content)>max)throw new Http("size");
            ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;
            try(InputStream in=c.getInputStream()){
                while((n=in.read(b))!=-1){if(out.size()+n>max)throw new Http("size");out.write(b,0,n);}
            }
            return out.toByteArray();
        }catch(Http e){throw e;}catch(Exception e){throw new Http("network");}finally{if(c!=null)c.disconnect();}
    }
    private static String trim(String s,int n){return s.length()>n?s.substring(0,n):s;}
    public static JSONObject prop(ModuleZip.Prop p)throws JSONException{
        return new JSONObject().put("id",p.id).put("name",p.name).put("version",p.version).put("versionCode",p.versionCode).put("author",p.author);
    }
    private static JSONObject search(JSONObject a)throws Exception{
        String q=a.optString("query").trim();int page=a.optInt("page",1);
        if(q.isEmpty()||q.length()>100||q.matches("(?s).*\\p{Cntrl}.*")||page<1||page>5)return error("query");
        JSONObject response=new JSONObject(new String(get("https://api.github.com/search/repositories?q="+enc(q)+"&per_page=15&page="+page,1024*1024),"UTF-8"));
        JSONArray raw=response.optJSONArray("items"), items=new JSONArray();
        if(raw!=null)for(int i=0;i<raw.length()&&items.length()<15;i++){
            JSONObject r=raw.optJSONObject(i);if(r==null)continue;String name=r.optString("full_name");
            if(!repo(name)||r.optBoolean("private"))continue;
            items.put(new JSONObject().put("repo",name).put("description",trim(r.optString("description"),400)).put("stars",r.optLong("stargazers_count")).put("archived",r.optBoolean("archived")));
        }
        return new JSONObject().put("items",items).put("page",page).put("more",page<5&&raw!=null&&raw.length()==15&&response.optLong("total_count")>page*15)
            .put("incomplete",response.optBoolean("incomplete_results")).put("total",response.optLong("total_count"));
    }
    private static JSONObject releases(JSONObject a)throws Exception{
        String repo=a.optString("repo");int page=a.optInt("page",1);
        if(!repo(repo)||page<1||page>5)return error("query");
        JSONArray raw=new JSONArray(new String(get("https://api.github.com/repos/"+repo+"/releases?per_page=10&page="+page,2*1024*1024),"UTF-8")),items=new JSONArray();
        for(int i=0;i<raw.length()&&items.length()<10;i++){
            JSONObject r=raw.optJSONObject(i);if(r==null||r.optBoolean("draft"))continue;
            String tag=r.optString("tag_name");if(tag.isEmpty()||tag.length()>150||tag.matches("(?s).*\\p{Cntrl}.*"))continue;
            JSONArray assets=new JSONArray(), as=r.optJSONArray("assets");
            if(as!=null)for(int k=0;k<as.length()&&assets.length()<30;k++){
                JSONObject x=as.optJSONObject(k);if(x==null)continue;
                String name=x.optString("name"),url=x.optString("browser_download_url"),dig=x.optString("digest");
                long size=x.optLong("size",-1);
                if(!name.toLowerCase(Locale.ROOT).endsWith(".zip")||!DownloadRules.safeName(name)||!zipUrl(repo,url)||size<1||size>DownloadRules.MAX_BYTES)continue;
                String sha=dig.matches("(?i)sha256:[0-9a-f]{64}")?dig.substring(7).toLowerCase(Locale.ROOT):"";
                assets.put(new JSONObject().put("name",name).put("url",url).put("size",size).put("sha256",sha));
            }
            items.put(new JSONObject().put("tag",tag).put("title",trim(r.optString("name"),200)).put("pre",r.optBoolean("prerelease")).put("published",trim(r.optString("published_at"),25)).put("assets",assets));
        }
        return new JSONObject().put("items",items).put("page",page).put("more",page<5&&raw.length()==10);
    }
    /** Root module.prop at this release tag is source metadata, not proof of archive identity. */
    private static JSONObject releaseProp(JSONObject a)throws Exception{
        String repo=a.optString("repo"),tag=a.optString("tag");
        if(!repo(repo)||tag.isEmpty()||tag.length()>150||tag.matches("(?s).*\\p{Cntrl}.*"))return error("query");
        JSONObject r=new JSONObject(new String(get("https://api.github.com/repos/"+repo+"/contents/module.prop?ref="+enc(tag),100000),"UTF-8"));
        if(!"file".equals(r.optString("type"))||!"base64".equals(r.optString("encoding"))||r.optLong("size")<1||r.optLong("size")>ModuleZip.MAX_PROP)return error("source");
        byte[] data=Base64.decode(r.optString("content"));if(data.length!=r.optInt("size"))return error("source");
        return new JSONObject().put("prop",prop(ModuleZip.properties(data)));
    }
    /** Only an explicit root-installed source lookup with exact ID can claim a higher version. */
    public static JSONObject checkUpdate(String id,long installedCode,String source)throws Exception{
        String url=safeUpdate(source);if(url.isEmpty())return error("source");
        try{
            JSONObject r=new JSONObject(new String(get(url,32768),"UTF-8"));
            Object vc=r.opt("versionCode");String version=r.optString("version");
            String declaredId=r.optString("id","");
            if(r.has("id")&&!id.equals(declaredId)||!(vc instanceof Number)||!String.valueOf(vc).matches("[0-9]{1,10}")||((Number)vc).longValue()>2147483647L||version.isEmpty()||version.length()>150)return error("source-id");
            long code=((Number)vc).longValue();
            JSONObject out=new JSONObject().put("id",id).put("idDeclared",id.equals(declaredId)).put("zipIdVerified",false).put("versionCode",code).put("version",version).put("higher",code>installedCode);
            String[] path=new URI(url).getPath().split("/");
            String repo=path.length>=3?path[1]+"/"+path[2]:"", zip=r.optString("zipUrl");
            // A declared source may have no ID. Allow saving a candidate only from the same
            // public GitHub repository's canonical uploaded release, never arbitrary hosts.
            if(repo(repo)&&zipUrl(repo,zip)){
                String zp=new URI(zip).getPath(),name=zp.substring(zp.lastIndexOf('/')+1);
                if(DownloadRules.safeName(name)){
                    String sha=r.optString("sha256").toLowerCase(Locale.ROOT);
                    if(!sha.matches("[0-9a-f]{64}"))sha="";
                    out.put("repo",repo).put("asset",new JSONObject().put("url",zip).put("name",name).put("size",-1).put("sha256",sha));
                }
            }
            return out;
        }catch(Http e){return error(e.key);}catch(Exception e){return error("source");}
    }
    public static JSONObject call(String m,JSONObject a)throws JSONException{
        try{
            if("moduleManagerSearch".equals(m))return search(a);
            if("moduleManagerReleases".equals(m))return releases(a);
            if("moduleManagerReleaseProp".equals(m))return releaseProp(a);
            return error("query");
        }catch(Http e){return error(e.key);}catch(Exception e){return error("source");}
    }
}
