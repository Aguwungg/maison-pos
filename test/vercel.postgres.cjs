'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {Pool}=require('pg');
const engine=require('../web/engine.js');
const security=require('../lib/security.cjs');
const {portalOptions,portalHandler}=require('../lib/vercel-portal.cjs');
const {postgresStore}=require('../lib/postgres.cjs');
const {sendReplica}=require('../lib/replica-client.cjs');
const connection=process.env.MAISON_TEST_DATABASE_URL;
const address='https://maison-test.example';
const request=(path,options={})=>new Request(address+path,options);

function fixtures(t,mode){
  const env={MAISON_VERCEL_MODE:mode,MAISON_DB_SCOPE:`test-${randomUUID()}`,MAISON_SYNC_KEY:'maison-test-key-for-postgres-2026',DATABASE_URL:connection};
  const options=portalOptions(env);
  const first=new Pool({connectionString:connection,max:2}),second=new Pool({connectionString:connection,max:2});
  const app=(pool)=>portalHandler(postgresStore(pool,options.scope,()=>engine.initial(security,options)),options,()=> '127.0.0.1');
  t.after(async()=>{
    try{
      await first.query('DELETE FROM maison_replica_parts WHERE scope=$1',[options.scope]);
      await first.query('DELETE FROM maison_state WHERE scope=$1',[options.scope]);
    }finally{await Promise.all([first.end(),second.end()]);}
  });
  return {a:app(first),b:app(second),options,first};
}
async function json(handler,path,{token,body,expected=200}={}){
  const response=await handler(request(path,{method:body?'POST':'GET',headers:{...(token?{Authorization:`Bearer ${token}`} :{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}));
  const data=await response.json();
  assert.equal(response.status,expected,data.error);
  return data;
}
const login=(app,username)=>json(app,'/api/maison?_maisonRoute=login',{body:{username,password:'MaisonDemo2026'}});
const action=(app,token,type,payload,expected=200)=>json(app,'/api/action',{token,body:{type,payload,op:randomUUID()},expected});

test('Vercel demo persists roles and serializes competing actions across PostgreSQL connections',{skip:!connection},async t=>{
  const {a,b}=fixtures(t,'demo');
  assert.equal((await json(a,'/api/info')).demo,true);
  const cashier=(await login(a,'kasir')).token, owner=(await login(b,'admin')).token;
  const results=await Promise.all([a,b].map(handler=>handler(request('/api/action',{method:'POST',headers:{Authorization:`Bearer ${cashier}`},body:JSON.stringify({type:'shift.open',payload:{opening:42000},op:randomUUID()})}))));
  assert.deepEqual(results.map(result=>result.status).sort(),[200,409]);
  const state=await json(b,'/api/maison?_maisonRoute=state',{token:owner});
  assert.equal(state.shifts[0].opening,42000);
  assert.deepEqual(state.user.roles,['admin']);
  await action(a,owner,'shift.open',{opening:0},403);
  await json(a,'/api/report?from=2026-01-01&to=2026-12-31',{token:cashier,expected:403});
});

test('Vercel portal imports split replicas and preserves attendance and reports in PostgreSQL',{skip:!connection},async t=>{
  const {a,b,options,first}=fixtures(t,'portal');
  assert.equal((await json(a,'/api/info')).setup,true);
  await json(a,'/api/login',{body:{username:'admin',password:'MaisonDemo2026'},expected:401});
  const now=Date.now();
  const source=engine.initial(security,{demo:true,now});
  const {body:snapshot}=engine.serverRequest(source,{method:'GET',path:'/api/replica',sync:options.syncKey,now},security,{syncKey:options.syncKey,source:'qa-tablet-maison'});
  // Insert deliberately large historical text into a test-only snapshot to exercise the chunk transport.
  snapshot.replica.ledger=Array.from({length:5},(_,index)=>({shiftId:`test-archived-${index}`,kind:'expense',method:'Tunai',value:-1,note:'x'.repeat(1_020_000),ts:now}));
  let uploads=0;
  const fetcher=(url,init)=>{
    if(String(url).includes('step=part'))uploads++;
    const size=Buffer.byteLength(init.body||'');assert.ok(size<=4_000_000);
    return (uploads%2?a:b)(new Request(url,init));
  };
  const imported=await sendReplica(address,options.syncKey,snapshot,fetcher);
  assert.equal(imported.status,200);assert.ok(uploads>=5);
  assert.equal((await json(b,'/api/info')).setup,false);
  const ops=(await login(b,'operasional')).token,owner=(await login(a,'admin')).token,crew=(await login(a,'crew')).token;
  await action(a,ops,'schedule.set',{assignments:[{userId:'crew',date:engine.dateAt(now,'Asia/Jakarta'),slot:'08:00'}]});
  const attendance=await action(b,crew,'attendance.clock',{direction:'in',photo:'data:image/jpeg;base64,AAAA'});
  assert.ok(attendance.value.checkIn);
  await action(a,ops,'shift.open',{opening:1000},403);
  await action(b,owner,'schedule.set',{assignments:[]},403);
  const photo=await json(b,`/api/maison?_maisonRoute=attendance/${attendance.value.id}`,{token:owner});
  assert.equal(photo.inPhoto,'data:image/jpeg;base64,AAAA');
  const status=await sendReplica(address,options.syncKey,{...snapshot,revision:snapshot.revision+1,replica:{...snapshot.replica,ledger:[]}},fetcher);
  assert.equal(status.status,200);
  assert.ok((await json(a,'/api/state',{token:owner})).attendance.some(item=>item.id===attendance.value.id));
  assert.equal(Number((await first.query('SELECT count(*) FROM maison_replica_parts WHERE scope=$1',[options.scope])).rows[0].count),0);
  const rejected=await request('/api/replica',{method:'POST',headers:{'X-Maison-Sync':'wrong'},body:JSON.stringify(snapshot)});
  assert.equal((await a(rejected)).status,403);
});

test('deployment refuses missing credentials and disables catch-all paths',async()=>{
  assert.throws(()=>portalOptions({}),/DATABASE_URL/);
  assert.throws(()=>portalOptions({DATABASE_URL:'postgres://example.invalid/db'}),/MAISON_SYNC_KEY/);
  const handler=portalHandler({}, {demo:true,cloud:false});
  const response=await handler(request('/api/maison?_maisonRoute=setup'));
  assert.equal(response.status,404);
});
