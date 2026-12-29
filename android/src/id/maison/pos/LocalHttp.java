package id.maison.pos;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

final class LocalHttp implements AutoCloseable {
    static final int PORT=8765;
    static final String HOME="http://127.0.0.1:"+PORT;
    private static final int MAX_BODY=1024*1024;
    private static final int MAX_RESPONSE=32*1024*1024;
    private static final Map<String,String> STATIC=new HashMap<>();
    static {
        STATIC.put("/","text/html; charset=utf-8");STATIC.put("/index.html","text/html; charset=utf-8");
        STATIC.put("/style.css","text/css; charset=utf-8");STATIC.put("/app.js","text/javascript; charset=utf-8");
        STATIC.put("/manifest.webmanifest","application/manifest+json");STATIC.put("/maison-logo.jpg","image/jpeg");
    }
    private static final String CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
    private final MainActivity activity;
    private final ServerSocket server;
    private final ThreadPoolExecutor connections=new ThreadPoolExecutor(3,8,30, TimeUnit.SECONDS,new ArrayBlockingQueue<>(32));
    private final java.util.concurrent.ExecutorService acceptThread=Executors.newSingleThreadExecutor();

    LocalHttp(MainActivity activity) throws IOException {
        this.activity=activity;
        server=new ServerSocket();
        server.setReuseAddress(true);
        server.bind(new InetSocketAddress(activity.isPrimary()?"0.0.0.0":"127.0.0.1",PORT));
        acceptThread.execute(this::accept);
    }
    private void accept() {
        while(!server.isClosed()) {
            try {
                Socket socket=server.accept();
                try {connections.execute(()->serve(socket));}
                catch(java.util.concurrent.RejectedExecutionException exception){socket.close();}
            } catch(IOException exception) {
                if(!server.isClosed())android.util.Log.w("Maison","Connection listener",exception);
            }
        }
    }
    private void serve(Socket socket) {
        try(Socket connection=socket) {
            connection.setSoTimeout(10000);
            BufferedInputStream in=new BufferedInputStream(connection.getInputStream());
            BufferedOutputStream out=new BufferedOutputStream(connection.getOutputStream());
            try {
                String[] first=line(in).split(" ");
                if(first.length!=3||!first[1].startsWith("/")||first[1].startsWith("//"))throw new IOException("invalid request");
                String method=first[0]; URI target=URI.create(first[1]);String path=target.getPath();
                JSONObject headers=new JSONObject();
                for(int i=0;i<80;i++) {
                    String header=line(in);
                    if(header.isEmpty())break;
                    int colon=header.indexOf(':');
                    if(colon<1||i==79)throw new IOException("invalid header");
                    headers.put(header.substring(0,colon).toLowerCase(Locale.ROOT),header.substring(colon+1).trim());
                }
                String host=headers.optString("host");
                if(!host.matches("[0-9.]+:"+PORT)){write(out,400,"application/json",error("Alamat perangkat tidak valid."));return;}
                String origin=headers.optString("origin");
                if(!origin.isEmpty()&&!HOME.equals(origin)&&!origin.equals("http://"+headers.optString("host"))) {
                    write(out,403,"application/json",error("Asal permintaan tidak diizinkan."));return;
                }
                if(!path.startsWith("/api/")) {
                    if(!"GET".equals(method)||!STATIC.containsKey(path)) {write(out,404,"application/json",error("Tidak ditemukan."));return;}
                    try(InputStream asset=activity.getAssets().open("web"+(path.equals("/")?"/index.html":path))) {
                        write(out,200,STATIC.get(path),readLimited(asset,MAX_RESPONSE));return;
                    }
                }
                int size=Integer.parseInt(headers.optString("content-length","0"));
                if(size<0||size>MAX_BODY||headers.has("transfer-encoding")){write(out,413,"application/json",error("Permintaan terlalu besar."));return;}
                byte[] body=new byte[size];
                for(int read=0;read<size;){int count=in.read(body,read,size-read);if(count<0)throw new IOException("incomplete request");read+=count;}
                if(!activity.isPrimary()&&!activity.isDemo()) {
                    relay(out,target,method,headers,body);return;
                }
                boolean local=connection.getInetAddress().isLoopbackAddress();
                if(path.equals("/api/replica")||path.startsWith("/api/setup")&&!local) {write(out,403,"application/json",error("Akses perangkat dibatasi."));return;}
                JSONObject request=new JSONObject().put("method",method).put("path",path).put("ip",connection.getInetAddress().getHostAddress()).put("now",System.currentTimeMillis())
                        .put("body",size==0?new JSONObject():new JSONObject(new String(body,StandardCharsets.UTF_8)))
                        .put("query",query(target)).put("token",headers.optString("authorization").replaceFirst("^Bearer ",""));
                JSONObject result=activity.engineRequest(request,local);
                write(out,result.optInt("status",503),"application/json",result.optJSONObject("body")==null?error("Layanan belum siap."):result.getJSONObject("body").toString().getBytes(StandardCharsets.UTF_8));
            }catch(Exception exception){write(out,400,"application/json",error("Permintaan tidak dapat diproses."));}
        }catch(IOException ignored){ }
    }
    private void relay(OutputStream out,URI target,String method,JSONObject headers,byte[] data) throws IOException {
        String host=activity.primaryHost();
        if(host.isEmpty()){write(out,503,"application/json",error("Atur alamat tablet utama."));return;}
        HttpURLConnection upstream=null;byte[] response;int status;
        try {
            upstream=(HttpURLConnection)new URL("http://"+host+":"+PORT+target.toASCIIString()).openConnection(java.net.Proxy.NO_PROXY);
            upstream.setInstanceFollowRedirects(false);
            upstream.setConnectTimeout(2200);upstream.setReadTimeout(9000);upstream.setRequestMethod(method);
            if(headers.has("authorization"))upstream.setRequestProperty("Authorization",headers.optString("authorization"));
            if("POST".equals(method)) {
                upstream.setDoOutput(true);upstream.setRequestProperty("Content-Type","application/json");
                upstream.setFixedLengthStreamingMode(data.length);try(OutputStream output=upstream.getOutputStream()){output.write(data);}
            }
            status=upstream.getResponseCode();
            try(InputStream input=status<400?upstream.getInputStream():upstream.getErrorStream()) {response=input==null?error("Pusat kasir tidak dapat memproses permintaan."):readLimited(input,MAX_RESPONSE);}
        } catch(IOException exception) {status=503;response=error("Tablet utama tidak terhubung. Draft tetap tersimpan di tablet ini.");}
        finally {if(upstream!=null)upstream.disconnect();}
        write(out,status,"application/json",response);
    }
    private static JSONObject query(URI target) throws Exception {
        JSONObject values=new JSONObject();String query=target.getRawQuery();
        if(query!=null)for(String pair:query.split("&")){
            String[] parts=pair.split("=",2);values.put(URLDecoder.decode(parts[0],"UTF-8"),parts.length==2?URLDecoder.decode(parts[1],"UTF-8"):"");
        }
        return values;
    }
    static byte[] readLimited(InputStream input,int max) throws IOException {
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int read;
        while((read=input.read(buffer))!=-1){if(bytes.size()+read>max)throw new IOException("body too large");bytes.write(buffer,0,read);}return bytes.toByteArray();
    }
    private static String line(InputStream input) throws IOException {
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();int next;
        while((next=input.read())!=-1&&next!='\n'){if(bytes.size()>=8192)throw new IOException("line too large");if(next!='\r')bytes.write(next);}
        if(next==-1)throw new IOException("request ended");return bytes.toString("US-ASCII");
    }
    private static byte[] error(String message){return ("{\"error\":"+JSONObject.quote(message)+"}").getBytes(StandardCharsets.UTF_8);}
    private static void write(OutputStream out,int status,String type,byte[] body) throws IOException {
        String text="HTTP/1.1 "+status+(status<400?" OK":" Error")+"\r\nContent-Type: "+type+"\r\nContent-Length: "+body.length+"\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Security-Policy: "+CSP+"\r\nX-Content-Type-Options: nosniff\r\nPermissions-Policy: camera=(self), microphone=()\r\n\r\n";
        out.write(text.getBytes(StandardCharsets.US_ASCII));out.write(body);out.flush();
    }
    @Override public void close(){try{server.close();}catch(IOException ignored){}acceptThread.shutdownNow();connections.shutdownNow();}
}
