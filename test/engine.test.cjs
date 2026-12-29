'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const {initial,addOperationsDemoAccount,serverRequest,timing,scheduledAt,dateAt}=require('../web/engine.js');

const ts=Date.parse('2026-12-29T10:00:00+07:00');
const at=(slot)=>Date.parse(`2026-12-29T${slot}:00+07:00`);
const security={random:()=>randomUUID().replaceAll('-',''),hash:(value,salt)=>createHash('sha256').update(value+salt).digest('hex'),equal:(a,b)=>a===b};
function setup(demo=true) {
  let state=initial(security,{demo,now:ts});
  const request=(path,{method='GET',body,token,now=ts,query,sync,config}={})=>{
    const result=serverRequest(state,{path,method,body,token,now,query,sync,ip:'127.0.0.1'},security,{demo,...config});
    assert.notEqual(result.status,500,result.error);
    if(result.data)state=result.data;
    return result;
  };
  const login=(username='admin',password='MaisonDemo2026',now=ts)=>request('/api/login',{method:'POST',body:{username,password},now}).body.token;
  const token=demo?login('operasional'):null;
  const command=(type,payload={},options={})=>request('/api/action',{method:'POST',body:{type,payload,op:options.op||`cmd-${randomUUID()}`},token:options.token||token,now:options.now||ts,config:options.config});
  const run=(...args)=>{
    const result=command(...args);assert.equal(result.status,200,result.body.error);return result.body.value;
  };
  const view=(who=token)=>request('/api/state',{token:who}).body;
  return {request,login,command,run,view,token,get data(){return state;}};
}
const drink={productId:'product-1',qty:1};
const pizza={productId:'product-3',qty:1};
const pasta={productId:'product-4',qty:1};
const payBy=(method,value)=>[{method,value}];

 test('draft edit conflict, ticket routing, mixed payment and repeat safety',()=>{
  const app=setup(),cashier=app.login('kasir');
  app.run('shift.open',{opening:100000});
  const draft=app.run('order.save',{id:'table-one',table:'7',lines:[drink,pizza,pasta]},{token:cashier});
  const sent=app.run('order.send',{id:draft.id,version:draft.version,table:'7',lines:[drink,pizza,pasta]});
  assert.deepEqual(app.data.tickets.map(job=>job.destination),['pizza','co','co','co','bar']);
  assert.deepEqual(app.data.tickets.map(job=>job.content.filter(line=>/^1x/.test(line)).length),[1,1,3,3,1]);
  const conflict=app.command('order.save',{id:sent.id,version:draft.version,lines:[drink]});
  assert.equal(conflict.status,409);
  const parts=[{method:'Tunai',value:32000},{method:'QRIS',value:100000}];
  const pay={id:sent.id,version:sent.version,payments:parts};
  const op={op:'test-pay-deduplicate',token:cashier};
  const first=app.run('order.pay',pay,op);
  assert.equal(first.status,'paid');assert.equal(app.command('order.pay',pay,op).body.duplicate,true);
  assert.equal(app.data.products[0].stock,39);assert.equal(app.data.stock.length,3);
  assert.equal(app.data.tickets.filter(job=>job.destination==='cashier').length,1);
  const next=app.run('shift.close',{id:app.view().shifts[0].id,ledgerCount:app.view().shifts[0].ledgerCount,actual:131000});
  assert.equal(next.expected,132000);assert.equal(next.difference,-1000);assert.equal(next.totals.QRIS,100000);
});

test('additional and cancelled items reach only their stations plus CO checks',()=>{
  const app=setup();app.run('shift.open',{opening:0});
  const one=app.run('order.send',{id:'table-two',table:'8',lines:[drink,pizza,pasta]});
  const updated=app.run('order.send',{id:one.id,version:one.version,table:'8',lines:[{...drink,qty:2},pasta]});
  const tickets=app.data.tickets.slice(0,6);
  assert.equal(tickets.filter(job=>job.title.startsWith('Tambahan')).length,3);
  assert.equal(tickets.filter(job=>job.title.startsWith('Pembatalan Item')).length,3);
  assert.ok(!tickets.some(job=>job.title.endsWith('Kitchen')));
  const cancelled=app.run('order.cancel',{id:updated.id,version:updated.version,reason:'Pesanan salah meja'});
  assert.equal(cancelled.status,'cancelled');assert.match(app.data.notices[0].text,/salah meja/);
});

test('DP, refund and shared drawer across separate sessions',()=>{
  const app=setup();const cashier=app.login('kasir');
  app.run('shift.open',{opening:200000});
  const booking=app.run('booking.create',{customer:'Tamu',phone:'081234567890',date:'2026-12-29',lines:[pasta],deposit:20000,method:'Tunai'},{token:cashier});
  const firstShift=app.run('shift.close',{id:app.view().shifts[0].id,ledgerCount:app.view().shifts[0].ledgerCount,actual:220000});
  assert.equal(firstShift.expected,220000);
  app.run('shift.open',{opening:50000});
  const order=app.run('booking.order',{id:booking.id});
  const sent=app.run('order.send',{id:order.id,version:order.version,lines:order.lines});
  const sale=app.run('order.pay',{id:sent.id,version:sent.version,payments:payBy('Debit',25000)});
  assert.equal(sale.dp,20000);assert.equal(app.view().shifts.at(-1).expected,50000);
  app.run('order.refund',{id:sale.id,version:sale.version,restock:true,reason:'Pengembalian pelanggan'},{token:cashier});
  assert.equal(app.view().shifts.at(-1).expected,30000);assert.equal(app.view().shifts.at(-1).totals.Debit,0);
  assert.equal(app.data.products.find(product=>product.id===pasta.productId).stock,20);
  const customer=app.request('/api/customer',{query:{phone:'081234567890'},token:cashier}).body;
  assert.equal(customer.visits,0);
  const report=app.request('/api/report',{token:app.token,query:{from:'2026-12-29',to:'2026-12-29'}}).body;
  assert.equal(report.net,0);assert.equal(report.products[0].returned,1);
});

test('refund DP 100%, rejects repeat, closes linked draft',()=>{
  const app=setup();app.run('shift.open',{opening:0});
  const booking=app.run('booking.create',{date:'2026-12-29',customer:'Tamu',phone:'081234567891',deposit:10000,method:'Tunai',lines:[pasta]});
  const order=app.run('booking.order',{id:booking.id});
  app.run('booking.cancel',{id:booking.id,reason:'Reservasi dibatalkan pelanggan'});
  assert.equal(app.data.orders[0].status,'cancelled');assert.equal(app.view().shifts[0].expected,0);
  assert.equal(app.command('booking.cancel',{id:booking.id,reason:'Ulang'}).status,409);
  assert.equal(app.command('order.pay',{id:order.id,payments:[]}).status,409);
});

test('attendance time bands, photo access and admin approval',()=>{
  assert.equal(dateAt(ts,'Asia/Jakarta'),'2026-12-29');
  assert.equal(scheduledAt('2026-12-29','08:00','Asia/Jakarta'),at('08:00'));
  const schedule=at('08:00');
  const examples=[['07:45','17:00',0],['08:10','17:10',0],['08:19','17:19',0],['08:20','17:20',10000],['08:40','17:40',15000],['09:10','18:10',35000]];
  for(const [arrival,departure,fine] of examples){const result=timing(schedule,at(arrival));assert.equal(result.target,at(departure));assert.equal(result.fine,fine);}
  const app=setup(),crew=app.login('crew','MaisonDemo2026',at('07:45'));
  const photo='data:image/jpeg;base64,AAAA';
  const arrival=app.run('attendance.clock',{direction:'in',photo},{now:at('08:15'),token:crew});
  assert.equal(arrival.target,at('17:15'));
  const leave=app.run('attendance.clock',{direction:'out',photo},{now:at('17:30'),token:crew});
  assert.equal(leave.overtime,15);assert.equal(leave.approved,false);assert.ok(!leave.outPhoto);
  assert.equal(app.request(`/api/attendance/${arrival.id}`,{token:crew}).status,403);
  assert.equal(app.request(`/api/attendance/${arrival.id}`,{token:app.token}).body.outPhoto,photo);
  assert.equal(app.command('attendance.review',{id:arrival.id,approve:true},{token:crew}).status,403);
  assert.equal(app.run('attendance.review',{id:arrival.id,approve:true}).approved,true);
});

test('schedule swap requires peer and admin, preserves audit',()=>{
  const app=setup(),crew=app.login('crew'),peer=app.login('stok');
  app.run('schedule.set',{assignments:[{userId:'stok',date:'2026-12-30',slot:'12:00'},{userId:'crew',date:'2026-12-30',slot:'10:00'}]});
  const swap=app.run('schedule.swap',{targetId:'stok',date:'2026-12-30',targetDate:'2026-12-30',reason:'Keperluan keluarga'},{token:crew});
  assert.equal(app.command('schedule.review',{id:swap.id,approve:true},{token:crew}).status,403);
  app.run('schedule.review',{id:swap.id,approve:true},{token:peer});app.run('schedule.review',{id:swap.id,approve:true});
  assert.equal(app.data.schedule['stok/2026-12-30'].slot,'10:00');assert.equal(app.data.schedule['crew/2026-12-30'].slot,'12:00');
  assert.equal(app.data.audit[0].action,'schedule.review');
  app.run('schedule.set',{assignments:[{userId:'crew',date:'2026-12-31',slot:'08:00'},{userId:'stok',date:'2027-01-01',slot:'13:00'}]});
  const acrossDays=app.run('schedule.swap',{targetId:'stok',date:'2026-12-31',targetDate:'2027-01-01',reason:'Tukar tanggal kerja'},{token:crew});
  app.run('schedule.review',{id:acrossDays.id,approve:true},{token:peer});app.run('schedule.review',{id:acrossDays.id,approve:true});
  assert.equal(app.data.schedule['crew/2026-12-31'].slot,'');assert.equal(app.data.schedule['crew/2027-01-01'].slot,'13:00');
  assert.equal(app.data.schedule['stok/2027-01-01'].slot,'');assert.equal(app.data.schedule['stok/2026-12-31'].slot,'08:00');
});

test('stock failure rolls back earlier changes and queue ownership is enforced',()=>{
  const app=setup(),worker=app.login('stok');app.run('shift.open',{opening:0});
  app.run('stock.move',{id:pizza.productId,value:20,direction:-1,reason:'Stok fisik habis'},{token:worker});
  assert.match(app.data.notices[0].text,/Margherita/);
  assert.equal(app.command('order.send',{id:'table-rejected',lines:[drink,pizza]}).status,409);
  assert.equal(app.data.products[0].stock,40);assert.equal(app.data.orders.length,0);assert.equal(app.data.tickets.length,0);
  app.run('order.send',{id:'table-three',lines:[drink]});
  const target=app.data.tickets[0];
  assert.equal(app.command('ticket.copy',{id:target.id}).status,409);app.run('ticket.claim',{id:target.id,device:'tablet-primary'});
  assert.equal(app.command('ticket.claim',{id:target.id,device:'tablet-secondary'}).status,409);
  assert.equal(app.command('ticket.finish',{id:target.id,device:'tablet-secondary',status:'printed'}).status,409);
  app.run('ticket.finish',{id:target.id,device:'tablet-primary',status:'failed',error:'Printer offline'});
  const copy=app.run('ticket.copy',{id:target.id});assert.equal(copy.status,'queued');assert.match(copy.title,/Salinan/);
});

test('cloud replication keeps centrally recorded attendance and rejects duplicate snapshots',()=>{
  const source=setup(),cloud=setup(false);const sync='maison-test-key-for-replica';
  const config={cloud:true,syncKey:sync};
  const snapshot=()=>source.request('/api/replica',{sync,config:{syncKey:sync,source:'primary-device'}}).body;
  const apply=(body)=>cloud.request('/api/replica',{method:'POST',body,sync,config});
  assert.equal(apply(snapshot()).status,200);
  const admin=cloud.login('operasional');cloud.run('schedule.set',{assignments:[{userId:'crew',date:'2026-12-29',slot:'08:00'}]},{config,token:admin});
  const member=cloud.login('crew');
  cloud.run('attendance.clock',{direction:'in',photo:'data:image/jpeg;base64,AAAA'},{token:member,config});
  source.run('shift.open',{opening:1000});
  source.run('catalog.discount',{name:'Promo dari outlet',type:'amount',value:5000});
  const next=snapshot();assert.equal(apply(next).status,200);assert.equal(apply(next).status,200);
  assert.equal(cloud.data.attendance.length,1);assert.equal(cloud.data.shifts.length,1);
  assert.equal(cloud.data.audit.filter(item=>item.action==='catalog.discount').length,1);
  assert.equal(cloud.data.audit.filter(item=>item.action==='schedule.set').length,1);
  assert.equal(cloud.command('shift.open',{opening:0},{config,token:admin}).status,403);
});

test('single admin can manage accounts and other roles cannot read owner data',()=>{
  const app=setup();
  const cashier=app.login('kasir'), crew=app.login('crew'), stock=app.login('stok');
  assert.equal(app.view().users.length,5);
  for(const token of [cashier,crew,stock]) {
    assert.equal(app.request('/api/report',{token,query:{from:'2026-12-29',to:'2026-12-29'}}).status,403);
    assert.equal(app.view(token).users,undefined);
    assert.equal(app.command('admin.user',{name:'Akun lain'},{token}).status,403);
  }
  assert.ok(Array.isArray(app.view(cashier).orders));
  assert.equal(app.view(crew).orders,undefined);
  assert.ok(Array.isArray(app.view(stock).stock));
  const create={name:'Staf Test',username:'staf.test',password:'contoh-sandi-kuat',roles:['cashier']};
  assert.equal(app.command('admin.user',{...create,roles:['admin']}).status,403);
  assert.equal(app.command('admin.user',{...create,roles:['cashier','crew']}).status,422);
  const user=app.run('admin.user',create);
  assert.deepEqual(user.roles,['cashier']);
  assert.equal(Object.hasOwn(user,'password'),false);
  const employee=app.login('staf.test','contoh-sandi-kuat');
  assert.ok(employee);
  app.run('admin.user',{...create,id:user.id,password:'',active:false});
  assert.equal(app.request('/api/state',{token:employee}).status,401);
  assert.equal(app.data.users.filter(item=>item.roles.includes('admin')).length,1);
});

test('owner has full read access and operational admin can make outlet changes',()=>{
  const app=setup(),owner=app.login('admin'),operations=app.login('operasional'),crew=app.login('crew','MaisonDemo2026',at('07:45'));
  assert.deepEqual(app.view(operations).user.roles,['operations']);
  assert.equal(app.view(operations).users.length,5);
  assert.equal(app.view(owner).users.length,5);
  for(const type of ['shift.open','order.save','stock.move','catalog.product','catalog.discount','admin.user','schedule.set','attendance.review','ticket.copy']) {
    const result=app.command(type,{}, {token:owner});assert.equal(result.status,403);assert.match(result.body.error,/hanya dapat melihat/);
  }
  assert.equal(app.command('admin.user',{id:'admin',name:'Staf',username:'admin',roles:['crew']},{token:operations}).status,403);
  assert.equal(app.request('/api/report',{token:owner,query:{from:'2026-12-29',to:'2026-12-29'}}).status,200);
  const shift=app.run('shift.open',{opening:100000},{token:operations});
  assert.equal(shift.opening,100000);
  app.run('stock.move',{id:pasta.productId,value:3,direction:1,reason:'Persiapan outlet'},{token:operations});
  app.run('catalog.product',{id:pasta.productId,name:'Aglio e Olio',category:'Pasta',route:'kitchen',price:47000,minimum:5,track:true,active:true},{token:operations});
  app.run('catalog.discount',{name:'Promo sore',type:'percent',value:10,active:true},{token:operations});
  app.run('schedule.set',{assignments:[{userId:'crew',date:'2026-12-29',slot:'08:00'}]},{token:operations});
  const photo='data:image/jpeg;base64,AAAA';
  app.run('attendance.clock',{direction:'in',photo},{now:at('08:00'),token:crew});
  const entry=app.run('attendance.clock',{direction:'out',photo},{now:at('17:30'),token:crew});
  assert.equal(app.view(operations).attendance.find(item=>item.id===entry.id).inPhoto,undefined);
  for(const token of [owner,operations])assert.equal(app.request(`/api/attendance/${entry.id}`,{token}).body.inPhoto,photo);
  assert.equal(app.command('attendance.review',{id:entry.id,approve:true},{token:owner}).status,403);
  const correction={id:entry.id,slot:'08:00',checkIn:at('08:00'),checkOut:at('17:20'),reason:'Perbaiki jam pulang'};
  assert.equal(app.run('attendance.review',correction,{token:operations}).overtime,20);
  assert.equal(app.run('attendance.review',{id:entry.id,approve:true},{token:operations}).approved,true);
  assert.ok(app.view(owner).audit.some(item=>item.action==='catalog.product'&&item.userId==='operasional'));
  assert.ok(app.view(owner).audit.some(item=>item.action==='attendance.review'&&item.userId==='operasional'));
});

test('older demos gain the operations account without replacing existing outlet records',()=>{
  const old=initial(security,{demo:true,now:ts});
  old.users=old.users.filter(user=>user.id!=='operasional');
  old.users.find(user=>user.id==='admin').name='Admin Maison';
  const order={id:'old-order',status:'draft'};old.orders.push(order);
  const admin=old.users.find(user=>user.id==='admin'),password=admin.password;
  assert.equal(addOperationsDemoAccount(old,security),true);
  assert.equal(admin.name,'Owner Maison');assert.equal(admin.password,password);
  assert.equal(old.orders[0],order);assert.equal(old.users.length,5);
  assert.equal(addOperationsDemoAccount(old,security),false);
  const actual=initial(security,{password:'SandiOutletUnik2026'});
  assert.deepEqual(actual.users.map(user=>user.roles),[['admin']]);
});

test('previously mixed cashier sessions are restricted to cashier and owners can read older records',()=>{
  const app=setup(),owner=app.login('admin'),cashier=app.login('kasir');
  const prior=Date.parse('2026-12-10T10:00:00+07:00');
  app.data.users.find(user=>user.id==='kasir').roles.push('crew','stock');
  assert.deepEqual(app.view(cashier).user.roles,['cashier']);
  assert.equal(app.command('attendance.clock',{direction:'in',photo:'data:image/jpeg;base64,AAAA'},{token:cashier}).status,403);
  assert.equal(app.command('stock.move',{id:pasta.productId,value:1,direction:1,reason:'Salah akses'},{token:cashier}).status,403);
  app.run('shift.open',{opening:0},{now:prior});
  const order=app.run('order.send',{id:'old-archive',lines:[drink]},{now:prior});
  app.run('order.pay',{id:order.id,version:order.version,payments:payBy('Tunai',18000)},{now:prior});
  assert.equal(app.view(owner).orders.length,0);
  const query={kind:'orders',from:'2026-12-01',to:'2026-12-20'};
  const archive=app.request('/api/records',{token:owner,query});
  assert.equal(archive.body.rows[0].id,order.id);assert.equal(archive.body.total,1);
  assert.equal(app.request('/api/records',{token:cashier,query}).status,403);
});

test('tablet setup activates distinct owner and operations accounts',()=>{
  const app=setup(false),config={allowSetup:true};
  const attempt=(body)=>app.request('/api/setup',{method:'POST',body,config});
  assert.equal(attempt({password:'outlet-secret-one',operationsPassword:'outlet-secret-one'}).status,422);
  assert.equal(attempt({password:'outlet-secret-one',operationsPassword:'outlet-secret-two'}).status,200);
  const owner=app.login('admin','outlet-secret-one'),operations=app.login('operasional','outlet-secret-two');
  assert.ok(owner&&operations);
  assert.equal(app.command('shift.open',{opening:0},{token:owner}).status,403);
  assert.equal(app.command('shift.open',{opening:0},{token:operations}).status,200);
  assert.equal(attempt({password:'outlet-secret-one',operationsPassword:'outlet-secret-three'}).status,403);
  const recovery=app.request('/api/setup-operations',{method:'POST',body:{password:'new-change-secret'},token:owner,config});
  assert.equal(recovery.status,403);
});

test('last stock is held by the first sent order until paid or cancelled',()=>{
  const app=setup(),cashier=app.login('kasir');app.run('shift.open',{opening:0});
  app.run('stock.move',{id:drink.productId,value:39,direction:-1,reason:'Stock opname'});
  const draft=app.run('order.save',{id:'first-last-drink',lines:[drink]},{token:cashier});
  const item=()=>app.view(cashier).products.find(product=>product.id===drink.productId);
  assert.equal(item().available,1);
  const first=app.run('order.send',{id:draft.id,version:draft.version,lines:[drink]},{token:cashier});
  assert.equal(item().stock,1);assert.equal(item().reserved,1);assert.equal(item().available,0);
  assert.equal(app.command('order.send',{id:'second-last-drink',lines:[drink]}).status,409);
  assert.equal(app.command('stock.move',{id:drink.productId,value:1,direction:-1,reason:'Koreksi'}).status,409);
  assert.equal(app.command('catalog.product',{id:drink.productId,name:'Es Teh',category:'Minuman',route:'bar',price:18000,minimum:5,track:false,active:true}).status,409);
  assert.equal(app.data.orders.length,1);
  app.run('order.cancel',{id:first.id,version:first.version,reason:'Tamu tidak jadi memesan'},{token:cashier});
  assert.equal(item().available,1);
  const second=app.run('order.send',{id:'second-last-drink',lines:[drink]});
  app.run('order.pay',{id:second.id,version:second.version,payments:payBy('Tunai',18000)});
  assert.equal(item().available,0);assert.equal(item().reserved,0);assert.equal(item().stock,0);
});

test('close rejects a count taken before a concurrent expense and is safe to retry',()=>{
  const app=setup(),cashier=app.login('kasir');
  const shift=app.run('shift.open',{opening:100000},{token:cashier});
  const snapshot=app.view(cashier).shifts[0];
  app.run('shift.expense',{value:12000,reason:'Pengeluaran galon'});
  const stale=app.command('shift.close',{id:shift.id,ledgerCount:snapshot.ledgerCount,actual:100000},{token:cashier});
  assert.equal(stale.status,409);assert.match(stale.body.error,/Buka ulang layar/);assert.equal(app.data.shifts[0].status,'open');
  const live=app.view(cashier).shifts[0],options={token:cashier,op:'recount-close-op'};
  const input={id:shift.id,ledgerCount:live.ledgerCount,actual:88000};
  const closed=app.run('shift.close',input,options);
  assert.equal(closed.difference,0);assert.equal(closed.expected,88000);
  assert.equal(app.command('shift.close',input,options).body.duplicate,true);
  assert.equal(app.data.tickets.filter(job=>job.title==='Tutup Kasir').length,1);
});

test('cashier reports and closing receipts use the opener account, including older sessions with proof',()=>{
  const app=setup(),first=app.login('kasir'),owner=app.login('admin');
  app.run('admin.user',{username:'kasir.dua',name:'Nadia',password:'demo-sandi-kasir-dua',roles:['cashier']});
  const second=app.login('kasir.dua','demo-sandi-kasir-dua');
  const shift=app.run('shift.open',{opening:100000},{token:first,op:'legacy-opening'});
  app.run('shift.expense',{value:12000,reason:'Galon · pembelian uji'},{token:second});
  app.run('shift.close',{id:shift.id,ledgerCount:1,actual:88000},{token:second});
  const receipt=app.data.tickets.find(job=>job.title==='Tutup Kasir');
  delete app.data.shifts[0].openedById;
  delete receipt.shiftId;
  const list=(token)=>app.request('/api/cash-sessions',{token}).body;
  const detail=(token,id=shift.id)=>app.request('/api/cash-sessions',{token,query:{id}});
  assert.deepEqual(list(first).rows.map(row=>row.id),[shift.id]);
  assert.deepEqual(list(second).rows,[]);
  assert.equal(detail(second).status,404);
  assert.equal(detail(undefined).status,401);
  assert.equal(detail(owner).status,403);
  assert.equal(detail(app.login('crew')).status,403);
  const report=detail(first).body;
  assert.deepEqual([report.opening,report.expense,report.expected,report.actual,report.difference],[100000,12000,88000,88000,0]);
  assert.deepEqual(report.expenses.map(entry=>[entry.note,entry.value,entry.ts]),[['Galon · pembelian uji',-12000,ts]]);
  assert.equal(app.view(second).shifts.some(item=>item.id===shift.id),false);
  assert.equal(app.view(second).tickets.some(job=>job.id===receipt.id),false);
  assert.equal(app.command('ticket.claim',{id:receipt.id,device:'other-device'},{token:second}).status,404);
  assert.equal(app.view(owner).tickets.some(job=>job.id===receipt.id),true);
  app.run('ticket.claim',{id:receipt.id,device:'owner-device'},{token:first});
  delete app.data.operations['legacy-opening'];
  assert.equal(detail(first).status,200);
  app.data.shifts.push({id:'shift-legacy',by:'Nadia',opening:0,actual:0,status:'closed',created:ts,closed:ts});
  assert.equal(detail(first,'shift-legacy').status,404);
  assert.equal(detail(second,'shift-legacy').status,404);
});

test('pending tickets survive high volume and a questioned print can be resolved once',()=>{
  const app=setup();app.run('shift.open',{opening:0});
  app.run('order.send',{id:'large-fifo-order',lines:[drink]});
  const target=app.data.tickets.at(-1);
  for(let i=0;i<180;i++)app.data.tickets.unshift({id:`completed-ticket-${i}`,destination:'cashier',title:'Nota',content:[],status:'printed',ts:ts+i});
  assert.ok(app.view().tickets.some(job=>job.id===target.id));
  app.run('ticket.claim',{id:target.id,device:'primary-tablet'});
  assert.equal(app.command('ticket.review',{id:target.id}).status,409);
  app.run('ticket.finish',{id:target.id,device:'primary-tablet',status:'unknown'});
  app.run('ticket.review',{id:target.id});
  assert.equal(app.data.tickets.find(job=>job.id===target.id).status,'printed');
  const copy=app.run('ticket.copy',{id:target.id});assert.equal(copy.originalId,target.id);
  assert.equal(app.command('ticket.copy',{id:target.id}).status,409);
  assert.equal(app.command('ticket.copy',{id:copy.id}).status,409);
});

test('a refund restores only products that were tracked at the original sale',()=>{
  const app=setup();app.run('shift.open',{opening:0});
  const find=(id)=>app.data.products.find(product=>product.id===id);
  app.run('catalog.product',{...find(drink.productId),track:false});
  const order=app.run('order.send',{id:'historical-stock-tracking',lines:[drink,pasta]});
  const paid=app.run('order.pay',{id:order.id,version:order.version,payments:payBy('Tunai',63000)});
  assert.deepEqual(paid.stockTaken,[{id:pasta.productId,qty:1}]);
  app.run('catalog.product',{...find(drink.productId),track:true});
  app.run('catalog.product',{...find(pasta.productId),track:false});
  app.run('order.refund',{id:paid.id,version:paid.version,reason:'Kembalikan stok fisik',restock:true});
  assert.equal(find(drink.productId).stock,40);
  assert.equal(find(pasta.productId).stock,20);
});

test('invalid dates, item shapes and tender shapes return validation errors',()=>{
  const app=setup();app.run('shift.open',{opening:0});
  assert.equal(app.command('schedule.set',{assignments:[{userId:'crew',date:'2026-02-30',slot:'08:00'}]}).status,422);
  assert.equal(app.command('schedule.set',{assignments:[null]}).status,422);
  assert.equal(app.command('order.save',{id:'invalid-menu-lines',lines:[null]}).status,422);
  const sent=app.run('order.send',{id:'correct-menu-line',lines:[drink]});
  assert.equal(app.command('order.pay',{id:sent.id,version:sent.version,payments:[null]}).status,422);
  assert.equal(app.data.orders[0].status,'sent');
});
