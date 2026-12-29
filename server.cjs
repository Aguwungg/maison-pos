'use strict';
const http = require('node:http');
const { pbkdf2Sync, randomBytes, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const engine = require('./web/engine.js');
const demo = process.argv.includes('--demo');
const cloud = process.argv.includes('--cloud');
const host = process.env.MAISON_HOST || '127.0.0.1';
const port = Number(process.env.MAISON_PORT || 4173);
const web = path.join(__dirname, 'web');
const storage = process.env.MAISON_DATA || path.join(__dirname,'data',demo?'demo.sqlite':'maison.sqlite');
const config = {demo,cloud,syncKey:process.env.MAISON_SYNC_KEY,source:process.env.MAISON_SOURCE,portal:process.env.MAISON_PORTAL || ''};
const security = {
  random:()=>randomBytes(16).toString('hex'),
  hash:(password,salt)=>pbkdf2Sync(password,salt,210000,32,'sha256').toString('hex'),
  equal:(a,b)=>typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b)),
};
fs.mkdirSync(path.dirname(storage), {recursive:true,mode:0o700});
const database = new DatabaseSync(storage);
fs.chmodSync(storage,0o600);
database.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS state (key INTEGER PRIMARY KEY CHECK (key=1), value TEXT NOT NULL)');
const read=database.prepare('SELECT value FROM state WHERE key=1');
const upsert=database.prepare('INSERT INTO state (key,value) VALUES (1,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
let state=read.get();
if(!state) {
  const password=process.env.MAISON_OWNER_PASSWORD||process.env.MAISON_ADMIN_PASSWORD,operationsPassword=process.env.MAISON_OPERATIONS_PASSWORD;
  if(!demo&&!cloud&&(![password,operationsPassword].every(value=>value&&value.length>=10&&value.length<=160)||password===operationsPassword)) throw Error('Set different MAISON_OWNER_PASSWORD and MAISON_OPERATIONS_PASSWORD values (10–160 characters).');
  if(cloud&&(!config.syncKey||config.syncKey.length<24))throw Error('Set MAISON_SYNC_KEY (at least 24 characters).');
  state=engine.initial(security,{demo,password:!demo&&!cloud?password:undefined,operationsPassword:!demo&&!cloud?operationsPassword:undefined});
  upsert.run(JSON.stringify(state));
} else {
  state=JSON.parse(state.value);
  const initialOps=process.env.MAISON_OPERATIONS_PASSWORD;
  if(demo&&engine.addOperationsDemoAccount(state,security))upsert.run(JSON.stringify(state));
  if(!demo&&!cloud&&initialOps&&initialOps.length>=10&&initialOps.length<=160&&engine.addOperationsAccount(state,security,initialOps))upsert.run(JSON.stringify(state));
}
const staticFiles={
  '/':'text/html; charset=utf-8','/index.html':'text/html; charset=utf-8','/style.css':'text/css; charset=utf-8','/app.js':'text/javascript; charset=utf-8',
  '/manifest.webmanifest':'application/manifest+json','/maison-logo.jpg':'image/jpeg','/sw.js':'text/javascript; charset=utf-8',
};
const csp="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
function respond(res,status,body,contentType='application/json; charset=utf-8') {
  const payload=contentType.startsWith('application/json')?JSON.stringify(body):body;
  res.writeHead(status,{'Content-Type':contentType,'Cache-Control':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Permissions-Policy':'camera=(self), microphone=()'});
  res.end(payload);
}
async function readBody(req,max) {
  const chunks=[];let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>max) throw Object.assign(Error('Permintaan terlalu besar.'),{status:413});
    chunks.push(chunk);
  }
  return size?JSON.parse(Buffer.concat(chunks).toString('utf8')):{};
}
async function syncUpstream() {
  if(!config.syncKey||!config.portal||cloud||state.revision===lastPushed)return;
  const url=new URL('/api/replica',config.portal);
  if(url.protocol!=='https:'&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1')throw Error('Gunakan HTTPS untuk portal cloud.');
  const target=engine.serverRequest(state,{method:'GET',path:'/api/replica',sync:config.syncKey},security,config);
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Maison-Sync':config.syncKey},body:JSON.stringify(target.body),signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error(`Sinkronisasi ${response.status}`);
  lastPushed=target.body.revision;
}
let lastPushed=-1;
if(config.portal&&config.syncKey&&!cloud) setInterval(()=>{syncUpstream().catch(error=>console.error(error.message));},15000).unref();
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')) {
      const body=req.method==='POST'?await readBody(req,url.pathname==='/api/replica'?32*1024*1024:1024*1024):{};
      const input={method:req.method,path:url.pathname,query:Object.fromEntries(url.searchParams),body,now:Date.now(),token:(req.headers.authorization||'').replace(/^Bearer /,''),sync:req.headers['x-maison-sync'],ip:req.socket.remoteAddress};
      const result=engine.serverRequest(state,input,security,config);
      if(result.data){upsert.run(JSON.stringify(result.data));state=result.data;}
      if(result.error) console.error(result.error);
      return respond(res,result.status,result.body);
    }
    const mime=staticFiles[url.pathname];
    if(!mime||req.method!=='GET')return respond(res,404,{error:'Tidak ditemukan.'});
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    return respond(res,200,fs.readFileSync(path.join(web,name)),mime);
  } catch(error) {
    if(!(error instanceof SyntaxError)&&!error.status)console.error(error);
    if(!res.headersSent)respond(res,error.status||(error instanceof SyntaxError?400:500),{error:error.status?error.message:'Permintaan tidak dapat diproses.'});
  }
});
server.requestTimeout=30000;
server.listen(port,host,()=>console.log(`Maison ${demo?'demo':cloud?'portal':'lokal'} • http://${host}:${server.address().port}`));
