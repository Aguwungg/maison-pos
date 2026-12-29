/* Shared transaction engine for the Android register and the Node server. */
(() => {
  'use strict';
  const roles = ['admin', 'operations', 'cashier', 'stock', 'crew'];
  const methods = ['Tunai', 'QRIS', 'Debit'];
  const slots = ['08:00', '10:00', '12:00', '13:00'];
  const routes = ['bar', 'kitchen', 'pizza', 'none'];
  const shiftLength = 9 * 3600000;
  const dayPattern = /^\d{4}-\d\d-\d\d$/;
  function validDay(value) {
    if(typeof value!=='string'||!dayPattern.test(value))return false;
    const date=new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
  }
  const refPattern = /^[a-zA-Z0-9_-]{4,100}$/;
  const clean = (value, max = 100) => String(value ?? '').trim().slice(0, max);
  const formatMoney = (amount) => `Rp${Number(amount).toLocaleString('id-ID')}`;
  function fail(status, message) { throw Object.assign(new Error(message), {status}); }
  function assert(condition, message, status = 422) { if (!condition) fail(status, message); }
  function amount(value, max = 1000000000) {
    assert(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max, 'Nilai harus berupa angka bulat yang valid.');
    return value;
  }
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const copy = (value) => JSON.parse(JSON.stringify(value));
  function dateAt(time, zone) {
    return new Intl.DateTimeFormat('en-CA', {timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit'}).format(time);
  }
  function scheduledAt(date, slot, zone) {
    const initial = Date.parse(`${date}T${slot}:00Z`);
    const parts = new Intl.DateTimeFormat('en-GB', {timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(initial);
    const p = Object.fromEntries(parts.map(({type,value}) => [type,value]));
    return initial - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - initial);
  }
  function timing(scheduled, checkIn, checkOut) {
    const delay = Math.max(0, Math.floor((checkIn - scheduled) / 60000));
    const target = Math.max(checkIn, scheduled) + shiftLength;
    const fine = delay >= 70 ? 35000 : delay >= 40 ? 15000 : delay >= 20 ? 10000 : 0;
    return {delay, late:delay > 10, target, fine, overtime:checkOut ? Math.max(0, Math.floor((checkOut-target)/60000)) : 0};
  }
  const sample = [
    ['Es Teh Maison','Minuman',18000,'bar','tea',40], ['Kopi Susu Maison','Minuman',28000,'bar','coffee',30],
    ['Margherita','Pizza',69000,'pizza','pizza',20], ['Aglio e Olio','Pasta',45000,'kitchen','pasta',20],
    ['Pepperoni','Pizza',82000,'pizza','pizza',20], ['Chocolate Gelato','Dessert',26000,'kitchen','dessert',18],
    ['Lemon Tea','Minuman',24000,'bar','tea',24], ['Caesar Salad','Makanan',42000,'kitchen','salad',16],
    ['Carbonara','Pasta',54000,'kitchen','pasta',18], ['Cappuccino','Minuman',30000,'bar','coffee',30],
    ['Tiramisu','Dessert',35000,'kitchen','dessert',10], ['Mushroom Pizza','Pizza',76000,'pizza','pizza',20],
  ];
  function account(platform, username, name, password, permissions) {
    const salt=platform.random();
    return {id:username,username,name,salt,password:platform.hash(password,salt),roles:permissions,active:true};
  }
  function addOperationsAccount(data,platform,password) {
    if(data.users.some(user=>user.roles.includes('operations')))return false;
    const inUse=(name)=>data.users.some(user=>user.username===name||user.id===name);
    let username='operasional';
    for(let i=2;inUse(username);i++)username=`operasional${i}`;
    data.users.push(account(platform,username,'Admin Operasional Maison',password,['operations']));
    data.revision++;
    return username;
  }
  function addOperationsDemoAccount(data,platform) {
    const added=addOperationsAccount(data,platform,'MaisonDemo2026');
    const owner=data.users.find(user=>user.id==='admin'&&user.name==='Admin Maison'&&user.roles.includes('admin'));
    if(owner){owner.name='Owner Maison';if(!added)data.revision++;}
    return Boolean(added||owner);
  }
  function initial(platform, config = {}) {
    const data = {
      revision:0, sequences:{order:0,shift:0}, settings:{name:'Maison', timezone:'Asia/Jakarta', currency:'IDR', reminderLead:15},
      users:[], sessions:{}, failures:{}, operations:{}, products:[], discounts:[], orders:[], reservations:[], shifts:[],
      ledger:[], stock:[], tickets:[], notices:[], schedule:{}, attendance:[], swaps:[], audit:[],
    };
    if (config.demo) {
      data.users=[['admin','Owner Maison',['admin']],['operasional','Admin Operasional Maison',['operations']],['kasir','Nadia',['cashier']],['crew','Raka',['crew']],['stok','Dewi',['stock','crew']]].map(([username,name,permissions])=>account(platform,username,name,'MaisonDemo2026',permissions));
      data.products = sample.map(([name,category,price,route,icon,stock], i) => ({id:`product-${i+1}`, name,category,price,route,icon,stock,minimum:5,track:true,active:true,sku:`M-${100+i+1}`,unit:'porsi',variants:[]}));
      data.discounts = [{id:'promo-maison',name:'Diskon 10%',type:'percent',value:10,active:true}];
      const day = dateAt(config.now || Date.now(), data.settings.timezone);
      for (const member of data.users.filter((entry)=>entry.roles.includes('crew'))) data.schedule[`${member.id}/${day}`] = {userId:member.id,date:day,slot:'08:00'};
    } else if (config.password) {
      data.users.push(account(platform,'admin','Owner Maison',config.password,['admin']));
      if(config.operationsPassword)addOperationsAccount(data,platform,config.operationsPassword);
    }
    return data;
  }
  function info(data, now, demo) {
    return {outlet:data.settings.name, timezone:data.settings.timezone, date:dateAt(now,data.settings.timezone), setup:data.users.length===0, demo:Boolean(demo), serverTime:now};
  }
  function effectiveRoles(user) {
    const exclusive=['admin','operations','cashier'].find(role=>user.roles.includes(role));
    return exclusive?[exclusive]:user.roles;
  }
  function publicUser(user) { return {id:user.id, name:user.name, username:user.username, roles:effectiveRoles(user), active:user.active}; }
  const owner=(user)=>effectiveRoles(user).includes('admin');
  const can=(user,...required)=>!owner(user)&&(effectiveRoles(user).includes('operations')||required.some(role=>effectiveRoles(user).includes(role)));
  const read=(user,...required)=>owner(user)||can(user,...required);
  const isCrew=(user)=>effectiveRoles(user).includes('crew');
  function notify(data, type, text, ts, userId) {
    data.notices.unshift({id:`note-${data.revision+1}-${data.notices.length+1}`,type,text,ts,userId});
  }
  function audit(data,user,action,reason,ts,details) {
    data.audit.unshift({user:user.name,userId:user.id,action,reason,ts,details});
  }
  const lookup = (items,id,label) => {
    const item = items.find((entry)=>entry.id===id);
    assert(item,`${label} tidak ditemukan.`,404);
    return item;
  };
  const openShift = (data) => {
    const shift=data.shifts.find(entry=>entry.status==='open');
    assert(shift,'Buka laci kasir terlebih dahulu.',409);
    return shift;
  };
  function legacyShiftOwners(data) {
    const owners=new Map();
    if(data.shifts.some(shift=>!shift.openedById)) {
      for(const op of Object.values(data.operations)) {
        if(op.type==='shift.open'&&op.result?.value?.id)owners.set(op.result.value.id,op.userId);
      }
    }
    return owners;
  }
  const ownsShift=(shift,user,legacyOwners)=>(shift.openedById||legacyOwners.get(shift.id))===user.id;
  function canReadTicket(data,user,job,legacyOwners) {
    if(read(user)||(!job.shiftId&&!/^(Salinan · )?Tutup Kasir$/.test(job.title)))return true;
    const shiftId=job.shiftId||job.content?.[0]?.match(/^Sesi (shift-\d+)$/)?.[1];
    const shift=data.shifts.find(entry=>entry.id===shiftId);
    return Boolean(shift&&ownsShift(shift,user,legacyOwners));
  }
  function printJob(data,user,id) {
    const job=lookup(data.tickets,id,'Cetakan');
    assert(canReadTicket(data,user,job,legacyShiftOwners(data)),'Cetakan tidak ditemukan.',404);
    return job;
  }
  function addLedger(data,shift,kind,method,value,ts,user,ref,note) {
    if (value) data.ledger.push({shiftId:shift.id,kind,method,value,ts,user:user.name,ref,note});
  }
  function cashSummary(data,shift) {
    const entries = data.ledger.filter(entry=>entry.shiftId===shift.id);
    const totals = Object.fromEntries(methods.map(method=>[method,sum(entries.filter(entry=>entry.method===method && ['sale','deposit','refund'].includes(entry.kind)).map(entry=>entry.value))]));
    const expenses = entries.filter(entry=>entry.kind==='expense');
    const expense = -sum(expenses.map(entry=>entry.value));
    const cashIn = sum(entries.filter(entry=>entry.method==='Tunai' && entry.value>0).map(entry=>entry.value));
    const cashRefund = -sum(entries.filter(entry=>entry.method==='Tunai' && entry.kind==='refund').map(entry=>entry.value));
    const expected = shift.opening + totals.Tunai - expense;
    return {...shift, totals, expenses, expense, cashIn, cashRefund, expected, ledgerCount:entries.length, difference:shift.actual===undefined ? null : shift.actual-expected};
  }
  function payments(input,total) {
    assert(Array.isArray(input) && input.length<=3, 'Rincian pembayaran tidak valid.');
    const list=input.map(part=>{assert(part&&methods.includes(part.method),'Metode pembayaran tidak dikenal.');return {method:part.method,value:amount(part.value)};});
    assert(new Set(list.map(p=>p.method)).size===list.length, 'Metode pembayaran tercatat dua kali.');
    assert(sum(list.map(p=>p.value))===total, `Jumlah pembayaran harus ${formatMoney(total)}.`);
    return list.filter(p=>p.value>0);
  }
  function phone(value) { return clean(value,40).replace(/\D/g,'').replace(/^62/,'0'); }
  const lineIdentity = (line) => JSON.stringify([line.productId,line.variant,line.note]);
  function lines(data,input,previous=[]) {
    assert(Array.isArray(input) && input.length<=80,'Item pesanan tidak valid.');
    const result=input.map((raw)=>{
      assert(raw&&typeof raw==='object','Item pesanan tidak valid.');
      const qty=amount(raw.qty,999);
      assert(qty>0,'Jumlah item harus lebih dari nol.');
      const product=lookup(data.products, raw.productId, 'Produk');
      const note=clean(raw.note,150), variant=clean(raw.variant,50);
      const existing=previous.find(line=>lineIdentity(line)===lineIdentity({productId:product.id,variant,note}));
      if (existing) return {...existing,qty};
      assert(product.active,'Produk sudah nonaktif.');
      const option=product.variants.find(value=>value.name===variant);
      assert(!variant || option,'Varian produk sudah berubah.');
      return {productId:product.id,name:product.name,variant,note,qty,price:option?.price??product.price,route:product.route};
    });
    assert(new Set(result.map(lineIdentity)).size===result.length,'Gabungkan item yang sama sebelum menyimpan.');
    return result;
  }
  function shoppingTotal(data,list,discountId,previous) {
    const subtotal=sum(list.map(line=>line.qty*line.price));
    const discount=discountId ? (previous?.discount?.id===discountId ? previous.discount : lookup(data.discounts,discountId,'Diskon')) : null;
    assert(!discount || discount.active || previous?.discount?.id===discountId,'Diskon sudah tidak aktif.');
    const cut=discount ? Math.min(subtotal,discount.type==='percent' ? Math.floor(subtotal*discount.value/100) : discount.value) : 0;
    return {subtotal,cut,total:subtotal-cut,discount};
  }
  function saveOrder(data,user,body,ts,reservation) {
    const existing = data.orders.find(entry=>entry.id===body.id);
    assert(refPattern.test(body.id||''),'ID pesanan tidak valid.');
    if(existing) {
      assert(existing.status==='draft' || existing.status==='sent','Pesanan sudah selesai.',409);
      assert(existing.version===body.version,'Pesanan sudah diperbarui di perangkat lain. Buka versi terakhir.',409);
      assert(!reservation || existing.reservationId===reservation.id, 'Reservasi sudah terhubung ke pesanan lain.',409);
    }
    const list=lines(data,body.lines||[],existing?.lines);
    const totals=shoppingTotal(data,list,body.discountId,existing);
    const entry={...(existing||{id:body.id,number:++data.sequences.order,created:ts,status:'draft',sentLines:[]}), ...totals,
      lines:list, table:clean(body.table,35)||'Takeaway', customer:clean(body.customer), phone:phone(body.phone),
      reservationId:reservation?.id||existing?.reservationId, version:(existing?.version||0)+1, updated:ts, by:user.name};
    if (existing) Object.assign(existing,entry); else data.orders.push(entry);
    return existing||entry;
  }
  function ticket(data,order,destination,title,content,ts) {
    const entry={id:`ticket-${data.revision+1}-${data.tickets.length+1}`, destination,title,content,orderId:order?.id||'', ts,status:'queued'};
    data.tickets.unshift(entry); return entry;
  }
  function orderHeading(order) { return [`Pesanan #${order.number}`,`Meja: ${order.table}`, order.customer && `Nama: ${order.customer}`].filter(Boolean); }
  function itemText(list,showPrice) {
    return list.flatMap(line=>[
      `${line.qty}x ${line.name}${line.variant ? ` • ${line.variant}` : ''}${showPrice ? `  ${formatMoney(line.qty*line.price)}` : ''}`,
      line.note && `  ${line.note}`,
    ].filter(Boolean));
  }
  function deltaLines(previous,current) {
    const diff=(before,after)=>after.flatMap(line=>{
      const qty=line.qty-(before.find(old=>lineIdentity(old)===lineIdentity(line))?.qty||0);
      return qty>0 ? [{...line,qty}] : [];
    });
    return {added:diff(previous,current),removed:diff(current,previous)};
  }
  function distribute(data,order,values,title,ts) {
    if (!values.length) return;
    const byRoute=(route)=>values.filter(line=>line.route===route);
    const print=(destination,label,list)=>{if(list.length) ticket(data,order,destination,`${title} · ${label}`,[...orderHeading(order),'',...itemText(list,false)],ts);};
    print('bar','Bar',byRoute('bar'));
    print('co','Checker Meja',values);
    print('co','Captain Order',values);
    print('co','Kitchen',byRoute('kitchen'));
    print('pizza','Pizza Maker',byRoute('pizza'));
  }
  function quantityByProduct(lines) {
    const quantities=new Map();
    for(const {productId,qty} of lines)quantities.set(productId,(quantities.get(productId)||0)+qty);
    return quantities;
  }
  function heldStock(data,exceptOrder) {
    const held=new Map();
    for(const order of data.orders) {
      if(order.status!=='sent'||order.id===exceptOrder)continue;
      for(const {productId,qty} of order.sentLines||[])held.set(productId,(held.get(productId)||0)+qty);
    }
    return held;
  }
  function trackedOrderItems(data,order) {
    const held=heldStock(data,order.id),tracked=[];
    for(const [id,qty] of quantityByProduct(order.lines)) {
      const product=lookup(data.products,id,'Produk');
      if(!product.track)continue;
      const available=Math.max(0,product.stock-(held.get(id)||0));
      assert(qty<=available,`Stok ${product.name} yang tersedia ${available}. Perbarui jumlah, atau tambah stok sebelum melanjutkan.`,409);
      tracked.push({product,qty});
    }
    return tracked;
  }
  function sendOrder(data,order,ts) {
    assert(order.lines.length,'Tambahkan item sebelum mengirim pesanan.');
    trackedOrderItems(data,order);
    const {added,removed}=deltaLines(order.sentLines,order.lines);
    distribute(data,order,removed,'Pembatalan Item',ts);
    distribute(data,order,added,order.sentLines.length?'Tambahan':'Pesanan',ts);
    order.sentLines=copy(order.lines);
    order.status='sent';
  }
  function moveStock(data,product,value,reason,ts,user) {
    if (!value) return;
    const before=product.stock;
    assert(product.stock+value>=0,`Stok ${product.name} tidak cukup.`,409);
    product.stock+=value;
    data.stock.unshift({productId:product.id,name:product.name,value,remaining:product.stock,reason,ts,by:user.name});
    if(product.track && before>product.minimum && product.stock<=product.minimum) notify(data,'stock',`Stok ${product.name} tersisa ${product.stock} ${product.unit}.`,ts);
  }
  function restockItems(data,order) {
    if(Array.isArray(order.stockTaken))return order.stockTaken;
    const sold=quantityByProduct(order.lines),recorded=new Map();
    for(const entry of data.stock) {
      if(entry.value<0&&entry.ts===order.closed&&entry.reason===`Penjualan #${order.number}`&&sold.has(entry.productId)) {
        recorded.set(entry.productId,(recorded.get(entry.productId)||0)-entry.value);
      }
    }
    return [...recorded].map(([id,qty])=>({id,qty:Math.min(qty,sold.get(id))}));
  }
  const needsPrintReview=(job,ts)=>['failed','unknown'].includes(job.status)||job.status==='sending'&&ts-job.claimed>30000;
  function pendingPrints(data,user,legacyOwners) {
    const waiting=[],terminal=[];
    for(const job of data.tickets) {
      if(!canReadTicket(data,user,job,legacyOwners))continue;
      if(['queued','sending','failed','unknown'].includes(job.status))waiting.push(job);
      else if(terminal.length<160)terminal.push(job);
    }
    return [...waiting,...terminal];
  }
  function needVersion(order,body) { assert(order.version===body.version,'Pesanan berubah di tablet lain. Buka versi terakhir.',409); }
  function attendanceInfo(entry,data,includePhoto) {
    const {inPhoto,outPhoto,...value}=entry;
    const metrics=timing(scheduledAt(entry.date,entry.slot,data.settings.timezone),entry.checkIn,entry.checkOut);
    return {...value,...metrics,...(includePhoto ? {inPhoto,outPhoto} : {})};
  }
  function stateView(data,user,now,demo) {
    const cashier=read(user,'cashier'),inventory=read(user,'stock'),manager=read(user),supervisor=read(user,'operations'),crew=isCrew(user);
    const ownAttendance=crew||effectiveRoles(user).includes('operations');
    const attendanceAccess=ownAttendance||supervisor;
    const day=dateAt(now,data.settings.timezone);
    const schedule=Object.values(data.schedule).filter(entry=>supervisor || entry.userId===user.id);
    const attendance=data.attendance.filter(entry=>supervisor||entry.userId===user.id).map(entry=>attendanceInfo(entry,data,false));
    const result={...info(data,now,demo),revision:data.revision,user:publicUser(user),settings:data.settings,
      notifications:data.notices.filter(note=>note.userId ? note.userId===user.id : manager).slice(0,150),
      schedule:attendanceAccess?schedule:[], attendance:attendanceAccess?attendance:[], swaps:attendanceAccess?data.swaps.filter(entry=>supervisor||[entry.userId,entry.targetId].includes(user.id)):[],
      staff:attendanceAccess?data.users.filter(entry=>isCrew(entry)||can(entry,'operations')).map(({id,name,active})=>({id,name,active})):[],
      needsOperations:owner(user)&&!data.users.some(entry=>entry.roles.includes('operations')),
    };
    if(ownAttendance) {
      const today=schedule.find(entry=>entry.date===day && entry.userId===user.id && entry.slot);
      const active=attendance.find(entry=>entry.userId===user.id && !entry.checkOut);
      if(today && !active && !attendance.some(entry=>entry.date===day && entry.userId===user.id)) {
        const start=scheduledAt(day,today.slot,data.settings.timezone);
        if(now>=start-data.settings.reminderLead*60000) result.notifications.unshift({id:`arrival-${day}`,type:'attendance',ts:start,text:`Jadwal masuk pukul ${today.slot}. Jangan lupa absen.`});
      }
      if(active && now>=active.target-data.settings.reminderLead*60000) result.notifications.unshift({id:`departure-${active.id}`,type:'attendance',ts:active.target,text:now>=active.target?'Sudah mencapai jam pulang. Absen saat akan pulang.':'Jam pulang sudah dekat.'});
    }
    if(cashier||inventory) {
      const held=heldStock(data);
      result.products=data.products.map(product=>{
        const reserved=product.track?held.get(product.id)||0:0;
        return {...product,reserved,available:Math.max(0,product.stock-reserved)};
      });
    }
    if(inventory) result.stock=data.stock.slice(0,300);
    if(cashier) {
      const legacyOwners=legacyShiftOwners(data);
      Object.assign(result, {
        orders:[...data.orders.filter(entry=>['draft','sent'].includes(entry.status)),...data.orders.filter(entry=>!['draft','sent'].includes(entry.status)&&dateAt(entry.closed||entry.updated,data.settings.timezone)===day).slice(-300)],
        reservations:data.reservations.filter(entry=>entry.status==='booked'||dateAt(entry.closed||entry.created,data.settings.timezone)===day).slice(-250),
        shifts:data.shifts.filter(shift=>manager||shift.status==='open'||ownsShift(shift,user,legacyOwners)).slice(-30).map(shift=>cashSummary(data,shift)),
        tickets:pendingPrints(data,user,legacyOwners),discounts:data.discounts,
      });
    }
    if(manager) Object.assign(result,{users:data.users.map(publicUser),audit:data.audit.slice(0,100)});
    return result;
  }
  function runAction(data,user,type,b,ts,platform) {
    const only=(...permissions)=>assert(can(user,...permissions),'Akses untuk tindakan ini tidak tersedia.',403);
    const reason=()=>{const text=clean(b.reason,220);assert(text.length>=3,'Isi alasan terlebih dahulu.');return text;};
    switch(type) {
      case 'shift.open': {
        only('cashier'); assert(!data.shifts.some(shift=>shift.status==='open'),'Laci sudah dibuka di tablet lain.',409);
        const shift={id:`shift-${++data.sequences.shift}`,opening:amount(b.opening),status:'open',created:ts,by:user.name,openedById:user.id};
        data.shifts.push(shift);return shift;
      }
      case 'shift.expense': {
        only('cashier');const shift=openShift(data), value=amount(b.value), note=reason();
        assert(value>0,'Isi jumlah pengeluaran.');addLedger(data,shift,'expense','Tunai',-value,ts,user,'',note);return {ok:true};
      }
      case 'shift.close': {
        only('cashier'); const shift=openShift(data);
        assert(shift.id===b.id,'Sesi kasir sudah berganti.',409);
        assert(b.ledgerCount===cashSummary(data,shift).ledgerCount,'Ada transaksi atau pengeluaran baru. Buka ulang layar tutup kasir dan cocokkan uang laci.',409);
        shift.actual=amount(b.actual);shift.status='closed';shift.closed=ts;shift.closedBy=user.name;
        const result=cashSummary(data,shift);
        const receipt=ticket(data,null,'cashier','Tutup Kasir',[
          `Sesi ${shift.id}`,`Kasir: ${user.name}`,'',`Modal awal ${formatMoney(shift.opening)}`,
          ...methods.map(method=>`${method} ${formatMoney(result.totals[method])}`),
          `Pengeluaran ${formatMoney(result.expense)}`,...result.expenses.map(expense=>`${expense.note} ${formatMoney(-expense.value)}`),
          `Kas semestinya ${formatMoney(result.expected)}`,`Uang aktual ${formatMoney(result.actual)}`,`Selisih ${formatMoney(result.difference)}`,
        ],ts);
        receipt.shiftId=shift.id;
        return result;
      }
      case 'order.save':
      case 'order.send': {
        only('cashier');const order=saveOrder(data,user,b,ts);
        if(type==='order.send') {openShift(data);sendOrder(data,order,ts);}
        return order;
      }
      case 'order.pay': {
        only('cashier'); const shift=openShift(data),order=lookup(data.orders,b.id,'Pesanan');
        assert(order.status==='sent','Kirim pesanan sebelum menerima pembayaran.',409);needVersion(order,b);
        assert(JSON.stringify(order.sentLines)===JSON.stringify(order.lines),'Kirim perubahan pesanan sebelum menerima pembayaran.',409);
        const reservation=order.reservationId ? lookup(data.reservations,order.reservationId,'Reservasi') : null;
        const dp=reservation?.deposit||0;
        assert(dp<=order.total,'Tagihan lebih kecil dari DP. Sesuaikan pesanan atau batalkan reservasi dengan refund.');
        const parts=payments(b.payments,order.total-dp);
        const tracked=trackedOrderItems(data,order);
        for(const {product,qty} of tracked)moveStock(data,product,-qty,`Penjualan #${order.number}`,ts,user);
        order.stockTaken=tracked.map(({product,qty})=>({id:product.id,qty}));
        for(const {method,value} of parts) addLedger(data,shift,'sale',method,value,ts,user,order.id,`Pesanan #${order.number}`);
        if(reservation) {reservation.status='completed';reservation.closed=ts;reservation.orderId=order.id;}
        Object.assign(order,{status:'paid',closed:ts,shiftId:shift.id,payments:parts,dp,version:order.version+1,updated:ts});
        ticket(data,order,'cashier','Nota Pelanggan',[
          ...orderHeading(order),'',...itemText(order.lines,true),'',`Subtotal ${formatMoney(order.subtotal)}`,
          ...(order.cut ? [`Diskon ${formatMoney(order.cut)}`] : []),`Total ${formatMoney(order.total)}`,
          ...(dp ? [`DP ${formatMoney(dp)}`] : []),...parts.map(part=>`${part.method} ${formatMoney(part.value)}`),'Terima kasih!',
        ],ts);
        return order;
      }
      case 'order.cancel':
      case 'order.refund': {
        only('cashier'); const order=lookup(data.orders,b.id,'Pesanan'),note=reason(); needVersion(order,b);
        if(type==='order.cancel') {
          assert(['draft','sent'].includes(order.status),'Status pesanan tidak bisa dibatalkan.',409);
          distribute(data,order,order.sentLines,'Pesanan Batal',ts);order.status='cancelled';order.closed=ts;
          if(order.reservationId) {const r=lookup(data.reservations,order.reservationId,'Reservasi');delete r.orderId;}
        } else {
          assert(order.status==='paid','Pengembalian hanya berlaku sekali untuk pesanan lunas.',409);
          const shift=openShift(data);
          for(const part of order.payments) addLedger(data,shift,'refund',part.method,-part.value,ts,user,order.id,note);
          if(order.dp) {
            const r=lookup(data.reservations,order.reservationId,'Reservasi');
            addLedger(data,shift,'refund',r.method,-order.dp,ts,user,r.id,note);r.status='refunded';r.closed=ts;
          }
          if(b.restock===true)for(const {id,qty} of restockItems(data,order))moveStock(data,lookup(data.products,id,'Produk'),qty,`Refund #${order.number}`,ts,user);
          Object.assign(order,{status:'refunded',refunded:ts,refundShiftId:shift.id});
          ticket(data,order,'cashier','Bukti Refund',[...orderHeading(order),`Refund ${formatMoney(order.total)}`,note],ts);
        }
        order.cancelReason=note;order.version++;order.updated=ts;
        audit(data,user,type,note,ts,{id:order.id});
        notify(data,'cashier',`${user.name} ${type==='order.cancel'?'membatalkan':'memproses refund'} pesanan #${order.number}. ${note}`,ts);
        return order;
      }
      case 'booking.create': {
        only('cashier');const customer=clean(b.customer), no=phone(b.phone), table=clean(b.table,35), list=lines(data,b.lines||[]);
        assert(customer && no.length>=8 && validDay(b.date) && list.length,'Isi nama, nomor HP, tanggal, dan item reservasi.');
        assert(!b.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time),'Jam reservasi tidak valid.');
        assert(methods.includes(b.method),'Pilih metode pembayaran DP.');
        const deposit=amount(b.deposit), total=shoppingTotal(data,list,b.discountId);
        assert(deposit<=total.total,'DP melebihi total pesanan.');
        const entry={id:`booking-${platform.random()}`,customer,phone:no,table,date:b.date,time:clean(b.time,5),lines:list,deposit,method:b.method,status:'booked',created:ts,by:user.name,discountId:b.discountId||''};
        if(deposit) {
          const shift=openShift(data);
          addLedger(data,shift,'deposit',entry.method,deposit,ts,user,entry.id,`DP ${customer}`);
          ticket(data,null,'cashier','Bukti DP',[`Reservasi: ${customer}`,`Tanggal: ${entry.date}`,`DP ${formatMoney(deposit)}`,entry.method],ts);
        }
        data.reservations.push(entry);return entry;
      }
      case 'booking.order': {
        only('cashier'); const r=lookup(data.reservations,b.id,'Reservasi');
        assert(r.status==='booked','Reservasi sudah ditutup.',409);
        if(r.orderId) return lookup(data.orders,r.orderId,'Pesanan');
        const id=`order-${platform.random()}`;
        const order=saveOrder(data,user,{id,customer:r.customer,phone:r.phone,table:r.table,lines:r.lines,discountId:r.discountId},ts,r);
        r.orderId=order.id;return order;
      }
      case 'booking.cancel': {
        only('cashier');const entry=lookup(data.reservations,b.id,'Reservasi'),note=reason();
        assert(entry.status==='booked','Reservasi ini sudah ditutup.',409);
        if(entry.orderId) {
          const order=lookup(data.orders,entry.orderId,'Pesanan');
          assert(['draft','sent'].includes(order.status),'Selesaikan refund dari pesanan yang lunas.',409);
          distribute(data,order,order.sentLines,'Reservasi Batal',ts);Object.assign(order,{status:'cancelled',closed:ts,cancelReason:note,version:order.version+1});
        }
        if(entry.deposit) {
          const shift=openShift(data);addLedger(data,shift,'refund',entry.method,-entry.deposit,ts,user,entry.id,note);
          ticket(data,null,'cashier','Refund DP',[entry.customer,`Refund ${formatMoney(entry.deposit)}`,entry.method,note],ts);
        }
        entry.status='cancelled';entry.closed=ts;entry.reason=note;
        audit(data,user,type,note,ts,{id:entry.id});notify(data,'cashier',`${user.name} membatalkan reservasi ${entry.customer}. Refund DP ${formatMoney(entry.deposit)}.`,ts);
        return entry;
      }
      case 'catalog.product': {
        only('operations');const existing=b.id ? lookup(data.products,b.id,'Produk') : null;
        const name=clean(b.name),category=clean(b.category,45),sku=clean(b.sku,40);
        assert(name&&category&&routes.includes(b.route),'Isi nama, kategori, dan tujuan cetak.');
        assert(!sku||!data.products.some(p=>p.sku.toLowerCase()===sku.toLowerCase()&&p.id!==existing?.id),'SKU sudah digunakan.');
        const variants=(Array.isArray(b.variants)?b.variants:[]).slice(0,30).map(p=>{assert(p&&typeof p==='object','Varian produk tidak valid.');return {name:clean(p.name,50),price:amount(p.price)};});
        assert(variants.every(p=>p.name)&&new Set(variants.map(p=>p.name)).size===variants.length,'Nama varian wajib dan harus unik.');
        const product={id:existing?.id||`product-${platform.random()}`,name,category,sku,price:amount(b.price),route:b.route,unit:clean(b.unit,18)||'porsi',
          icon:clean(b.icon,14)||({bar:'tea',pizza:'pizza',kitchen:'pasta'}[b.route]||'plate'),stock:existing?.stock??0,minimum:amount(b.minimum,100000),track:Boolean(b.track),active:b.active!==false,variants};
        if(existing&&existing.track!==product.track) {
          assert(!heldStock(data).get(existing.id),'Selesaikan atau batalkan pesanan aktif sebelum mengubah pemantauan stok produk ini.',409);
        }
        const previous=existing?{price:existing.price,active:existing.active}:null;
        if(existing) Object.assign(existing,product); else data.products.push(product);
        audit(data,user,type,'Perubahan produk',ts,{id:product.id,previous,price:product.price,active:product.active});
        return product;
      }
      case 'catalog.discount': {
        only('operations');const existing=b.id?lookup(data.discounts,b.id,'Diskon'):null;
        const name=clean(b.name),discountType=clean(b.type);
        assert(name&&['percent','amount'].includes(discountType),'Isi nama dan jenis diskon.');
        const discount={id:existing?.id||`discount-${platform.random()}`,name,type:discountType,value:amount(b.value,discountType==='percent'?100:1000000000),active:b.active!==false};
        assert(discount.value>0,'Masukkan nilai diskon yang lebih besar dari nol.');
        if(existing)Object.assign(existing,discount);else data.discounts.push(discount);
        audit(data,user,type,'Perubahan diskon',ts,{id:discount.id,value:discount.value,active:discount.active});
        return discount;
      }
      case 'stock.move': {
        only('stock');const product=lookup(data.products,b.id,'Produk'),value=amount(b.value,100000),note=reason();
        assert(value>0&&[-1,1].includes(b.direction),'Isi arah dan jumlah stok.');
        if(product.track&&b.direction===-1) {
          const held=heldStock(data).get(product.id)||0;
          assert(product.stock-value>=held,held?`${held} ${product.unit} sedang ditahan untuk pesanan aktif. Selesaikan atau batalkan pesanan terkait terlebih dahulu.`:`Stok ${product.name} tidak cukup.`,409);
        }
        moveStock(data,product,value*b.direction,note,ts,user);return product;
      }
      case 'admin.user': {
        only();const existing=b.id?lookup(data.users,b.id,'Akun'):null;
        const id=existing?.id||`user-${platform.random()}`,name=clean(b.name),username=clean(b.username,40).toLowerCase();
        const selected=Array.isArray(b.roles)?[...new Set(b.roles)]:[];
        assert(name && /^[a-z0-9._-]{3,40}$/.test(username) && selected.length && selected.every(role=>roles.includes(role)), 'Lengkapi nama, username, dan akses akun.');
        assert(!data.users.some(u=>u.username===username&&u.id!==id),'Username sudah digunakan.');
        assert(!selected.includes('admin')&&!existing?.roles.includes('admin'),'Akun Owner dikelola saat aktivasi perangkat.',403);
        assert(selected.length===1||!selected.some(role=>['operations','cashier'].includes(role)),'Kasir dan Admin Operasional harus memiliki akun khusus.');
        if(existing?.roles.includes('operations')&&(!selected.includes('operations')||b.active===false)) {
          assert(data.users.some(entry=>entry.id!==id&&entry.active&&entry.roles.includes('operations')),'Minimal satu akun Admin Operasional harus tetap aktif.',409);
        }
        const credential=String(b.password||'');
        assert(existing&&!credential||(credential.length>=10&&credential.length<=160),'Gunakan kata sandi 10–160 karakter.');
        const value={id,name,username,roles:selected,active:b.active!==false,salt:existing?.salt,password:existing?.password};
        if(credential){value.salt=platform.random();value.password=platform.hash(credential,value.salt);}
        if(existing) {
          Object.assign(existing,value);
          if(credential||!value.active) for(const [token,session] of Object.entries(data.sessions)) if(session.userId===id) delete data.sessions[token];
        } else data.users.push(value);
        audit(data,user,type,'Perubahan akun dan akses',ts,{id:value.id,roles:value.roles,active:value.active});
        return publicUser(value);
      }
      case 'schedule.set': {
        only('operations');const assignments=Array.isArray(b.assignments)?b.assignments:[];
        assert(assignments.length>0&&assignments.length<=200,'Isi jadwal yang akan disimpan.');
        for(const item of assignments) {
          assert(item&&typeof item==='object','Jadwal tidak valid.');
          const member=lookup(data.users,item.userId,'Crew');assert(member.active && (isCrew(member)||can(member,'operations')) && validDay(item.date)&&(!item.slot||slots.includes(item.slot)),'Jadwal tidak valid.');
          const key=`${item.userId}/${item.date}`;const existing=data.schedule[key];
          const attended=data.attendance.some(entry=>entry.userId===item.userId&&entry.date===item.date);
          assert(!attended||existing?.slot===(item.slot||''),'Crew sudah absen. Gunakan koreksi absensi untuk mengubah jadwal yang tercatat.',409);
          const updated={userId:item.userId,date:item.date,slot:item.slot||'',ts};data.schedule[key]=updated;
          if(existing?.slot!==updated.slot) audit(data,user,type,clean(b.reason)||'Atur jadwal',ts,{existing,updated});
        }
        return {count:assignments.length};
      }
      case 'schedule.swap': {
        only('crew');const other=lookup(data.users,b.targetId,'Crew');const date=clean(b.date,10),targetDate=clean(b.targetDate,10);
        assert(isCrew(other)&&other.active&&other.id!==user.id&&validDay(date)&&validDay(targetDate)&&date>=dateAt(ts,data.settings.timezone)&&targetDate>=dateAt(ts,data.settings.timezone),'Pilih rekan dan tanggal pertukaran yang valid.');
        const first=data.schedule[`${user.id}/${date}`],second=data.schedule[`${other.id}/${targetDate}`];
        assert(first?.slot&&second?.slot,'Kedua jadwal perlu tersedia.');
        const entry={id:`swap-${platform.random()}`,userId:user.id,targetId:other.id,date,targetDate,first:first.slot,second:second.slot,reason:reason(),status:'requested',ts};
        data.swaps.unshift(entry);notify(data,'schedule',`${user.name} mengajak bertukar jadwal.`,ts,other.id);return entry;
      }
      case 'schedule.review': {
        const entry=lookup(data.swaps,b.id,'Permintaan bertukar');
        if (entry.status==='requested') {
          assert(entry.targetId===user.id,'Konfirmasi dilakukan oleh rekan yang dituju.',403);
          entry.status=b.approve?'confirmed':'rejected';
          if(b.approve) notify(data,'schedule','Ada pertukaran jadwal yang menunggu persetujuan.',ts);
        } else {
          only('operations');assert(entry.status==='confirmed','Permintaan sudah ditinjau.',409);
          if(b.approve) {
            const one=data.schedule[`${entry.userId}/${entry.date}`],two=data.schedule[`${entry.targetId}/${entry.targetDate}`];
            assert(one?.slot===entry.first&&two?.slot===entry.second,'Jadwal sudah berubah. Ajukan pertukaran baru.',409);
            const affected=new Set([`${one.userId}/${one.date}`,`${two.userId}/${two.date}`,`${one.userId}/${two.date}`,`${two.userId}/${one.date}`]);
            assert(!data.attendance.some(a=>affected.has(`${a.userId}/${a.date}`)), 'Salah satu jadwal sudah memakai absensi.',409);
            if(one.date===two.date) [one.slot,two.slot]=[two.slot,one.slot];
            else {
              const firstKey=`${one.userId}/${two.date}`,secondKey=`${two.userId}/${one.date}`;
              assert(!data.schedule[firstKey]?.slot&&!data.schedule[secondKey]?.slot,'Tanggal pengganti sudah terisi. Minta admin menyesuaikan jadwal.',409);
              data.schedule[firstKey]={userId:one.userId,date:two.date,slot:two.slot,ts};
              data.schedule[secondKey]={userId:two.userId,date:one.date,slot:one.slot,ts};
              one.slot='';two.slot='';one.ts=ts;two.ts=ts;
            }
          }
          entry.status=b.approve?'approved':'rejected';audit(data,user,type,entry.reason,ts,{id:entry.id});
          for(const id of [entry.userId,entry.targetId])notify(data,'schedule',b.approve?'Pertukaran jadwal disetujui.':'Pertukaran jadwal ditolak.',ts,id);
        }
        return entry;
      }
      case 'attendance.clock': {
        only('crew');const photo=b.photo;
        assert(typeof photo==='string' && photo.length<800000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo),'Ambil foto melalui kamera terlebih dahulu.');
        const date=dateAt(ts,data.settings.timezone),assignment=data.schedule[`${user.id}/${date}`];
        const open=data.attendance.find(entry=>entry.userId===user.id&&!entry.checkOut);
        if(b.direction==='in') {
          assert(!open && assignment?.slot && !data.attendance.some(entry=>entry.userId===user.id&&entry.date===date),'Tidak ada jadwal masuk yang tersedia.',409);
          const entry={id:`attendance-${platform.random()}`,userId:user.id,date,slot:assignment.slot,checkIn:ts,originalIn:ts,inPhoto:photo,approved:false};
          data.attendance.push(entry);return attendanceInfo(entry,data,false);
        }
        assert(b.direction==='out'&&open,'Belum ada absensi masuk.',409);
        open.checkOut=ts;open.originalOut=ts;open.outPhoto=photo;
        const result=attendanceInfo(open,data,false);
        if(result.overtime) notify(data,'attendance',`${user.name} mengajukan calon lembur ${result.overtime} menit.`,ts);
        return result;
      }
      case 'attendance.review': {
        only('operations');let entry=b.id?lookup(data.attendance,b.id,'Absensi'):null;
        if(b.approve===true) {
          only();
          assert(entry?.checkOut&&attendanceInfo(entry,data,false).overtime>0,'Belum ada lembur yang dapat disahkan.');
          entry.approved=true;entry.approvedBy=user.name;entry.approvedAt=ts;
          notify(data,'attendance','Lembur telah disahkan Admin Operasional.',ts,entry.userId);
          audit(data,user,type,'Pengesahan lembur',ts,{id:entry.id});
        } else {
          if(entry?.approved)only();
          const note=reason(), before=entry?{checkIn:entry.checkIn,checkOut:entry.checkOut,slot:entry.slot,approved:entry.approved}:null;
          if(!entry) {
            const member=lookup(data.users,b.userId,'Crew');
            assert(isCrew(member)||can(member,'operations'),'Akun belum memiliki akses absensi.');
            assert(validDay(b.date)&&!data.attendance.some(item=>item.userId===b.userId&&item.date===b.date),'Tanggal tidak valid atau absensi sudah ada.');
            entry={id:`attendance-${platform.random()}`,userId:b.userId,date:b.date};data.attendance.push(entry);
          }
          const checkIn=amount(b.checkIn,9999999999999),checkOut=b.checkOut?amount(b.checkOut,9999999999999):null;
          assert(slots.includes(b.slot)&&checkIn&&entry.date===dateAt(checkIn,data.settings.timezone)&&(!checkOut||checkOut>=checkIn),'Waktu masuk, pulang, atau jadwal tidak valid.');
          if(!checkOut) assert(!data.attendance.some(item=>item.id!==entry.id&&item.userId===entry.userId&&!item.checkOut),'Crew masih punya absensi terbuka.');
          Object.assign(entry,{checkIn,checkOut,slot:b.slot,approved:false,correction:note});
          delete entry.approvedBy;delete entry.approvedAt;
          audit(data,user,type,note,ts,{id:entry.id,before,after:{checkIn,checkOut,slot:b.slot}});
        }
        return attendanceInfo(entry,data,false);
      }
      case 'ticket.claim': {
        only('cashier');const job=printJob(data,user,b.id);
        assert(job.status==='queued','Cetakan sudah diproses atau perlu ditinjau.',409);
        assert(refPattern.test(b.device||''),'ID pencetak tidak valid.');
        job.status='sending';job.device=b.device;job.claimed=ts;return job;
      }
      case 'ticket.finish': {
        only('cashier');const job=printJob(data,user,b.id);
        assert(job.status==='sending'&&job.device===b.device,'Tugas cetak sedang ditangani perangkat lain.',409);
        assert(['printed','failed','unknown'].includes(b.status),'Status cetak tidak valid.');
        job.status=b.status;job.finished=ts;job.error=clean(b.error,180);return job;
      }
      case 'ticket.review': {
        only('cashier');const job=printJob(data,user,b.id);
        assert(needsPrintReview(job,ts),'Cetakan masih menunggu atau sudah ditinjau.',409);
        Object.assign(job,{status:'printed',verifiedBy:user.name,finished:ts,error:''});
        return job;
      }
      case 'ticket.copy': {
        only('cashier');const job=printJob(data,user,b.id);
        assert(['printed','reviewed'].includes(job.status)||needsPrintReview(job,ts),'Cetakan masih dalam antrean. Tunggu atau periksa printer.',409);
        const originalId=job.originalId||job.id;
        const unresolved=data.tickets.some(entry=>entry.id!==job.id&&(entry.originalId||entry.id)===originalId&&['queued','sending','failed','unknown'].includes(entry.status));
        assert(!unresolved,'Tinjau salinan yang masih menunggu atau bermasalah sebelum mencetak lagi.',409);
        if(needsPrintReview(job,ts))job.status='reviewed';
        const duplicate=ticket(data,{id:job.orderId},job.destination,`Salinan · ${job.title.replace(/^Salinan · /,'')}`,job.content,ts);
        duplicate.originalId=originalId;
        if(job.shiftId)duplicate.shiftId=job.shiftId;
        return duplicate;
      }
      default: fail(404,'Tindakan tidak ditemukan.');
    }
  }
  const replicaFields=['settings','users','products','discounts','orders','reservations','shifts','ledger','stock','tickets'];
  function serverRequest(original,req,platform,config={}) {
    try {
      const now=req.now||Date.now(),method=req.method,path=req.path,b=req.body||{};
      if(method==='GET'&&path==='/api/info')return {status:200,body:{...info(original,now,config.demo),cloud:Boolean(config.cloud),portal:config.portal||''}};
      const write=(data,body)=>({status:200,body,data});
      if(path==='/api/replica') {
        assert(config.syncKey&&req.sync===config.syncKey,'Sinkronisasi tidak diizinkan.',403);
        if(method==='GET'&&!config.cloud) {
          const replica=Object.fromEntries(replicaFields.map(field=>[field,original[field]]));
          return {status:200,body:{source:config.source||'maison-register',revision:original.revision,replica,audit:original.audit,notices:original.notices.filter(note=>['cashier','stock'].includes(note.type))}};
        }
        assert(method==='POST'&&config.cloud&&b.replica&&Number.isSafeInteger(b.revision)&&b.revision>=0&&refPattern.test(b.source||''),'Format sinkronisasi tidak valid.');
        assert(b.replica.settings&&typeof b.replica.settings.timezone==='string'&&replicaFields.filter(field=>field!=='settings').every(field=>Array.isArray(b.replica[field]))&&[b.audit,b.notices].every(field=>field===undefined||Array.isArray(field)),'Isi snapshot sinkronisasi tidak lengkap.');
        assert(!original.replicaSource||b.source===original.replicaSource,'Sumber kasir berbeda dari yang sudah terhubung.',409);
        if(original.replicaRevision!==undefined&&b.revision<=original.replicaRevision) return {status:200,body:{revision:original.replicaRevision}};
        const data=copy(original);
        for(const field of replicaFields) data[field]=b.replica[field];
        data.notices=[...(b.notices||[]).map(entry=>({...entry,replica:true})),...data.notices.filter(entry=>!entry.replica)].sort((a,c)=>c.ts-a.ts);
        data.audit=[...(b.audit||[]).map(entry=>({...entry,replica:true})),...data.audit.filter(entry=>!entry.replica)].sort((a,c)=>c.ts-a.ts);
        data.replicaSource=b.source;data.replicaRevision=b.revision;data.revision++;
        return write(data,{revision:b.revision});
      }
      if(method==='POST'&&path==='/api/setup') {
        assert(config.allowSetup&&!original.users.length,'Setup hanya tersedia di tablet utama yang belum diaktifkan.',403);
        const password=String(b.password||''),operationsPassword=String(b.operationsPassword||'');
        assert([password,operationsPassword].every(value=>value.length>=10&&value.length<=160)&&password!==operationsPassword,'Gunakan dua kata sandi berbeda, masing-masing 10–160 karakter.');
        const data=initial(platform,{password,operationsPassword});
        return write(data,{ok:true});
      }
      if(method==='POST'&&path==='/api/login') {
        const username=clean(b.username,40).toLowerCase(), password=String(b.password||'').slice(0,160);
        const member=original.users.find(entry=>entry.username===username&&entry.active);
        const key=`${username}:${clean(req.ip,70)}`;
        const data=copy(original);
        for(const [address,failure] of Object.entries(data.failures)) if(now-failure.since>15*60000)delete data.failures[address];
        const block=data.failures[key];
        assert(!block||block.count<8,'Terlalu banyak percobaan masuk. Coba kembali dalam 15 menit.',429);
        const hash=platform.hash(password,member?.salt||'maison-default-login-salt');
        if(!member||!platform.equal(hash,member.password)) {
          data.failures[key]={since:block?.since||now,count:(block?.count||0)+1};
          return {status:401,body:{error:'Username atau kata sandi salah.'},data};
        }
        delete data.failures[key];
        for(const [token,session] of Object.entries(data.sessions)) if(session.expires<=now) delete data.sessions[token];
        const token=platform.random()+platform.random();
        data.sessions[token]={userId:member.id,expires:now+7*86400000};
        return write(data,{token,user:publicUser(member)});
      }
      const session=original.sessions[req.token||''];
      const user=session&&session.expires>now&&original.users.find(entry=>entry.id===session.userId&&entry.active);
      assert(user,'Silakan masuk kembali.',401);
      if(method==='POST'&&path==='/api/setup-operations') {
        assert(config.allowSetup&&owner(user)&&!original.users.some(entry=>entry.roles.includes('operations')),'Aktivasi admin hanya untuk tablet utama lama tanpa akun operasional.',403);
        const password=String(b.password||'');
        assert(password.length>=10&&password.length<=160&&!platform.equal(platform.hash(password,user.salt),user.password),'Gunakan kata sandi Admin Operasional yang berbeda, 10–160 karakter.');
        const data=copy(original),username=addOperationsAccount(data,platform,password);
        return write(data,{username});
      }
      if(method==='GET'&&path==='/api/state')return {status:200,body:stateView(original,user,now,config.demo)};
      if(method==='POST'&&path==='/api/logout') {
        const data=copy(original);delete data.sessions[req.token];return write(data,{ok:true});
      }
      if(method==='GET'&&path.startsWith('/api/attendance/')) {
        assert(read(user),'Foto hanya tersedia untuk Owner dan Admin Operasional.',403);
        return {status:200,body:attendanceInfo(lookup(original.attendance,path.split('/').pop(),'Absensi'),original,true)};
      }
      if(method==='GET'&&path==='/api/customer') {
        assert(read(user,'cashier'),'Akses tidak tersedia.',403);
        const tel=phone(req.query?.phone);
        assert(tel.length>=8,'Masukkan nomor HP yang valid.');
        const orders=original.orders.filter(entry=>entry.phone===tel&&['paid','refunded'].includes(entry.status)).reverse();
        return {status:200,body:{visits:orders.filter(entry=>entry.status==='paid').length,name:orders[0]?.customer||'',last:orders[0]?.closed||null}};
      }
      if(method==='GET'&&path==='/api/cash-sessions') {
        assert(!config.cloud&&effectiveRoles(user).includes('cashier'),'Akses laporan kasir tidak tersedia.',403);
        const legacyOwners=legacyShiftOwners(original);
        const closed=original.shifts.filter(shift=>shift.status==='closed'&&ownsShift(shift,user,legacyOwners));
        const {id,offset:pageOffset}=req.query||{};
        if(id!==undefined)return {status:200,body:cashSummary(original,lookup(closed,id,'Sesi kasir'))};
        const offset=Number(pageOffset??0);
        assert(Number.isSafeInteger(offset)&&offset>=0,'Halaman tidak valid.');
        const rows=closed.reverse().slice(offset,offset+60).map(shift=>{
          const {id,created,closed,totals,expense,actual,difference}=cashSummary(original,shift);
          return {id,created,closed,totals,expense,actual,difference};
        });
        return {status:200,body:{offset,rows,total:closed.length}};
      }
      if(method==='GET'&&path==='/api/records') {
        assert(read(user),'Riwayat seluruh outlet hanya untuk Owner dan Admin Operasional.',403);
        const {kind,from,to}=req.query||{};
        assert(['orders','reservations','attendance','stock','audit'].includes(kind)&&validDay(from)&&validDay(to)&&from<=to,'Jenis catatan atau rentang tanggal tidak valid.');
        const offset=Number(req.query.offset||0);assert(Number.isSafeInteger(offset)&&offset>=0,'Halaman tidak valid.');
        const zone=original.settings.timezone;
        const dateOf=(entry)=>kind==='attendance'||kind==='reservations'?entry.date:dateAt(kind==='orders'?(entry.closed||entry.updated):entry.ts,zone);
        const items=original[kind].filter(entry=>{const date=dateOf(entry);return date>=from&&date<=to;}).sort((a,b)=>dateOf(b).localeCompare(dateOf(a))||(b.updated||b.created||b.ts||b.checkIn)-(a.updated||a.created||a.ts||a.checkIn));
        const rows=items.slice(offset,offset+60).map(entry=>kind==='attendance'?attendanceInfo(entry,original,false):entry);
        return {status:200,body:{kind,from,to,offset,rows,total:items.length}};
      }
      if(method==='GET'&&path==='/api/report') {
        assert(read(user,'operations'),'Akses laporan hanya untuk Owner dan Admin Operasional.',403);
        const from=req.query?.from,to=req.query?.to;
        assert(validDay(from)&&validDay(to)&&from<=to,'Rentang tanggal tidak valid.');
        const zone=original.settings.timezone;
        const within=(time)=>{if(!time)return false;const date=dateAt(time,zone);return date>=from&&date<=to;};
        const byProduct={};let sales=0,refunds=0,count=0;
        for(const order of original.orders) {
          if(!['paid','refunded'].includes(order.status))continue;
          const occurred=within(order.closed), refunded=within(order.refunded);
          if(!occurred&&!refunded)continue;
          if(occurred){sales+=order.total;count++;}if(refunded)refunds+=order.total;
          let remaining=order.total;
          order.lines.forEach((line,index)=>{
            const item=byProduct[line.productId]??= {id:line.productId,name:line.name,qty:0,returned:0,total:0};
            const net=index===order.lines.length-1?remaining:Math.min(remaining,Math.round((line.price*line.qty)*(order.subtotal?order.total/order.subtotal:0)));
            remaining-=net;
            if(occurred){item.qty+=line.qty;item.total+=net;}if(refunded){item.returned+=line.qty;item.total-=net;}
          });
        }
        return {status:200,body:{from,to,sales,refunds,net:sales-refunds,count,products:Object.values(byProduct).sort((a,c)=>c.qty-a.qty),shifts:original.shifts.filter(entry=>within(entry.closed||entry.created)).map(shift=>cashSummary(original,shift))}};
      }
      assert(method==='POST'&&path==='/api/action','Halaman tidak ditemukan.',404);
      assert(!owner(user),'Akun Owner hanya dapat melihat catatan.',403);
      if(config.cloud) assert(/^(attendance|schedule)\./.test(b.type),'Kelola data kasir, produk, dan akun dari tablet utama.',403);
      assert(refPattern.test(b.op||''),'ID operasi tidak valid.');
      const previous=original.operations[b.op];
      if(previous) {
        assert(previous.userId===user.id&&previous.type===b.type,'ID operasi sudah dipakai.',409);
        return {status:200,body:{...previous.result,duplicate:true}};
      }
      const data=copy(original);
      const legacyOwners=legacyShiftOwners(data);
      for(const shift of data.shifts) {
        const openedById=legacyOwners.get(shift.id);
        if(!shift.openedById&&openedById)shift.openedById=openedById;
      }
      const value=runAction(data,user,b.type,b.payload||{},now,platform);
      data.revision++;
      const result={value,revision:data.revision};
      data.operations[b.op]={result,ts:now,userId:user.id,type:b.type};
      for(const [id,record] of Object.entries(data.operations)) if(now-record.ts>45*86400000) delete data.operations[id];
      return write(data,result);
    } catch(error) {
      return {status:error.status||500,body:{error:error.status?error.message:'Terjadi kesalahan. Data belum diubah.'},error:error.status?undefined:String(error.stack||error)};
    }
  }
  const engine={initial,addOperationsAccount,addOperationsDemoAccount,serverRequest, timing, scheduledAt, dateAt, formatMoney};
  if(typeof module==='object')module.exports=engine;
  else globalThis.MaisonEngine=engine;
})();
