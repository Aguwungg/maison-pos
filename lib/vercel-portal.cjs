'use strict';
const {createHash}=require('node:crypto');
const engine=require('../web/engine.js');
const security=require('./security.cjs');
const partBytes=1024*1024;
const maxParts=32;
const allowedRoutes=new Set(['info','login','logout','state','action','customer','report','records','cash-sessions','replica','replica-upload']);
const errorResponse=(status,message)=>json(status,{error:message});
function json(status,body){return Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
function error(status,message){throw Object.assign(Error(message),{status});}
function portalOptions(env){
  const mode=env.MAISON_VERCEL_MODE||'portal';
  const scope=env.MAISON_DB_SCOPE||'default';
  const syncKey=mode==='portal'?env.MAISON_SYNC_KEY:undefined;
  if(!['portal','demo'].includes(mode))error(503,'Atur MAISON_VERCEL_MODE ke portal atau demo.');
  if(!env.DATABASE_URL&&!env.POSTGRES_URL)error(503,'Hubungkan PostgreSQL dan atur DATABASE_URL di Vercel.');
  if(!/^[a-zA-Z0-9_-]{1,60}$/.test(scope))error(503,'MAISON_DB_SCOPE hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.');
  if(mode==='portal'&&(!syncKey||syncKey.length<24))error(503,'Atur MAISON_SYNC_KEY dengan setidaknya 24 karakter.');
  return {demo:mode==='demo',cloud:mode==='portal',syncKey,scope:`maison:${scope}:${mode}`,databaseUrl:env.DATABASE_URL||env.POSTGRES_URL};
}
function routeOf(url){
  const requested=url.pathname==='/api/maison'||url.pathname==='/api/maison.mjs'?url.searchParams.get('_maisonRoute'):url.pathname.slice(5);
  if(!requested||!url.pathname.startsWith('/api/'))return null;
  return allowedRoutes.has(requested)||/^attendance\/[a-zA-Z0-9_-]{4,100}$/.test(requested)?`/api/${requested}`:null;
}
async function readBytes(req,max){
  const size=Number(req.headers.get('content-length')||0);
  if(size>max)error(413,'Permintaan terlalu besar.');
  if(!req.body)return Buffer.alloc(0);
  const chunks=[];let total=0;
  const reader=req.body.getReader();
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>max){await reader.cancel();error(413,'Permintaan terlalu besar.');}
      chunks.push(Buffer.from(value));
    }
  }finally{reader.releaseLock();}
  return Buffer.concat(chunks,total);
}
function parseBody(bytes){return bytes.length?JSON.parse(bytes.toString('utf8')):{};}
function portalHandler(store,options,getIP=()=> 'unknown'){
  async function engineWrite(input){return store.write(original=>engine.serverRequest(original,input,security,options));}
  async function upload(request,url,input){
    if(!options.cloud||request.method!=='POST'||!security.equal(input.sync,options.syncKey))return errorResponse(403,'Sinkronisasi tidak diizinkan.');
    const id=url.searchParams.get('id')||'', count=url.searchParams.get('total')||'';
    const total=Number(count);
    if(!/^[a-f0-9]{64}$/.test(id)||!/^\d{1,2}$/.test(count)||total<2||total>maxParts)return errorResponse(422,'Identitas potongan sinkronisasi tidak valid.');
    if(url.searchParams.get('step')==='part'){
      const partValue=url.searchParams.get('part')||'',part=Number(partValue);
      if(!/^\d{1,2}$/.test(partValue)||part>=total)return errorResponse(422,'Urutan potongan tidak valid.');
      const payload=await readBytes(request,partBytes);
      if(!payload.length||(part<total-1&&payload.length!==partBytes))return errorResponse(422,'Ukuran potongan tidak valid.');
      await store.savePart(id,part,total,payload);
      return json(200,{part});
    }
    if(url.searchParams.get('step')!=='commit')return errorResponse(422,'Tahap sinkronisasi tidak valid.');
    await readBytes(request,1024);
    const pieces=await store.parts(id);
    if(pieces.length!==total||pieces.some((piece,index)=>piece.part!==index||piece.total!==total))return errorResponse(409,'Potongan sinkronisasi belum lengkap.');
    const payload=Buffer.concat(pieces.map(piece=>piece.payload));
    if(createHash('sha256').update(payload).digest('hex')!==id)return errorResponse(422,'Data potongan tidak cocok.');
    const result=await engineWrite({...input,path:'/api/replica',body:parseBody(payload)});
    if(result.status===200)await store.clearParts(id).catch(()=>{});
    return json(result.status,result.body);
  }
  return async function handle(request){
    try {
      const url=new URL(request.url),path=routeOf(url);
      if(!path)return errorResponse(404,'Halaman tidak ditemukan.');
      if(!['GET','POST'].includes(request.method))return errorResponse(405,'Metode tidak didukung.');
      const sync=request.headers.get('x-maison-sync')||'';
      const query=Object.fromEntries(url.searchParams);
      delete query._maisonRoute;
      const input={method:request.method,path,query,now:Date.now(),token:(request.headers.get('authorization')||'').replace(/^Bearer /,''),sync,ip:getIP(request)};
      if(path==='/api/replica-upload')return await upload(request,url,input);
      if(path==='/api/replica'&&(!options.cloud||request.method!=='POST'||!security.equal(sync,options.syncKey)))return errorResponse(403,'Sinkronisasi tidak diizinkan.');
      if(request.method==='POST')input.body=parseBody(await readBytes(request,path==='/api/replica'?4_000_000:partBytes));
      const result=request.method==='GET'?await store.read(original=>engine.serverRequest(original,input,security,options)):await engineWrite(input);
      if(result.error)console.error('Maison engine failed:',path);
      if(path==='/api/info'&&result.status===200&&options.cloud)result.body.replicaPartBytes=partBytes;
      return json(result.status,result.body);
    }catch(error){
      if(error.status||error instanceof SyntaxError)return errorResponse(error.status||400,error.status?error.message:'JSON permintaan tidak valid.');
      console.error('Maison portal failed:',error.code||error.name);
      return errorResponse(503,'Penyimpanan portal belum bisa diakses.');
    }
  };
}
module.exports={portalHandler,portalOptions,partBytes};
