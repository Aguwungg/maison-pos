'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {dateAt}=require('../web/engine.js');

const {serve}=require('./support/server.cjs');

test('operations setup → split sale → cash close → owner report survives server restart',async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),'maison-workflow-'));
  let server;
  try {
    const database=path.join(folder,'workflow.sqlite');server=await serve(database);
    async function request(route,{token,body,status=200}={}){
      const response=await fetch(`${server.address}${route}`,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(6000)});
      const value=await response.json();assert.equal(response.status,status,`${route} ${value.error||''}`);return value;
    }
    const login=(username,password='MaisonDemo2026')=>request('/api/login',{body:{username,password}});
    const action=(token,type,payload,status=200,op=randomUUID())=>request('/api/action',{token,body:{type,payload,op},status});
    const ops=(await login('operasional')).token;
    const owner=(await login('admin')).token;
    const staffPassword='WorkflowPass-Test42';
    const cashierAccount=(await action(ops,'admin.user',{name:'Kasir Uji',username:'kasir.uji',roles:['cashier'],password:staffPassword})).value;
    const product=(await action(ops,'catalog.product',{name:'Kopi Uji Kelola',price:30000,minimum:3,track:true,category:'Minuman',route:'bar',sku:'QA-COFFEE',unit:'gelas'})).value;
    await action(ops,'stock.move',{id:product.id,value:8,direction:1,reason:'Stok masuk untuk uji alur'});
    const discount=(await action(ops,'catalog.discount',{name:'Promo Uji Rp5.000',type:'amount',value:5000})).value;
    const cashier=(await login('kasir.uji',staffPassword)).token;
    const checkout=await request('/api/state',{token:cashier});
    assert.deepEqual(checkout.user.roles,['cashier']);assert.equal(checkout.user.id,cashierAccount.id);
    assert.ok(checkout.products.some(item=>item.id===product.id&&item.stock===8));
    assert.equal(checkout.users,undefined);assert.equal(checkout.stock,undefined);assert.deepEqual(checkout.attendance,[]);
    await action(cashier,'catalog.discount',{name:'Tidak sah',type:'amount',value:1000},403);
    const shift=(await action(cashier,'shift.open',{opening:300000})).value;
    const orderId='qa-order-full-flow',lines=[{productId:product.id,qty:2}];
    const draft=(await action(cashier,'order.save',{id:orderId,lines,table:'Uji 7',discountId:discount.id})).value;
    const sent=(await action(cashier,'order.send',{id:orderId,version:draft.version,lines,table:'Uji 7',discountId:discount.id})).value;
    assert.equal(sent.total,55000);
    const held=(await request('/api/state',{token:ops})).products.find(item=>item.id===product.id);
    assert.deepEqual([held.stock,held.available,held.reserved],[8,6,2]);
    const payment={id:orderId,version:sent.version,payments:[{method:'Tunai',value:20000},{method:'QRIS',value:35000}]};
    const payId='qa-payment-stable-id';
    await action(cashier,'order.pay',payment,200,payId);
    assert.equal((await action(cashier,'order.pay',payment,200,payId)).duplicate,true);
    const before=(await request('/api/state',{token:cashier})).shifts.find(item=>item.id===shift.id);
    await action(cashier,'shift.expense',{value:12000,reason:'Galon dari laci'});
    await action(cashier,'shift.close',{id:shift.id,ledgerCount:before.ledgerCount,actual:320000},409);
    const after=(await request('/api/state',{token:cashier})).shifts.find(item=>item.id===shift.id);
    const closed=(await action(cashier,'shift.close',{id:shift.id,ledgerCount:after.ledgerCount,actual:308000})).value;
    assert.deepEqual([closed.expected,closed.actual,closed.difference],[308000,308000,0]);
    await server.stop();server=await serve(database);
    const cashHistory=await request('/api/cash-sessions',{token:cashier});
    assert.deepEqual(cashHistory.rows.map(item=>item.id),[shift.id]);
    assert.equal(cashHistory.rows[0].expenses,undefined);
    const detailRoute=`/api/cash-sessions?${new URLSearchParams({id:shift.id})}`;
    assert.deepEqual((await request(detailRoute,{token:cashier})).expenses.map(item=>[item.note,item.value]),[['Galon dari laci',-12000]]);
    const otherCashier=(await login('kasir')).token;
    assert.deepEqual((await request('/api/cash-sessions',{token:otherCashier})).rows,[]);
    await request(detailRoute,{token:otherCashier,status:404});
    const day=dateAt(closed.closed,'Asia/Jakarta'),range=new URLSearchParams({from:day,to:day});
    const viewed=await request(`/api/report?${range}`,{token:owner});
    assert.deepEqual([viewed.sales,viewed.refunds,viewed.net,viewed.count],[55000,0,55000,1]);
    assert.deepEqual(viewed.products.find(item=>item.id===product.id),{id:product.id,name:'Kopi Uji Kelola',qty:2,returned:0,total:55000});
    const row=viewed.shifts.find(item=>item.id===shift.id);
    assert.deepEqual(row.totals,{Tunai:20000,QRIS:35000,Debit:0});
    assert.equal(row.expense,12000);assert.equal(row.difference,0);
    const ownerState=await request('/api/state',{token:owner});
    assert.equal(ownerState.products.find(item=>item.id===product.id).stock,6);
    assert.equal(ownerState.tickets.filter(job=>job.title==='Nota Pelanggan').length,1);
    assert.equal(ownerState.tickets.filter(job=>job.title==='Tutup Kasir').length,1);
    await request(`/api/report?${range}`,{token:cashier,status:403});
    await action(owner,'shift.open',{opening:0},403);
    await action(owner,'catalog.product',{...product,name:'Tidak boleh diubah'},403);
  }finally{
    if(server)await server.stop();
    await rm(folder,{recursive:true,force:true});
  }
});
