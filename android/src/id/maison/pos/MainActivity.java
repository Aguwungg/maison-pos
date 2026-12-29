package id.maison.pos;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

public final class MainActivity extends Activity {
    private static final int CAMERA_PERMISSION=31;
    private static final int BLUETOOTH_PERMISSION=32;
    private static final UUID SERIAL_PORT=UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");
    private final SecureRandom random=new SecureRandom();
    private final java.util.concurrent.ExecutorService printing=Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService background=Executors.newScheduledThreadPool(2);
    private final Object transactions=new Object();
    private SharedPreferences config;
    private LocalHttp http;
    private WebView ui,engine;
    private volatile CountDownLatch engineReady=new CountDownLatch(1);
    private PermissionRequest pendingCamera;
    private volatile long pushed=-1;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        config=getSharedPreferences("settings",MODE_PRIVATE);
        if(!config.contains("source"))config.edit().putString("source","maison-"+key()).putString("role","demo").apply();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xff421c20);
        getWindow().setNavigationBarColor(0xff421c20);
        createUi();
        restartServer();
        background.scheduleWithFixedDelay(this::pushSnapshot,15,20,TimeUnit.SECONDS);
    }
    String role(){return config.getString("role","primary");}
    boolean isDemo(){return "demo".equals(role());}
    boolean isPrimary(){return "primary".equals(role());}
    String primaryHost(){return config.getString("host","");}
    private String portal(){return config.getString("portal","");}
    private String syncKey(){return config.getString("sync","");}
    private String key(){byte[] token=new byte[16];random.nextBytes(token);return hex(token);}
    private static String hex(byte[] values){StringBuilder hex=new StringBuilder(values.length*2);for(byte value:values)hex.append(String.format(java.util.Locale.ROOT,"%02x",value&0xff));return hex.toString();}
    @SuppressLint("SetJavaScriptEnabled")
    private void createUi() {
        ui=new WebView(this);
        ui.getSettings().setJavaScriptEnabled(true);
        ui.getSettings().setDomStorageEnabled(true);
        ui.getSettings().setAllowFileAccess(false);
        ui.getSettings().setAllowContentAccess(false);
        ui.getSettings().setSupportMultipleWindows(false);
        ui.addJavascriptInterface(new Devices(),"MaisonDevice");
        ui.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request){
                Uri url=request.getUrl();
                if("http".equals(url.getScheme())&&"127.0.0.1".equals(url.getHost())&&url.getPort()==LocalHttp.PORT)return false;
                if("https".equals(url.getScheme())&&request.isForMainFrame())try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(Exception ignored){}
                return true;
            }
        });
        ui.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest request){
                Uri origin=request.getOrigin();
                if(!"http".equals(origin.getScheme())||!"127.0.0.1".equals(origin.getHost())||origin.getPort()!=LocalHttp.PORT){request.deny();return;}
                boolean video=false;
                for(String resource:request.getResources())if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))video=true;
                if(!video){request.deny();return;}
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                else {pendingCamera=request;requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA_PERMISSION);}
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request){if(pendingCamera==request)pendingCamera=null;}
        });
        setContentView(ui);
    }
    private void restartServer() {
        if(http!=null)http.close();
        if(engine!=null){engine.destroy();engine=null;}
        if(isPrimary()||isDemo())createEngine();
        try {http=new LocalHttp(this);ui.loadUrl(LocalHttp.HOME+"/");}
        catch(Exception exception){new AlertDialog.Builder(this).setTitle("Pusat kasir tidak dapat dibuka").setMessage("Periksa pengaturan tablet atau tutup lalu buka Maison kembali.").setPositiveButton("Pengaturan",(d,w)->showSettings()).show();}
    }
    @SuppressLint("SetJavaScriptEnabled")
    private void createEngine() {
        engineReady=new CountDownLatch(1);
        engine=new WebView(this);
        engine.getSettings().setJavaScriptEnabled(true);
        engine.getSettings().setBlockNetworkLoads(true);
        engine.getSettings().setAllowFileAccess(false);
        engine.getSettings().setAllowContentAccess(false);
        AtomicFile database=new AtomicFile(new File(getFilesDir(),isDemo()?"register-demo.json":"register.json"));
        engine.addJavascriptInterface(new Store(database),"MaisonStore");
        try(InputStream input=getAssets().open("web/engine.js")) {
            String library=new String(LocalHttp.readLimited(input,1024*1024),StandardCharsets.UTF_8);
            String code="const platform={random:()=>MaisonStore.random(),hash:(a,b)=>MaisonStore.hash(a,b),equal:(a,b)=>MaisonStore.equal(a,b)};"
                    +"let raw=MaisonStore.read();let state=raw?JSON.parse(raw):MaisonEngine.initial(platform,{demo:"+isDemo()+"});"
                    +"function processMaison(req,config){const result=MaisonEngine.serverRequest(state,req,platform,config);"
                    +"if(result.data){if(!MaisonStore.write(JSON.stringify(result.data)))return JSON.stringify({status:507,body:{error:'Penyimpanan tablet tidak tersedia. Data belum diubah.'}});state=result.data;}"
                    +"if(result.error)MaisonStore.log(result.error);delete result.data;delete result.error;return JSON.stringify(result);}";
            engine.setWebViewClient(new WebViewClient(){@Override public void onPageFinished(WebView view,String url){engineReady.countDown();}});
            engine.loadDataWithBaseURL("https://engine.maison.invalid","<!doctype html><meta charset=utf-8><script>"+library+"\n"+code+"</script>","text/html","UTF-8",null);
        } catch(Exception exception){android.util.Log.e("Maison","Initialize register",exception);}
    }
    JSONObject engineRequest(JSONObject request,boolean local) throws Exception {
        if(!engineReady.await(8,TimeUnit.SECONDS))return unavailable();
        synchronized(transactions) {
            if(engine==null)return unavailable();
            JSONObject options=new JSONObject().put("allowSetup",local&&isPrimary()).put("demo",isDemo()).put("portal",isDemo()?"":portal()).put("source",config.getString("source",""));
            if("/api/replica".equals(request.optString("path")))options.put("syncKey",syncKey());
            CountDownLatch ready=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();
            String script="processMaison("+request+","+options+")";
            runOnUiThread(()-> {if(engine!=null)engine.evaluateJavascript(script,value->{result.set(value);ready.countDown();});else ready.countDown();});
            if(!ready.await(10,TimeUnit.SECONDS)||result.get()==null)return unavailable();
            Object value=new JSONTokener(result.get()).nextValue();
            return value instanceof String ? new JSONObject((String)value) : unavailable();
        }
    }
    private static JSONObject unavailable() throws Exception{return new JSONObject().put("status",503).put("body",new JSONObject().put("error","Pusat kasir sedang mulai. Coba lagi sebentar."));}
    private HttpURLConnection portalConnection(URL address) throws Exception {
        HttpURLConnection connection=(HttpURLConnection)address.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(3500);
        connection.setReadTimeout(10000);
        return connection;
    }
    private void sendSnapshotPart(URL address,String key,byte[] body,int offset,int length,String type) throws Exception {
        HttpURLConnection connection=portalConnection(address);
        try {
            connection.setRequestMethod("POST");connection.setDoOutput(true);
            connection.setRequestProperty("X-Maison-Sync",key);connection.setRequestProperty("Content-Type",type);
            connection.setFixedLengthStreamingMode(length);
            try(OutputStream output=connection.getOutputStream()){output.write(body,offset,length);}
            int status=connection.getResponseCode();
            if(status!=200)throw new java.io.IOException("Portal sync HTTP "+status);
        }finally{connection.disconnect();}
    }
    private int portalPartSize(URL base) throws Exception {
        HttpURLConnection connection=portalConnection(new URL(base,"/api/info"));
        try {
            int status=connection.getResponseCode();
            if(status!=200)throw new java.io.IOException("Portal config HTTP "+status);
            try(InputStream input=connection.getInputStream()){
                return new JSONObject(new String(LocalHttp.readLimited(input,16384),StandardCharsets.UTF_8)).optInt("replicaPartBytes",0);
            }
        }finally{connection.disconnect();}
    }
    private void pushSnapshot(){
        String target=portal(),key=syncKey();
        if(!isPrimary()||!target.startsWith("https://")||key.length()<24)return;
        try {
            JSONObject request=new JSONObject().put("method","GET").put("path","/api/replica").put("sync",key);
            JSONObject export=engineRequest(request,true).optJSONObject("body");
            if(export==null||!export.has("revision")||export.getLong("revision")==pushed)return;
            byte[] body=export.toString().getBytes(StandardCharsets.UTF_8);
            URL base=new URL(target);
            int size=body.length>4000000?portalPartSize(base):0;
            if(size>0&&size<=1024*1024){
                String id=hex(MessageDigest.getInstance("SHA-256").digest(body));
                int total=(body.length+size-1)/size;
                if(total>32)throw new java.io.IOException("Snapshot exceeds portal size limit");
                String upload="/api/replica-upload?id="+id+"&total="+total;
                for(int part=0;part<total;part++){
                    int offset=part*size;
                    sendSnapshotPart(new URL(base,upload+"&step=part&part="+part),key,body,offset,Math.min(size,body.length-offset),"application/octet-stream");
                }
                sendSnapshotPart(new URL(base,upload+"&step=commit"),key,new byte[0],0,0,"application/octet-stream");
            }else sendSnapshotPart(new URL(base,"/api/replica"),key,body,0,body.length,"application/json");
            if(target.equals(portal())&&key.equals(syncKey()))pushed=export.getLong("revision");
        }catch(Exception exception){android.util.Log.i("Maison","Cloud sync pending: "+exception.getClass().getSimpleName());}
    }
    private String lanAddress(){
        try {
            for(NetworkInterface network:Collections.list(NetworkInterface.getNetworkInterfaces())){
                if(!network.isUp()||!network.getName().startsWith("wlan"))continue;
                for(InetAddress address:Collections.list(network.getInetAddresses()))if(address instanceof Inet4Address)return address.getHostAddress();
            }
        }catch(Exception ignored){}
        return "belum terhubung";
    }
    private EditText input(LinearLayout layout,String label,String value,int type){
        TextView view=new TextView(this);view.setText(label);view.setPadding(0,12,0,0);layout.addView(view);
        EditText field=new EditText(this);field.setSingleLine(true);field.setInputType(type);field.setText(value);layout.addView(field);return field;
    }
    private void showSettings(){
        ScrollView scroll=new ScrollView(this);LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setPadding(25,8,25,12);scroll.addView(layout);
        TextView label=new TextView(this);label.setText("Alamat Wi-Fi tablet ini: "+lanAddress()+"\nTetapkan satu tablet sebagai pusat kasir dalam satu outlet.");layout.addView(label);
        Spinner role=new Spinner(this);role.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"Tablet utama","Tablet kedua"}));role.setSelection("secondary".equals(role())?1:0);layout.addView(role);
        EditText host=input(layout,"Alamat IP tablet utama (untuk tablet kedua)",primaryHost(),android.text.InputType.TYPE_CLASS_PHONE);
        EditText endpoint=input(layout,"Alamat portal HTTPS (tablet utama, opsional)",portal(),android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI);
        EditText secret=input(layout,"Kunci sinkronisasi portal (opsional)",syncKey(),android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Koneksi tablet Maison").setView(scroll).setNegativeButton("Kembali",null).setPositiveButton("Simpan",null).create();
        dialog.setOnShowListener(ignored->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view->{
            boolean primary=role.getSelectedItemPosition()==0;
            String address=host.getText().toString().trim(),url=endpoint.getText().toString().trim(),key=secret.getText().toString().trim();
            if(!primary&&!validLan(address)){host.setError("Masukkan alamat IP Wi-Fi tablet utama.");return;}
            if(primary&&!url.isEmpty()&&(!url.startsWith("https://")||Uri.parse(url).getHost()==null||key.length()<24)){endpoint.setError("Portal perlu alamat HTTPS dan kunci minimal 24 karakter.");return;}
            String newRole=primary?"primary":"secondary";
            boolean changed=!newRole.equals(role())||!address.equals(primaryHost());
            config.edit().putString("role",newRole).putString("host",address).putString("portal",url).putString("sync",key).apply();
            pushed=-1;dialog.dismiss();
            if(changed)reloadDeviceMode();
            else ui.reload();
        }));dialog.show();
    }
    private void reloadDeviceMode(){
        ui.evaluateJavascript("localStorage.removeItem('maison-token');localStorage.removeItem('maison-state');localStorage.removeItem('maison-info');",value->restartServer());
    }
    private void changeDemoMode(boolean enabled){
        if(enabled&&isPrimary()&&new File(getFilesDir(),"register.json").exists())return;
        if(!enabled&&!isDemo())return;
        config.edit().putString("role",enabled?"demo":"primary").apply();pushed=-1;reloadDeviceMode();
    }
    private static boolean validLan(String value){
        String[] pieces=value.split("\\.",-1);if(pieces.length!=4)return false;
        try {for(String part:pieces)if(!part.matches("[0-9]{1,3}")||Integer.parseInt(part)>255)return false;
            int a=Integer.parseInt(pieces[0]),b=Integer.parseInt(pieces[1]);return a==10||a==192&&b==168||a==172&&b>=16&&b<=31;
        }catch(NumberFormatException exception){return false;}
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if(requestCode==CAMERA_PERMISSION&&pendingCamera!=null){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)pendingCamera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else pendingCamera.deny();pendingCamera=null;
        }
        if(requestCode==BLUETOOTH_PERMISSION&&results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)
            Toast.makeText(this,"Bluetooth diizinkan. Buka kembali Atur printer.",Toast.LENGTH_LONG).show();
    }
    private boolean bluetoothAllowed(){return Build.VERSION.SDK_INT<31||checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED;}
    private BluetoothAdapter bluetooth(){BluetoothManager manager=getSystemService(BluetoothManager.class);return manager==null?null:manager.getAdapter();}
    private void print(JSONObject job){
        String id=job.optString("id"), address=job.optString("address"),state="failed",error="";
        boolean connected=false;
        try {
            if(!isPrimary())throw new IllegalStateException("Cetak otomatis dijalankan di tablet utama.");
            if(!bluetoothAllowed())throw new IllegalStateException("Izin Bluetooth belum diberikan.");
            BluetoothAdapter adapter=bluetooth();if(adapter==null||!adapter.isEnabled())throw new IllegalStateException("Bluetooth tablet belum aktif.");
            BluetoothDevice device=adapter.getRemoteDevice(address);
            if(device.getBondState()!=BluetoothDevice.BOND_BONDED)throw new IllegalStateException("Printer belum dipasangkan.");
            try(BluetoothSocket socket=device.createRfcommSocketToServiceRecord(SERIAL_PORT)) {
                ScheduledFuture<?> deadline=background.schedule(()->{try{socket.close();}catch(Exception ignored){}},13,TimeUnit.SECONDS);
                try {
                    socket.connect();connected=true;
                    OutputStream output=socket.getOutputStream();output.write(thermal(job));output.flush();
                    Thread.sleep(250);state="printed";
                } finally {deadline.cancel(false);}
            }
        }catch(Exception exception){state=connected?"unknown":"failed";error=exception instanceof IllegalStateException?exception.getMessage():"Printer tidak merespons. Periksa sambungan dan kertas.";}
        try {
            String result=new JSONObject().put("status",state).put("error",error).toString();
            runOnUiThread(()->{if(ui!=null)ui.evaluateJavascript("maisonPrintResult("+JSONObject.quote(id)+","+result+")",null);});
        }catch(Exception ignored){}
    }
    static byte[] thermal(JSONObject job) throws Exception {
        ByteArrayOutputStream output=new ByteArrayOutputStream();
        output.write(new byte[]{27,64,27,97,1,27,69,1});
        output.write((wrap(job.optString("outlet"))+wrap(job.optString("title"))).getBytes(StandardCharsets.US_ASCII));
        output.write(new byte[]{27,69,0,27,97,0});
        output.write("--------------------------------\n".getBytes(StandardCharsets.US_ASCII));
        JSONArray lines=job.optJSONArray("content");
        if(lines!=null)for(int i=0;i<Math.min(lines.length(),400);i++)output.write(wrap(lines.optString(i)).getBytes(StandardCharsets.US_ASCII));
        output.write(new byte[]{10,10,10});return output.toByteArray();
    }
    private static String wrap(String line){
        String value=Normalizer.normalize(line,Normalizer.Form.NFD).replaceAll("\\p{M}","").replace('·','-').replaceAll("[^\\x20-\\x7e]"," ").trim();
        StringBuilder output=new StringBuilder();
        while(value.length()>32){int split=value.lastIndexOf(' ',32);if(split<1)split=32;output.append(value,0,split).append('\n');value=value.substring(split).trim();}
        return output.append(value).append('\n').toString();
    }
    @Override protected void onDestroy(){
        if(http!=null)http.close();printing.shutdownNow();background.shutdownNow();
        if(ui!=null){ui.destroy();ui=null;}if(engine!=null){engine.destroy();engine=null;}super.onDestroy();
    }
    public final class Devices {
        @JavascriptInterface public void configure(){runOnUiThread(()->showSettings());}
        @JavascriptInterface public void openDemo(){runOnUiThread(()->changeDemoMode(true));}
        @JavascriptInterface public void closeDemo(){runOnUiThread(()->changeDemoMode(false));}
        @JavascriptInterface public String mode(){return "{\"role\":"+JSONObject.quote(role())+"}";}
        @JavascriptInterface public String pairedPrinters(){
            try {
                if(!bluetoothAllowed()){
                    runOnUiThread(()->requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT},BLUETOOTH_PERMISSION));
                    return new JSONObject().put("error","Izinkan Bluetooth lalu buka kembali Atur printer.").toString();
                }
                BluetoothAdapter adapter=bluetooth();if(adapter==null||!adapter.isEnabled())return new JSONObject().put("error","Aktifkan Bluetooth dahulu.").toString();
                JSONArray devices=new JSONArray();for(BluetoothDevice device:adapter.getBondedDevices())devices.put(new JSONObject().put("name",device.getName()).put("address",device.getAddress()));
                return new JSONObject().put("devices",devices).toString();
            }catch(Exception exception){return "{\"error\":\"Daftar Bluetooth belum tersedia.\"}";}
        }
        @JavascriptInterface public void printTicket(String value){try {JSONObject job=new JSONObject(value);printing.execute(()->print(job));}catch(Exception ignored){}}
    }
    public final class Store {
        private final AtomicFile database;
        Store(AtomicFile database){this.database=database;}
        @JavascriptInterface public String read(){
            try{return new String(database.readFully(),StandardCharsets.UTF_8);}
            catch(FileNotFoundException missing){return "";}
            catch(Exception exception){throw new IllegalStateException("Cannot read local register",exception);}
        }
        @JavascriptInterface public boolean write(String content){
            FileOutputStream stream=null;
            try{stream=database.startWrite();stream.write(content.getBytes(StandardCharsets.UTF_8));database.finishWrite(stream);return true;}
            catch(Exception exception){if(stream!=null)database.failWrite(stream);return false;}
        }
        @JavascriptInterface public String random(){return key();}
        @JavascriptInterface public String hash(String password,String salt){
            try {PBEKeySpec key=new PBEKeySpec(password.toCharArray(),salt.getBytes(StandardCharsets.UTF_8),210000,256);return hex(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(key).getEncoded());}
            catch(Exception exception){throw new IllegalStateException(exception);}
        }
        @JavascriptInterface public boolean equal(String first,String second){return first!=null&&second!=null&&MessageDigest.isEqual(first.getBytes(StandardCharsets.UTF_8),second.getBytes(StandardCharsets.UTF_8));}
        @JavascriptInterface public void log(String message){android.util.Log.e("Maison",message);}
    }
}
