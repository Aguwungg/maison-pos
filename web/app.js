(() => {
  'use strict';
  const app=document.querySelector('#app'), modal=document.querySelector('#modal'), modalContent=document.querySelector('#modal-content');
  const paths={
    overview:'M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z',
    users:'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-4m-4-7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-4a4 4 0 0 1 0 8',
    cart:'M2 3h2l3 12h12l3-8H5m4 12h.01m9 0h.01', boxes:'m3 7 9-4 9 4-9 4-9-4Zm0 0v10l9 4 9-4V7M12 11v10M7.5 5l9 4',
    orders:'M7 3h10l3 3v15H4V3h3m3 6h6m-9 4h10m-10 4h10', clock:'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
    gear:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 4 1-2-2-3-2 .1-1.3-1L15 4H9L8.3 6.1 7 7.1 5 7l-2 3 1 2-1 2 2 3 2-.1 1.3 1L9 20h6l.7-2.1 1.3-1 2 .1 2-3-1-2Z',
    chart:'M3 3v18h18M7 16v-4m5 4V7m5 9V9', arrow:'M9 18l6-6-6-6', bell:'M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9Zm-8 12h4',
    printer:'M6 9V3h12v6M6 17H3V9h18v8h-3m-12-4h12v8H6v-8m11-2h1', search:'m16 16 5 5m-3-11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
    plus:'M12 5v14M5 12h14', close:'m6 6 12 12M6 18 18 6', menu:'M5 6h14M5 12h14M5 18h14', wallet:'M3 6a2 2 0 0 1 2-2h13v16H5a2 2 0 0 1-2-2V6zm15 4h4v5h-4m.5-2.5h.1',
    tea:'M5 7h13l-2 13H7L5 7m-2 0h17M11 7l3-5h4M7 12h10', coffee:'M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm13 1h2a2 2 0 0 1 0 4h-2M2 21h19M8 3v2m4-2v2',
    pizza:'m3 18 8-15c4 1 7 4 9 8l-17 7Zm2-3 13-6m-6-2h.01m1 5h.01m-4 0h.01', pasta:'M3 12h18a9 9 0 0 1-18 0Zm4-3c0-3 3-4 4-7m1 7c0-2 3-3 4-6m0 6 2-2',
    dessert:'M4 10h16l-3 10H7L4 10Zm2 0c.4-4 3-6 6-6s6 2 6 6m-7-6 1-2', salad:'M3 12h18a9 9 0 0 1-18 0Zm5 0C5 10 6 7 4 5c5-1 8 2 8 6m0-1c0-4 4-6 7-6 0 4-2 7-5 8',
    plate:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
    logout:'M10 3H4v18h6m4-14 5 5-5 5m-6-5h11', camera:'M4 7h4l2-3h4l2 3h4v13H4V7zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    calendar:'M4 6h16v14H4V6zm4-3v6m8-6v6M4 11h16', download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4', refresh:'M19 7a8 8 0 1 0 1 8m-1-3V6h-6',
  };
  const sv=(name,size='')=>`<svg class="icon ${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.plate}"/></svg>`;
  const html=(value)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const id=()=>globalThis.crypto.randomUUID?.()||[...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const rp=(n)=>`Rp${Number(n||0).toLocaleString('id-ID')}`;
  const sum=(entries)=>entries.reduce((a,b)=>a+b,0);
  const store=(key,defaultValue)=>{try{return JSON.parse(localStorage.getItem(key))??defaultValue;}catch{return defaultValue;}};
  const put=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
  const field=(label,name,type='text',value='',extra='')=>`<label class="field">${label}<input name="${name}" type="${type}" value="${html(value)}" ${extra}></label>`;
  const select=(label,name,items,value='')=>`<label class="field">${label}<select name="${name}">${items.map(([key,text])=>`<option value="${html(key)}" ${key===value?'selected':''}>${html(text)}</option>`).join('')}</select></label>`;
  const textarea=(label,name,value='')=>`<label class="field">${label}<textarea name="${name}">${html(value)}</textarea></label>`;
  const check=(label,name,value)=>`<label class="check"><input name="${name}" type="checkbox" ${value?'checked':''}>${label}</label>`;
  const moneyField=(label,name,value='')=>field(label,name,'number',value,'min="0" step="1" inputmode="numeric"');
  const button=(label,action,{icon='',style='',attrs=''}={})=>`<button type="button" class="btn ${style}" data-act="${action}" ${attrs}>${icon?sv(icon,'small-icon'):''}${label}</button>`;
  const empty=(title,detail,icon='orders')=>`<div class="empty"><div class="empty-icon">${sv(icon)}</div><b>${title}</b>${detail?`<p>${detail}</p>`:''}</div>`;
  const pill=(value,style='')=>`<span class="pill ${style}">${html(value)}</span>`;
  const pageHead=(title,detail,extra='')=>`<header class="page-head"><div><h1>${title}</h1>${detail?`<p>${detail}</p>`:''}</div>${extra?`<div class="row wrap">${extra}</div>`:''}</header>`;
  function table(head,rows,detail='Belum ada data.',cards=false){
    const headings=head.map(label=>`<th scope="col" role="columnheader">${label}</th>`).join('');
    const entries=rows.map(row=>`<tr role="row">${row.map((cell,index)=>{
      const label=head[index];
      if(!cards)return `<td>${cell}</td>`;
      return label?`<td role="cell"><span class="card-label" aria-hidden="true">${label}</span><div class="card-value">${cell}</div></td>`:`<td role="cell" class="card-actions">${cell}</td>`;
    }).join('')}</tr>`).join('');
    return `<div class="table-wrap${cards?' table-cards':''}" tabindex="0"><table role="table"><thead role="rowgroup"><tr role="row">${headings}</tr></thead><tbody role="rowgroup">${entries||`<tr role="row"><td role="cell" colspan="${head.length}">${empty(detail,'')}</td></tr>`}</tbody></table></div>`;
  }
  const metric=(label,value)=>`<div class="panel metric"><span class="muted small">${label}</span><span class="value">${value}</span></div>`;
  const nameOf=(id)=>state?.staff?.find(user=>user.id===id)?.name||state?.users?.find(user=>user.id===id)?.name||id;
  function currentRoles(){
    const roles=state?.user?.roles||[];
    const exclusive=['admin','operations','cashier'].find(role=>roles.includes(role));
    return exclusive?[exclusive]:roles;
  }
  const isOwner=()=>currentRoles().includes('admin');
  const canOperate=()=>currentRoles().includes('operations');
  const canReview=()=>isOwner()||canOperate();
  const has=(...roles)=>state&&(canReview()||roles.some(role=>currentRoles().includes(role)));
  const canCash=()=>!isOwner()&&!info.cloud&&has('cashier');
  const canSeeCashReport=()=>!info.cloud&&currentRoles().includes('cashier');
  const canStock=()=>!isOwner()&&!info.cloud&&has('stock');
  const brandLogo=(className='')=>`<img class="${className}" src="/maison-logo.jpg" alt="Maison De L’Union" width="150" height="150">`;
  const roleLabels={admin:'Owner',operations:'Admin Operasional',cashier:'Kasir',crew:'Crew',stock:'Inventori'};
  const demoAccounts=[
    ['admin','Owner','Pantau laporan dan seluruh catatan','overview'],
    ['operasional','Admin Operasional','Kelola outlet, akun, dan persetujuan','gear'],
    ['kasir','Kasir','Pesanan, pembayaran, dan tutup kasir','cart'],
    ['stok','Inventori','Catat barang masuk dan keluar','boxes'],
    ['crew','Crew','Absen selfie dan lihat jadwal sendiri','clock'],
  ];
  const station={cashier:'Kasir',bar:'Bar',co:'CO',pizza:'Pizza Maker'};
  const statusLabels={draft:'Draft',sent:'Dikirim',paid:'Lunas',cancelled:'Batal',refunded:'Refund',booked:'Aktif',completed:'Selesai',requested:'Menunggu rekan',confirmed:'Menunggu admin',approved:'Disetujui',rejected:'Ditolak',queued:'Antrean',sending:'Mengirim',printed:'Data dikirim',failed:'Gagal',unknown:'Perlu diperiksa',reviewed:'Ditinjau'};
  const labels=['Tunai','QRIS','Debit'];
  const tabs=[['overview','Ringkasan','overview','operations'],['pos','Kasir','cart','cashier'],['orders','Pesanan','orders','cashier'],['reservations','Reservasi','calendar','cashier'],['cash-report','Laporan Kasir','chart','cashier'],['stock','Inventori','boxes','stock'],['attendance','Absensi','clock','crew','operations'],['reports','Laporan','chart','operations'],['settings','Pengaturan','gear','operations']];
  const formatDate=(time,options={dateStyle:'medium'})=>time?new Intl.DateTimeFormat('id-ID',{timeZone:info.timezone||'Asia/Jakarta',...options}).format(time):'—';
  const clock=(time)=>formatDate(time,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const deviceBridge=globalThis.MaisonDevice;
  const compactCart=matchMedia('(max-width: 780px)');
  const deviceId=store('maison-device',null)||`dev-${id()}`;
  put('maison-device',deviceId);
  let info=store('maison-info',{}),token=store('maison-token',''),state=store('maison-state',null),online=true;
  let current='overview',section='products',category='Semua',search='',cart=null,cartOpen=false,draftChanged=false,editCounter=0;
  let saveTimer,saveJob,toastTimer,reportData,overviewData,overviewBusy=false,stream,returnFocus,printBusy=false,refreshing='',submitting=false;
  let draftConflict=false,lastStatus='',hasLoggedOut=false,signingIn=false;
  const histories={};
  const draftAccount=()=>`${info.demo&&deviceBridge?'demo-':''}${state?.user?.id||'unknown'}`;
  const keyCart=()=>`maison-cart-${draftAccount()}`;
  const keyDrafts=()=>`maison-local-drafts-${draftAccount()}`;
  const localDrafts=()=>store(keyDrafts(),{});
  let modalAttempt=null;
  const blankCart=()=>({id:`order-${id()}`,version:0,lines:[],table:'',customer:'',phone:'',discountId:'',sentLines:[]});
  const openShift=()=>state?.shifts?.find(shift=>shift.status==='open');
  function toast(message,error=false){const box=document.querySelector('#toast');box.textContent=message;box.className=error?'shown error':'shown';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{box.className='';},4000);}
  function setStatus(message,error=false){lastStatus=message;const node=document.querySelector('#save-status');if(node){node.textContent=message;node.classList.toggle('error',error);}}
  async function request(path,method='GET',body){
    const session=token;
    const checkSession=()=>{
      if(session&&path!=='/api/login'&&path!=='/api/logout'&&(hasLoggedOut||session!==token)) {
        throw Object.assign(Error('Sesi sudah berganti.'),{sessionChanged:true});
      }
    };
    let response;
    try {response=await fetch(path,{method,headers:{...(session?{Authorization:`Bearer ${session}`} : {}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(6500),cache:'no-store'});}
    catch {checkSession();throw Object.assign(Error('Koneksi ke pusat kasir terputus.'),{status:503});}
    const content=await response.json().catch(()=>({error:'Respons layanan tidak valid.'}));
    checkSession();
    if(!response.ok)throw Object.assign(Error(content.error||'Permintaan gagal.'),{status:response.status});return content;
  }
  const act=(type,payload,op=`op-${id()}`)=>isOwner()?Promise.reject(Error('Akun Owner hanya dapat melihat catatan.')):request('/api/action','POST',{type,payload,op});
  async function refresh(render=true){
    if(!token||refreshing===token)return;
    const session=token,previous=online;refreshing=session;
    try {
      const latest=await request('/api/state');
      if(hasLoggedOut||token!==session)return;
      online=true;const changed=latest.revision!==state?.revision;
      state=latest;info={...info,date:latest.date,timezone:latest.timezone,serverTime:latest.serverTime};
      put('maison-state',state);put('maison-info',info);
      if(!visibleTabs().some(tab=>tab[0]===current)) current=landing();
      if(cart?.version&&!draftChanged&&!saveJob&&!draftConflict) {
        const remote=state.orders?.find(order=>order.id===cart.id);
        if(remote&&remote.version>cart.version) {
          if(['draft','sent'].includes(remote.status))loadCart(remote);else {cart=blankCart();saveLocal();}
        }
      }
      if(render&&(!modal.open&&!typing())&&(changed||!previous||current==='attendance'))renderApp();
      setLive();
    } catch(error) {
      if(token!==session)return;
      if(error.status===401){logout(false);return;}
      online=false;setLive();
      if(previous&&render&&!modal.open&&!typing())renderApp();
    } finally {if(refreshing===session)refreshing='';}
    if(token!==session)return;
    if(online&&draftChanged&&!draftConflict&&!saveJob)scheduleSave();
    if(online)sendToPrinters();
  }
  function visibleTabs(){return tabs.filter(([page,,, ...permissions])=>has(...permissions)&&(page!=='pos'||canCash())&&(page!=='cash-report'||canSeeCashReport())&&(!info.cloud||canReview()||page==='attendance'));}
  function landing(){return visibleTabs()[0]?.[0]||'attendance';}
  function typing(){return /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'');}
  function setLive(){const live=document.querySelector('#connection');if(live){live.classList.toggle('off',!online);live.textContent=online?'Terhubung':'Mode draft lokal';}}
  function saveLocal(){
    const drafts=localDrafts();
    if(draftChanged&&cart.lines.length) drafts[cart.id]={...cart,localUpdated:Date.now()};
    else delete drafts[cart.id];
    return put(keyCart(),{cart,changed:draftChanged})&&put(keyDrafts(),drafts);
  }
  function restoreCart(){const saved=store(keyCart(),null);cart=saved?.cart||blankCart();draftChanged=Boolean(saved?.changed);}
  function loadCart(order){cart={...order,discountId:order.discount?.id||''};draftChanged=false;draftConflict=false;lastStatus='Draft tersimpan';saveLocal();}
  function touch(render=true){
    draftChanged=true;editCounter++;
    const saved=saveLocal();setStatus(saved?'Draft tersimpan di perangkat':'Penyimpanan perangkat penuh. Sambungkan ke pusat kasir.',!saved);
    if(render) renderTicket();scheduleSave();
  }
  function scheduleSave(){
    clearTimeout(saveTimer);
    if(online&&!draftConflict&&cart&&(cart.lines.length||cart.version))saveTimer=setTimeout(()=>saveDraft(false),650);
  }
  function orderInput(){return {id:cart.id,version:cart.version,table:cart.table,customer:cart.customer,phone:cart.phone,discountId:cart.discountId,lines:cart.lines.map(({productId,qty,note,variant})=>({productId,qty,note,variant}))};}
  async function saveDraft(show){
    if(!cart||!draftChanged||(!cart.lines.length&&!cart.version)||!online||draftConflict)return;
    if(saveJob)return saveJob;
    clearTimeout(saveTimer);const input=orderInput(),generation=editCounter,session=token;
    saveJob=(async()=>{
      try {
        const {value}=await act('order.save',input,`draft-${input.id}-${input.version}-${draftFingerprint(input)}`);
        if(cart?.id===input.id){cart.version=value.version;cart.number=value.number;cart.sentLines=value.sentLines;cart.status=value.status;if(editCounter===generation)draftChanged=false;saveLocal();setStatus('Draft tersimpan');}
      } catch(error) {
        if(error.sessionChanged)return;
        if(error.status===409){draftConflict=true;setStatus('Ada perubahan dari tablet lain. Tinjau versi terbaru.',true);renderTicket();}
        else if(error.status===503){online=false;setLive();setStatus('Draft tersimpan di perangkat',false);}
        else setStatus(error.message,true);
        if(show)throw error;
      } finally {if(token===session){saveJob=null;if(editCounter!==generation&&!draftConflict&&draftChanged)scheduleSave();}}
    })();return saveJob;
  }
  function draftFingerprint(input){let hash=0;for(const char of JSON.stringify(input))hash=(Math.imul(31,hash)+char.charCodeAt(0))|0;return (hash>>>0).toString(36);}
  async function flushDraft(){clearTimeout(saveTimer);if(saveJob)await saveJob;if(!online)throw Error('Hubungkan tablet ke pusat kasir. Draft tetap tersimpan di perangkat.');if(draftConflict)throw Error('Tinjau perubahan dari tablet lain terlebih dahulu.');if(draftChanged)await saveDraft(true);}
  function totals(){
    const subtotal=sum(cart.lines.map(line=>line.qty*line.price));
    const discount=state.discounts?.find(entry=>entry.id===cart.discountId&&entry.active)||(cart.discount?.id===cart.discountId?cart.discount:null);
    const cut=discount?Math.min(subtotal,discount.type==='percent'?Math.floor(subtotal*discount.value/100):discount.value):0;
    const dp=state.reservations?.find(entry=>entry.id===cart.reservationId)?.deposit||0;
    return {subtotal,cut,dp,total:subtotal-cut,remaining:Math.max(0,subtotal-cut-dp)};
  }
  function orderChanges(){
    const shape=(value)=>JSON.stringify(value.map(({productId,qty,note,variant})=>[productId,qty,note||'',variant||'']));
    return shape(cart.lines)!==shape(cart.sentLines||[]);
  }
  async function logout(ping=true){
    hasLoggedOut=true;
    const revoke=ping&&online&&token?request('/api/logout','POST',{}).catch(()=>{}):null;
    token='';state=null;cart=null;overviewData=null;reportData=null;
    saveJob=null;draftChanged=false;draftConflict=false;lastStatus='';cartOpen=false;search='';category='Semua';
    for(const key of Object.keys(histories))delete histories[key];
    clearTimeout(saveTimer);clearTimeout(toastTimer);
    const notice=document.querySelector('#toast');notice.textContent='';notice.className='';
    localStorage.removeItem('maison-token');localStorage.removeItem('maison-state');modal.close();renderLogin();
    await revoke;
  }
  function renderLogin(){
    const setup=info.setup&&!info.cloud&&Boolean(deviceBridge),demo=Boolean(info.demo);
    const form=`<form class="stack" id="login"><div class="stack">${setup?'':field('Username','username','text','','required autocomplete="username"')}${field(setup?'Kata sandi Owner':'Kata sandi','password','password','',`required autocomplete="${setup?'new-password':'current-password'}" ${setup?'minlength="10"':''}`)}${setup?field('Kata sandi Admin Operasional','operationsPassword','password','','required minlength="10" autocomplete="new-password"'):''}</div><button class="btn primary long" type="submit">${setup?'Aktifkan tablet utama':'Masuk'} ${sv('arrow','small-icon')}</button></form>`;
    const choices=`<div class="demo-accounts" aria-label="Akun demo">${demoAccounts.map(([username,label,detail,icon])=>`<button type="button" class="demo-account" data-act="demo-login" data-id="${username}"><span class="product-icon">${sv(icon)}</span><span><strong>${label}</strong><small>${detail}</small></span>${sv('arrow','small-icon')}</button>`).join('')}</div>`;
    app.removeAttribute('aria-busy');
    app.innerHTML=`<main class="login"><section class="login-hero"><a class="brand hero-brand" href="/" aria-label="Maison De L’Union">${brandLogo()}</a><div class="hero-copy"><h1>Maison<br><span>De L’Union</span></h1><p>Kasir dan operasional restoran</p></div></section><section class="login-main"><div class="login-panel"><header><div class="eyebrow">${demo?'Prototipe Maison':'Maison · Operasional'}</div><h2>${demo?'Pilih akun demo':setup?'Aktifkan kasir':'Masuk ke Maison'}</h2><p class="muted">${demo?'Pilih peran untuk langsung melihat aplikasi dengan aksesnya.':setup?'Siapkan akun Owner dan Admin Operasional.':info.cloud&&info.setup?'Portal menunggu sinkronisasi pertama dari tablet utama.':'Masuk menggunakan akun Maison milikmu.'}</p></header>${demo?choices:''}<p id="login-error" class="modal-error hide" role="alert"></p>${demo?`<details class="demo-manual"><summary>Masuk dengan username</summary>${form}</details>`:form}${deviceBridge?`<div class="row wrap">${button('Atur koneksi tablet','device-setup',{icon:'gear'})}${setup?button('Coba akun demo','device-demo'):(demo?button('Keluar dari mode demo','device-live'):'')}</div>`:''}</div></section></main>`;
    app.querySelector('#login').addEventListener('submit',event=>{
      event.preventDefault();const values=new FormData(event.currentTarget);
      signIn({username:setup?'admin':values.get('username'),password:values.get('password')},setup?values.get('operationsPassword'):null);
    });
  }
  async function signIn(credentials,operationsPassword=null){
    if(signingIn)return;
    signingIn=true;
    const errorBox=app.querySelector('#login-error'),buttons=[...app.querySelectorAll('[data-act="demo-login"],#login button[type="submit"]')];
    errorBox.classList.add('hide');buttons.forEach(button=>{button.disabled=true;});
    try {
      if(operationsPassword!==null){await request('/api/setup','POST',{password:credentials.password,operationsPassword});credentials={username:'operasional',password:operationsPassword};info={...info,setup:false};put('maison-info',info);}
      const result=await request('/api/login','POST',credentials);
      hasLoggedOut=false;token=result.token;put('maison-token',token);
      await refresh(false);if(!state)throw Error('Koneksi tidak tersedia.');
      current=landing();restoreCart();renderApp();
    } catch(error){errorBox.textContent=error.message;errorBox.classList.remove('hide');}
    finally{signingIn=false;buttons.forEach(button=>{button.disabled=false;});}
  }
  function navLinks(usable){
    return usable.map(([key,label,icon])=>`<button type="button" data-act="nav" data-id="${key}" class="${key===current?'active':''}" ${key===current?'aria-current="page"':''}>${sv(icon)}<span>${key==='settings'&&isOwner()?'Data outlet':label}</span></button>`).join('');
  }
  function accountButton(){
    return `<button type="button" data-act="logout">${sv('logout')}<span>${info.demo?'Ganti akun':'Keluar'}</span></button>`;
  }
  function renderApp(){
    if(!state||!token){renderLogin();return;}
    const user=state.user,usable=visibleTabs();
    if(!usable.some(tab=>tab[0]===current))current=usable[0]?.[0]||'attendance';
    app.removeAttribute('aria-busy');
    app.innerHTML=`<div class="layout"><aside class="rail"><button type="button" class="brand" data-act="home" aria-label="Maison De L’Union">${brandLogo()}</button><nav class="nav" aria-label="Navigasi utama">${navLinks(usable)}</nav><div class="rail-foot">${accountButton()}</div></aside>
      <header class="topbar"><div class="row topbar-brand">${button('', 'mobile-menu',{icon:'menu',style:'icon-only mobile-menu-button',attrs:'aria-label="Menu navigasi" aria-haspopup="dialog"'})}<div class="topbar-title"><div class="logotype">Maison De L’Union</div>${info.demo?'<span class="demo-tag">Demo</span>':''}</div><span class="separator"></span><span class="outlet">${info.demo?'Data demo':'Operasional outlet'}</span></div><div class="row topbar-actions"><span id="connection" class="live ${online?'':'off'}">${online?'Terhubung':'Mode draft lokal'}</span>${(canCash()||isOwner())&&!info.cloud?button('', 'printers',{icon:'printer',style:'icon-only',attrs:'aria-label="Antrean printer"'}):''}<button class="btn icon-only" data-act="notifications" type="button" aria-label="Notifikasi">${sv('bell','small-icon')}${state.notifications.length?'<span class="dot"></span>':''}</button><div class="avatar" aria-hidden="true">${html(user.name.split(' ').map(name=>name[0]).slice(0,2).join(''))}</div><div class="profile"><b>${html(user.name)}</b><small>${html(currentRoles().map(role=>roleLabels[role]).join(' · '))}</small></div></div></header>
      <main class="main" id="page-main" tabindex="-1">${renderPage()}</main></div>`;
    syncCartPanel();
    if(current==='overview')loadOverview();
  }
  function renderPage(){
    switch(current){
      case 'overview':return overviewPage();case 'pos':return posPage();case 'orders':return ordersPage();case 'reservations':return reservationsPage();case 'cash-report':return cashReportPage();case 'stock':return stockPage();case 'attendance':return attendancePage();case 'reports':return reportsPage();case 'settings':return settingsPage();default:return '';
    }
  }
  function overviewPage(){
    const report=overviewData?.revision===state.revision?overviewData.result:null;
    const shift=openShift(), active=(state.orders||[]).filter(order=>order.status==='sent').length;
    const low=(state.products||[]).filter(product=>product.active&&product.track&&product.stock<=product.minimum).length;
    const pending=(state.attendance||[]).filter(entry=>entry.overtime&&!entry.approved).length;
    const today=info.date?formatDate(Date.parse(`${info.date}T12:00:00Z`),{weekday:'long',day:'numeric',month:'long'}):'';
    const recent=state.notifications.slice(0,4);
    const quick=[['overview-attendance','Jadwal & lembur',isOwner()?'Lihat shift dan catatan absensi':'Atur shift, absensi, dan lembur','calendar'],['overview-reports','Laporan outlet','Rekap penjualan dan tutup kasir','chart']];
    quick.unshift(['accounts',isOwner()?'Daftar akun':'Akun & akses',isOwner()?'Lihat peran staf':'Kelola peran dan akun staf','users']);
    if(isOwner())quick.unshift(['overview-orders','Riwayat pesanan','Lihat transaksi, status, dan pembayaran','orders']);
    else if(!info.cloud)quick.unshift(['overview-cashier','Buka kasir','Pesanan, pembayaran, dan cetak','cart']);
    return `<section class="page"><header class="page-head"><div><div class="eyebrow">${html(today)}</div><h1>Ringkasan outlet</h1><p>Pantau penjualan, laci kasir, stok, dan kehadiran crew.</p></div><div class="row">${pill(isOwner()?'Owner · Lihat saja':'Admin Operasional')}</div></header>
      <div class="metric-grid">${metric('Penjualan bersih hari ini',report?rp(report.net):'—')}${metric('Pesanan aktif',active)}${metric('Stok mencapai minimum',low)}${metric('Lembur menunggu persetujuan',pending)}</div>
      <div class="page-grid"><section class="panel stack"><div class="row between"><h3>Laci kasir</h3>${pill(shift?'Terbuka':'Tertutup',shift?'':'warn')}</div><div class="row between"><span class="muted">Modal awal</span><strong>${shift?rp(shift.opening):'—'}</strong></div><div class="row between"><span class="muted">Kas semestinya saat ini</span><strong>${shift?rp(shift.expected):'—'}</strong></div>${shift||canCash()?`<div>${button('Lihat laci','shift',{icon:'wallet'})}</div>`:''}</section>
      <section class="panel stack"><div class="row between"><h3>Notifikasi terbaru</h3>${recent.length?button('Lihat semua','notifications'):''}</div>${recent.length?`<ul class="notice-list">${recent.map(notice=>`<li>${html(notice.text)}<br><span class="small muted">${formatDate(notice.ts,{dateStyle:'short',timeStyle:'short'})}</span></li>`).join('')}</ul>`:'<p class="muted">Belum ada notifikasi.</p>'}</section></div>
      <div class="spacer"></div><div class="overview-actions">${quick.map(([act,label,detail,icon])=>`<button type="button" class="panel overview-link" data-act="${act}"><span class="product-icon">${sv(icon)}</span><span><b>${label}</b><small>${detail}</small></span>${sv('arrow','small-icon')}</button>`).join('')}</div></section>`;
  }
  async function loadOverview(){
    if(!online||overviewBusy||overviewData?.revision===state.revision||!info.date)return;
    overviewBusy=true;const revision=state.revision,day=info.date,session=token;
    try {
      const result=await request(`/api/report?${new URLSearchParams({from:day,to:day})}`);
      if(session!==token)return;
      overviewData={revision,result};
      const main=document.querySelector('#page-main');
      if(main&&current==='overview'&&!modal.open)main.innerHTML=overviewPage();
    }catch{}finally{overviewBusy=false;}
  }
  function posPage(){
    if(!cart)restoreCart();
    const shift=openShift(),today=info.date?formatDate(Date.parse(`${info.date}T12:00:00Z`),{weekday:'long',day:'numeric',month:'long'}):'';
    return `<div class="pos-layout"><section class="catalog"><header class="page-head"><div><div class="eyebrow">${html(today)}</div><h1>Kasir</h1><p>Kirim pesanan dan catat pembayaran untuk laci bersama.</p></div><div class="row">${button(shift?'Laci terbuka':'Buka laci','shift',{icon:'wallet',style:shift?'':'gold'})}</div></header>
      ${shift?'':'<div class="banner">Laci belum dibuka. Kamu tetap bisa membuat draft pesanan.</div>'}<div class="catalog-tools"><label class="search">${sv('search','small-icon')}<input id="catalog-search" type="search" placeholder="Cari nama menu atau SKU" value="${html(search)}" aria-label="Cari menu"></label>${button('<span>Pesanan aktif</span>','active-orders',{icon:'orders',attrs:'aria-label="Pesanan aktif"'})}</div>
      <div class="chips">${['Semua',...new Set((state.products||[]).filter(item=>item.active).map(item=>item.category))].map(value=>`<button type="button" class="chip ${category===value?'selected':''}" data-act="category" data-id="${html(value)}">${html(value)}</button>`).join('')}</div>
      <div id="product-results">${catalogResults()}</div></section><aside id="ticket" class="ticket" aria-label="Pesanan saat ini">${ticketView()}</aside>
      ${button(`Pesanan · ${sum(cart.lines.map(line=>line.qty))}`,'toggle-cart',{icon:'cart',style:'primary cart-mobile cart-float',attrs:'id="cart-float" aria-controls="ticket" aria-expanded="false"'})}</div>`;
  }
  function catalogResults(){
    const items=(state.products||[]).filter(item=>item.active&&(category==='Semua'||item.category===category)&&`${item.name} ${item.sku}`.toLocaleLowerCase('id-ID').includes(search.trim().toLocaleLowerCase('id-ID')));
    return `<div class="catalog-meta"><strong>Daftar menu</strong><span>${items.length} produk</span></div>${items.length?`<div class="catalog-grid">${items.map(item=>`<button class="product ${item.track&&!(item.available??item.stock)?'unavailable':''}" data-act="product" data-id="${html(item.id)}" type="button"><span class="row product-top"><span class="product-icon ${Object.hasOwn(paths,item.icon)?item.icon:'plate'}">${sv(item.icon)}</span><span class="product-meta">${item.track?((item.available??item.stock)?`${item.available??item.stock} tersedia`:item.reserved?'Sedang ditahan':'Habis'):html(item.category)}</span></span><span class="name">${html(item.name)}</span><span class="product-bottom"><span class="price">${rp(item.price)}</span><span class="add-dot" aria-hidden="true">+</span></span></button>`).join('')}</div>`:empty('Produk belum ditemukan',canOperate()?'Tambahkan produk lewat Pengaturan atau ubah kata pencarian.':'Coba nama atau kategori lain.','boxes')}`;
  }
  function ticketView(){
    const values=totals();const discountOptions=(state.discounts||[]).filter(item=>item.active||item.id===cart.discountId);
    const sent=cart.status==='sent'&&!orderChanges();
    return `<div class="ticket-header row between"><div><div class="eyebrow">${cart.number?`PESANAN #${cart.number}`:'PESANAN BARU'}</div><h2>Pesanan</h2></div><div class="row">${cart.version?button('','current-details',{icon:'orders',style:'icon-only',attrs:'aria-label="Detail pesanan"'}):''}${button('', 'new-order',{icon:'plus',style:'icon-only',attrs:'aria-label="Pesanan baru"'})}${button('','toggle-cart',{icon:'close',style:'icon-only cart-mobile',attrs:'aria-label="Tutup pesanan"'})}</div></div>
      <div class="ticket-fields"><input aria-label="Nomor meja" id="order-table" placeholder="Meja / takeaway" value="${html(cart.table)}" maxlength="35"><input aria-label="Nama pelanggan" id="order-customer" placeholder="Nama pelanggan" value="${html(cart.customer)}" maxlength="100"><input aria-label="Nomor HP pelanggan" id="order-phone" type="tel" placeholder="Nomor HP" value="${html(cart.phone)}" maxlength="32">${button('Cek pelanggan','find-customer',{attrs:online?'':'disabled'})}</div>
      ${draftConflict?`<div class="banner">Perubahan perangkat bertabrakan. ${button('Tinjau','conflict')}</div>`:''}
      <div class="ticket-scroll">${cart.lines.length?`<ul class="ticket-list">${cart.lines.map((line,index)=>`<li class="ticket-item"><div><div class="name">${html(line.name)}${line.variant?` · ${html(line.variant)}`:''}</div><div class="note">${html(line.note||rp(line.price))}${line.note?` · ${rp(line.price)}`:''}</div><button type="button" class="link small" data-act="line-note" data-id="${index}">Catatan</button></div><div class="stack"><strong class="end small">${rp(line.price*line.qty)}</strong><div class="qty"><button type="button" aria-label="Kurangi ${html(line.name)}" data-act="qty" data-id="${index}" data-step="-1">−</button><span>${line.qty}</span><button type="button" aria-label="Tambah ${html(line.name)}" data-act="qty" data-id="${index}" data-step="1">+</button></div></div></li>`).join('')}</ul>`:empty('Belum ada item','Pilih menu untuk mulai membuat pesanan.','cart')}</div>
      <footer class="ticket-footer">${discountOptions.length?select('Diskon','order-discount',[['','Tanpa diskon'],...discountOptions.map(d=>[d.id,d.name])],cart.discountId):''}<div class="cost-lines"><div class="row between"><span>Subtotal</span><strong>${rp(values.subtotal)}</strong></div>${values.cut?`<div class="row between"><span>Diskon</span><strong>−${rp(values.cut)}</strong></div>`:''}${values.dp?`<div class="row between"><span>DP diterima</span><strong>−${rp(values.dp)}</strong></div>`:''}</div><div class="total-row final"><span>${values.dp?'Sisa tagihan':'Total'}</span><span>${rp(values.remaining)}</span></div><div class="split">${button('Kirim pesanan','send',{icon:'printer',attrs:!cart.lines.length||!openShift()||!online||sent?'disabled':''})}${button('Bayar','pay',{style:'primary',icon:'wallet',attrs:!cart.lines.length||!openShift()||!online?'disabled':''})}</div><p id="save-status" class="status-msg ${draftConflict?'error':''}">${html(lastStatus||(!online?'Draft tersimpan di perangkat':''))}</p></footer>`;
  }
  function syncCartPanel(moveFocus=false){
    const ticket=document.querySelector('#ticket');
    if(!ticket)return;
    const expanded=compactCart.matches&&cartOpen;
    const floating=document.querySelector('#cart-float');
    ticket.classList.toggle('open',expanded);
    floating.setAttribute('aria-expanded',String(expanded));
    for(const node of document.querySelectorAll('.catalog, .rail, .topbar'))node.inert=expanded;
    if(moveFocus)(expanded?ticket.querySelector('[data-act="toggle-cart"]'):floating)?.focus({preventScroll:true});
  }
  compactCart.addEventListener('change',()=>syncCartPanel(cartOpen));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&compactCart.matches&&cartOpen&&!modal.open&&document.querySelector('#ticket')){
      cartOpen=false;syncCartPanel(true);
    }
  });
  function renderTicket(){
    const target=document.querySelector('#ticket');if(!target)return;const scroll=target.querySelector('.ticket-scroll')?.scrollTop||0;
    target.innerHTML=ticketView();target.querySelector('.ticket-scroll').scrollTop=scroll;
    const floating=document.querySelector('#cart-float');if(floating)floating.innerHTML=`${sv('cart','small-icon')}Pesanan · ${sum(cart.lines.map(line=>line.qty))}`;
  }
  function historyTools(kind){
    if(!canReview())return '';
    const history=histories[kind],[from,to]=history?[history.from,history.to]:reportDates('month');
    return `<form class="toolbar date-toolbar" id="records-filter" data-kind="${kind}">${field('Dari','from','date',from,'required')}${field('Sampai','to','date',to,'required')}<button class="btn" type="submit">Lihat riwayat</button>${history?button('Kembali ke catatan terkini','records-clear',{attrs:`data-id="${kind}"`}):''}</form>`;
  }
  function historyNavigation(kind){
    const history=histories[kind];if(!history?.rows)return '';
    const {total,offset,rows}=history;
    return `<div class="toolbar history-nav"><span class="muted small">${total?`${offset+1}–${offset+rows.length} dari ${total} catatan`:'0 catatan'}</span>${offset?button('Sebelumnya','records-page',{attrs:`data-id="${kind}" data-offset="${Math.max(0,offset-60)}"`}):''}${offset+rows.length<total?button('Berikutnya','records-page',{attrs:`data-id="${kind}" data-offset="${offset+60}"`}):''}</div>`;
  }
  function recordById(kind,id){return state[kind]?.find(entry=>entry.id===id)||histories[kind]?.rows.find(entry=>entry.id===id);}
  async function loadRecords(kind,from,to,offset=0){
    const session=token;
    const result=await request(`/api/records?${new URLSearchParams({kind,from,to,offset})}`);
    if(session!==token)return;
    histories[kind]=result;renderApp();
  }
  async function loadCashSessions(offset=0){
    const session=token;
    try {
      const result=await request(`/api/cash-sessions?${new URLSearchParams({offset})}`);
      if(token!==session||current!=='cash-report')return;
      histories.cash=result;
    }catch(error){
      if(error.sessionChanged||token!==session||current!=='cash-report')return;
      histories.cash={error:error.message};
    }
    renderApp();
  }
  function cashReportPage(){
    const history=histories.cash;
    let content='<p class="muted" role="status">Memuat sesi laci…</p>';
    if(history?.error)content=`<p class="modal-error" role="alert">${html(history.error)}</p>`;
    if(history?.rows)content=table(['Sesi ditutup','Tunai','QRIS','Debit','Pengeluaran','Uang aktual','Selisih',''],history.rows.map(shift=>[
      formatDate(shift.closed,{dateStyle:'short',timeStyle:'short'}),rp(shift.totals.Tunai),rp(shift.totals.QRIS),rp(shift.totals.Debit),rp(shift.expense),rp(shift.actual),rp(shift.difference),
      button('Detail sesi','cash-report-detail',{attrs:`data-id="${html(shift.id)}"`}),
    ]),'Belum ada sesi laci yang kamu buka dan sudah ditutup.',true)+historyNavigation('cash');
    return `<section class="page">${pageHead('Laporan Kasir','Riwayat sesi laci yang kamu buka dan sudah ditutup.',button('Muat ulang','cash-report-refresh',{icon:'refresh'}))}${content}</section>`;
  }
  function ordersPage(){
    const items=histories.orders?.rows||[...(state.orders||[])].sort((a,b)=>b.updated-a.updated);
    const drafts=canCash()?Object.values(localDrafts()).sort((a,b)=>b.localUpdated-a.localUpdated):[];
    const local=drafts.length?`<div class="spacer"></div><h2>Draft di tablet ini</h2><div class="spacer"></div>${table(['Meja','Pelanggan','Item',''],drafts.map(entry=>[html(entry.table||'Takeaway'),html(entry.customer||'—'),sum(entry.lines.map(line=>line.qty)),button('Lanjutkan draft','local-order',{attrs:`data-id="${html(entry.id)}"`})]))}`:'';
    return `<section class="page">${pageHead('Pesanan',canCash()?'Lihat draft bersama, pesanan aktif, dan transaksi hari ini.':'Pantau transaksi dan pesanan yang sedang dikerjakan.',canCash()?button('Pesanan baru','new-order',{icon:'plus',style:'primary'}):'')}${historyTools('orders')}${table(['Nomor','Meja / pelanggan','Status','Kasir','Total',''],items.map(item=>[
      `<strong>#${item.number}</strong><br><span class="small muted">${formatDate(item.updated,{dateStyle:'short',timeStyle:'short'})}</span>`,`${html(item.table)}${item.customer?`<br><span class="small muted">${html(item.customer)}</span>`:''}`,pill(statusLabels[item.status],['cancelled','refunded'].includes(item.status)?'bad':''),html(item.by),rp(item.total),
      canCash()&&['draft','sent'].includes(item.status)?button('Buka','open-order',{attrs:`data-id="${html(item.id)}"`}):button('Detail','order-detail',{attrs:`data-id="${html(item.id)}"`}),
    ]),'Belum ada pesanan',true)}${historyNavigation('orders')}${local}</section>`;
  }
  function reservationsPage(){
    const items=histories.reservations?.rows||[...(state.reservations||[])].sort((a,b)=>b.created-a.created);
    return `<section class="page">${pageHead('Reservasi',canCash()?'Kelola pesanan, pelanggan, dan DP.':'Lihat reservasi, pelanggan, dan DP.',canCash()?button('Reservasi baru','new-booking',{icon:'plus',style:'primary'}):'')}${historyTools('reservations')}${table(['Pelanggan','Waktu','Meja','DP','Status',''],items.map(item=>[
      `<b>${html(item.customer)}</b><br><span class="muted small">${html(item.phone)}</span>`,`${html(item.date)} ${html(item.time)}`,html(item.table||'—'),`${rp(item.deposit)} <span class="small muted">${html(item.method)}</span>`,pill(statusLabels[item.status],item.status==='cancelled'?'bad':''),
      canCash()&&item.status==='booked'?`<div class="row wrap">${button('Buka pesanan','booking-open',{attrs:`data-id="${html(item.id)}"`})}${button('Batalkan','booking-cancel',{style:'danger',attrs:`data-id="${html(item.id)}"`})}</div>`:button('Detail','booking-detail',{attrs:`data-id="${html(item.id)}"`}),
    ]),'Belum ada reservasi',true)}${historyNavigation('reservations')}</section>`;
  }
  function stockPage(){
    const items=(state.products||[]).filter(item=>item.track),low=items.filter(item=>item.stock<=item.minimum).length;
    const movements=histories.stock?.rows||(state.stock||[]).slice(0,40);
    return `<section class="page">${pageHead('Inventori','Stok masuk, stok keluar, dan batas minimum per produk.')}<div class="metric-grid">${metric('Produk dipantau',items.length)}${metric('Mencapai batas minimum',low)}</div>
      ${table(['Produk','Kategori','Stok','Ditahan','Tersedia','Minimum','Status',...(canStock()?['']:[])],items.map(item=>[html(item.name),html(item.category),`${item.stock} ${html(item.unit)}`,item.reserved||0,item.available??item.stock,item.minimum,pill(item.stock<=item.minimum?'Stok rendah':'Tersedia',item.stock<=item.minimum?'warn':''),...(canStock()?[button('Catat stok','stock-move',{attrs:`data-id="${html(item.id)}"`})]:[])]),'Belum ada produk yang dipantau')}
      <div class="spacer"></div><h2>Riwayat stok</h2><div class="spacer"></div>${historyTools('stock')}${table(['Waktu','Produk','Perubahan','Sisa','Alasan','Petugas'],movements.map(item=>[formatDate(item.ts,{dateStyle:'short',timeStyle:'short'}),html(item.name),`${item.value>0?'+':''}${item.value}`,item.remaining,html(item.reason),html(item.by)]),'Belum ada pergerakan stok')}${historyNavigation('stock')}</section>`;
  }
  function attendancePage(){
    const mine=(state.attendance||[]).find(entry=>entry.userId===state.user.id&&!entry.checkOut);
    const today=(state.attendance||[]).find(entry=>entry.userId===state.user.id&&entry.date===info.date);
    const planned=(state.schedule||[]).find(entry=>entry.userId===state.user.id&&entry.date===info.date);
    const canClock=mine||planned?.slot&&!today;
    const portal=info.portal&&/^https?:\/\//.test(info.portal)?`<a class="btn" href="${html(info.portal)}">Buka portal crew</a>`:'';
    const entries=histories.attendance?.rows||[...(state.attendance||[])].sort((a,b)=>b.checkIn-a.checkIn).slice(0,120);
    const now=info.date||'';
    return `<section class="page">${pageHead('Absensi',canReview()?'Jadwal crew, foto absensi, dan rekap lembur.':'Jadwal dan catatan absensi crew.',`${portal}${canOperate()?button('Jadwal bulanan','monthly',{icon:'calendar'}):''}${canOperate()?button('Koreksi manual','attendance-correct'):!isOwner()?button('Tukar jadwal','swap',{icon:'calendar'}):''}`)}
      ${!isOwner()&&(!canOperate()||planned||mine)?`<div class="panel screen-body stack"><div class="row between wrap"><div><div class="eyebrow">Jadwal hari ini</div><h2>${planned?.slot?html(planned.slot):'Belum ada jadwal'}</h2></div>${button(mine?'Absen pulang':'Absen masuk','clock',{style:'primary',icon:'camera',attrs:!canClock||!online?'disabled':''})}</div>${mine||today?`<div class="row wrap"><span class="pill">Masuk ${clock((mine||today).checkIn)}</span><span class="pill">Target pulang ${clock((mine||today).target)}</span>${today?.checkOut?pill(`Pulang ${clock(today.checkOut)}`):''}</div>`:''}</div><div class="spacer"></div>`:''}
      <h2>Riwayat absensi</h2><div class="spacer"></div>${historyTools('attendance')}${table([...(canReview()?['Crew']:[]),'Tanggal','Jadwal','Masuk','Pulang','Denda','Lembur',...(canReview()?['']:[])],entries.map(item=>[
        ...(canReview()?[html(nameOf(item.userId))]:[]),item.date,item.slot,clock(item.checkIn),clock(item.checkOut),item.fine?rp(item.fine):'—',item.overtime?pill(`${item.overtime} menit${item.approved?' · Sah':''}`,item.approved?'':'warn'):'—',
        ...(canReview()?[button('Detail','attendance-detail',{attrs:`data-id="${html(item.id)}"`})]:[]),
      ]),'Belum ada catatan absensi')}
      <div class="spacer"></div><h2>Jadwal ${canReview()?'crew':'saya'}</h2><div class="spacer"></div>${table([...(canReview()?['Crew']:[]),'Tanggal','Jam mulai'],(state.schedule||[]).filter(item=>item.date>=now).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,50).map(item=>[...(canReview()?[html(nameOf(item.userId))]:[]),item.date,item.slot||'Libur']),'Belum ada jadwal ke depan')}
      ${state.swaps?.length?`<div class="spacer"></div><h2>Pertukaran jadwal</h2><div class="spacer"></div>${table(['Crew','Jadwal yang ditukar','Status',''],state.swaps.map(entry=>[
        `${html(nameOf(entry.userId))} ↔ ${html(nameOf(entry.targetId))}`,`${entry.date} · ${entry.first} / ${entry.targetDate} · ${entry.second}`,pill(statusLabels[entry.status]),
        !isOwner()&&((entry.status==='requested'&&entry.targetId===state.user.id)||(entry.status==='confirmed'&&canOperate()))?`<div class="row">${button('Setujui','swap-review',{attrs:`data-id="${html(entry.id)}" data-approve="true"`})}${button('Tolak','swap-review',{style:'danger',attrs:`data-id="${html(entry.id)}"`})}</div>`:'',
      ]))}`:''}</section>`;
  }
  function reportDates(range){
    const to=info.date||new Date().toISOString().slice(0,10);
    const point=new Date(`${to}T12:00:00Z`);
    if(range==='week')point.setUTCDate(point.getUTCDate()-6);if(range==='month')point.setUTCDate(1);
    return [point.toISOString().slice(0,10),to];
  }
  function reportsPage(){
    const result=reportData,[from,to]=result?[result.from,result.to]:reportDates('today');
    return `<section class="page">${pageHead('Laporan','Penjualan per produk dan ringkasan laci kasir.',result?button('Unduh CSV','report-export',{icon:'download'}):'')}
      <form class="toolbar date-toolbar" id="report-filter">${field('Dari','from','date',from,'required')}${field('Sampai','to','date',to,'required')}<button class="btn primary" type="submit">Tampilkan</button>${['today','week','month'].map((id,i)=>button(['Hari ini','7 hari','Bulan ini'][i],'report-range',{attrs:`data-id="${id}"`})).join('')}</form>
      ${result?`<div class="metric-grid">${metric('Penjualan',rp(result.sales))}${metric('Refund',rp(result.refunds))}${metric('Omzet bersih',rp(result.net))}${metric('Transaksi',result.count)}</div>${table(['Produk','Jumlah terjual','Jumlah refund','Omzet bersih'],result.products.map(item=>[html(item.name),item.qty,item.returned,rp(item.total)]),'Belum ada penjualan pada periode ini')}<div class="spacer"></div><h2>Tutup kasir</h2><div class="spacer"></div>${table(['Sesi','Modal','Tunai','QRIS','Debit','Pengeluaran','Uang aktual','Selisih',''],result.shifts.map(shift=>[formatDate(shift.closed||shift.created,{dateStyle:'short',timeStyle:'short'}),rp(shift.opening),rp(shift.totals.Tunai),rp(shift.totals.QRIS),rp(shift.totals.Debit),rp(shift.expense),shift.actual===undefined?'—':rp(shift.actual),shift.difference===null?'—':rp(shift.difference),button('Detail','shift-detail',{attrs:`data-id="${html(shift.id)}"`})]),'Belum ada sesi dalam periode ini')}`:empty('Pilih periode laporan','Pilih rentang tanggal dan tekan Tampilkan.','chart')}</section>`;
  }
  function settingsPage(){
    const editable=canOperate()&&!info.cloud;
    const sections=[['products','Produk'],['discounts','Diskon'],['users','Akun'],['audit','Riwayat perubahan']];
    if(!info.cloud)sections.splice(3,0,['devices','Perangkat']);
    if(!sections.some(([key])=>key===section))section=sections[0][0];
    const add=(label,action)=>editable?`<div class="toolbar">${button(label,action,{icon:'plus',style:'primary'})}</div>`:'';
    const edit=(action,id)=>editable?[button('Edit',action,{attrs:`data-id="${html(id)}"`})]:[];
    const last=editable?['']:[];
    let body='';
    if(section==='products')body=`${add('Tambah produk','edit-product')}${table(['Produk','Kategori','Harga','Cetak','Status',...last],(state.products||[]).map(p=>[
      `<b>${html(p.name)}</b><br><span class="muted small">${html(p.sku||p.unit)}</span>`,html(p.category),rp(p.price),html({bar:'Bar',kitchen:'CO · Kitchen',pizza:'Pizza Maker',none:'CO · Checker dan Captain'}[p.route]),pill(p.active?'Aktif':'Nonaktif'),...edit('edit-product',p.id),
    ]),'Belum ada produk')}`;
    if(section==='discounts')body=`${add('Tambah diskon','edit-discount')}${table(['Diskon','Nilai','Status',...last],(state.discounts||[]).map(item=>[html(item.name),item.type==='percent'?`${item.value}%`:rp(item.value),pill(item.active?'Aktif':'Nonaktif'),...edit('edit-discount',item.id)]),'Belum ada diskon')}`;
    if(section==='users')body=`${add('Tambah akun','edit-user')}${table(['Nama','Username','Akses','Status',...last],(state.users||[]).map(item=>[html(item.name),html(item.username),html(item.roles.map(role=>roleLabels[role]).join(', ')),pill(item.active?'Aktif':'Nonaktif'),...(editable&&item.roles.includes('admin')?['']:edit('edit-user',item.id))]),'Belum ada akun')}`;
    if(section==='devices')body=`<div class="page-grid"><div class="panel stack"><h3>Tablet dan printer</h3><p class="muted">Empat tujuan cetak outlet meliputi Kasir, Bar, CO, dan Pizza Maker.</p>${editable&&deviceBridge?`${button('Atur koneksi tablet','device-setup',{icon:'gear'})}${button('Atur tujuan printer','printer-map',{icon:'printer'})}`:''}</div><div class="panel stack"><h3>Antrean cetak</h3><p class="muted">Lihat tiket yang menunggu dan status pengirimannya.</p>${button('Buka antrean printer','printers',{icon:'printer'})}</div></div>`;
    if(section==='audit')body=historyTools('audit')+table(['Waktu','Akun','Tindakan','Alasan'],(histories.audit?.rows||state.audit||[]).map(item=>[formatDate(item.ts,{dateStyle:'short',timeStyle:'short'}),html(item.user),html({'schedule.set':'Atur jadwal','schedule.review':'Tinjau pertukaran','order.cancel':'Batalkan pesanan','order.refund':'Refund penjualan','booking.cancel':'Batalkan reservasi','attendance.review':'Tinjau absensi','catalog.product':'Ubah produk','catalog.discount':'Ubah diskon','admin.user':'Ubah akses akun'}[item.action]||item.action),html(item.reason)]),'Belum ada perubahan')+historyNavigation('audit');
    return `<section class="page">${pageHead(isOwner()?'Data outlet':'Pengaturan',editable?'Kelola data dan akses operasional Maison.':'Lihat katalog, akun, dan riwayat perubahan outlet.')}${isOwner()&&state.needsOperations&&deviceBridge?`<div class="banner">Tablet ini memakai aktivasi lama. ${button('Aktifkan Admin Operasional','legacy-ops-setup')}</div>`:''}<div class="subnav">${sections.map(([key,label])=>`<button class="chip ${key===section?'selected':''}" type="button" data-act="section" data-id="${key}">${label}</button>`).join('')}</div>${body}</section>`;
  }
  function showModal(title,body,handler,options={}){
    if(modal.open){stopCamera();modal.close();}
    modalAttempt=new Map();
    returnFocus=document.activeElement;
    modal.classList.toggle('wide',Boolean(options.wide));
    modalContent.innerHTML=`<div class="modal-inner"><header class="modal-head"><div><h2 id="dialog-title">${title}</h2>${options.detail?`<p>${options.detail}</p>`:''}</div>${button('','close',{icon:'close',style:'icon-only',attrs:'aria-label="Tutup dialog"'})}</header>${handler?`<form id="dialog-form">${body}<div class="modal-error hide" role="alert"></div><div class="modal-actions">${button('Kembali','close')}<button class="btn primary" type="submit">${options.submit||'Simpan'}</button></div></form>`:body}</div>`;
    modal.showModal();
    if(handler)modalContent.querySelector('form').addEventListener('submit',async(event)=>{
      event.preventDefault();if(submitting)return;submitting=true;
      const form=event.currentTarget,warning=form.querySelector('.modal-error'),submit=form.querySelector('button[type=submit]');
      warning.classList.add('hide');submit.disabled=true;
      try {await handler(new FormData(form));if(form.isConnected&&!options.keep)modal.close();}
      catch(error){if(!error.sessionChanged){if(form.isConnected){warning.textContent=error.message;warning.classList.remove('hide');}else toast(error.message,true);}}
      finally {submitting=false;submit.disabled=false;}
    });
  }
  modal.addEventListener('close',()=>{if(!modal.open){stopCamera();returnFocus?.focus?.();}});
  const stopCamera=()=>{stream?.getTracks().forEach(track=>track.stop());stream=null;};
  function productInfo(productId){return state.products?.find(item=>item.id===productId);}
  function appendLine(item,variant='',note='',qty=1){
    const option=item.variants.find(v=>v.name===variant);
    const existing=cart.lines.find(line=>line.productId===item.id&&(line.variant||'')===variant&&(line.note||'')===note);
    if(existing)existing.qty+=qty;else cart.lines.push({productId:item.id,name:item.name,price:option?.price??item.price,route:item.route,variant,note,qty});
    touch();
  }
  async function newOrder(){
    if(cart?.lines.length&&draftChanged){if(online&&!draftConflict)await flushDraft();else if(!saveLocal())throw Error('Draft tidak dapat disimpan di perangkat.');}
    clearTimeout(saveTimer);cart=blankCart();draftChanged=false;draftConflict=false;lastStatus='';saveLocal();current='pos';renderApp();
  }
  async function openOrder(order){
    if(!order)throw Error('Pesanan tidak tersedia.');
    if(cart?.id!==order.id&&cart?.lines.length&&draftChanged){if(online&&!draftConflict)await flushDraft();else if(!saveLocal())throw Error('Draft tidak dapat disimpan di perangkat.');}
    clearTimeout(saveTimer);loadCart(order);current='pos';cartOpen=true;modal.close();renderApp();
  }
  async function dispatch(type,data,success){
    const content=JSON.stringify([type,data]);
    const pending=submitting?modalAttempt:null;
    if(pending&&!pending.has(content))pending.set(content,`op-${id()}`);
    const {value}=await act(type,data,pending?.get(content));await refresh(false);renderApp();if(success)toast(success);return value;}
  function orderDetail(order){
    if(!order)throw Error('Pesanan tidak ditemukan.');
    const paymentRows=[...(order.dp?[['DP',rp(order.dp)]]:[]),...(order.payments||[]).map(part=>[html(part.method),rp(part.value)])];
    const details=[order.table,order.customer,order.phone].filter(Boolean).map(html).join(' · ');
    showModal(`Pesanan #${order.number}`,`<div class="row between">${pill(statusLabels[order.status])}<span>${formatDate(order.updated,{dateStyle:'short',timeStyle:'short'})}</span></div><p>${details}</p>${table(['Item','Qty','Harga'],order.lines.map(line=>[html([line.name,line.variant,line.note].filter(Boolean).join(' · ')),line.qty,rp(line.price)]))}${order.cut?`<div class="row between"><span>Diskon</span><strong>${rp(order.cut)}</strong></div>`:''}<div class="total-row final"><span>Total</span><span>${rp(order.total)}</span></div>${paymentRows.length?table(['Pembayaran','Nominal'],paymentRows):''}${order.cancelReason?`<p class="muted">Alasan: ${html(order.cancelReason)}</p>`:''}${canCash()?`<div class="row wrap">${['draft','sent'].includes(order.status)?button('Batalkan pesanan','order-cancel',{style:'danger',attrs:`data-id="${html(order.id)}"`}):''}${order.status==='paid'?button('Refund penuh','order-refund',{style:'danger',attrs:`data-id="${html(order.id)}"`}):''}</div>`:''}`);
  }
  function cashDialog(snapshot){
    const shift=snapshot||openShift();
    if(!shift&&!canCash()){showModal('Laci kasir',empty('Belum ada sesi kasir',''));return;}
    if(!shift){showModal('Buka laci kasir',moneyField('Modal awal tunai','opening',0),async form=>{await dispatch('shift.open',{opening:Number(form.get('opening'))},'Laci dibuka.');},{submit:'Buka laci'});return;}
    const dateTime={dateStyle:'short',timeStyle:'short'};
    const metadata=`Dibuka ${formatDate(shift.created,dateTime)} oleh ${html(shift.by)}${shift.closed?`<br>Ditutup ${formatDate(shift.closed,dateTime)} oleh ${html(shift.closedBy)}`:''}`;
    const expenses=table(['Waktu','Keperluan','Nominal','Dicatat oleh'],shift.expenses.map(item=>[formatDate(item.ts,dateTime),html(item.note),rp(-item.value),html(item.user)]),'Belum ada pengeluaran.',true);
    showModal(snapshot?'Detail sesi laci':'Laci kasir',`<div class="metric-grid">${metric('Modal awal',rp(shift.opening))}${metric('Kas semestinya',rp(shift.expected))}${metric('Pengeluaran',rp(shift.expense))}</div>${shift.actual!==undefined?`<div class="row between wrap"><span>Uang aktual ${rp(shift.actual)}</span><strong>Selisih ${rp(shift.difference)}</strong></div>`:''}${table(['Cara bayar','Total bersih'],labels.map(label=>[label,rp(shift.totals[label])]))}<h3>Rincian pengeluaran</h3>${expenses}${canCash()&&!snapshot?`<div class="row wrap">${button('Catat pengeluaran','cash-expense',{icon:'wallet'})}${button('Tutup kasir','cash-close',{style:'primary'})}</div>`:''}`,null,{detail:metadata});
  }
  async function sendCurrent(){
    await flushDraft();
    const input=orderInput();const key=`send-${input.id}-${input.version}-${draftFingerprint(input)}`;
    const {value}=await act('order.send',input,key);loadCart(value);
    await refresh(false);renderApp();toast('Pesanan dikirim ke antrean cetak.');
  }
  async function paymentDialog(){
    await flushDraft();
    if(cart.status!=='sent'||orderChanges())await sendCurrent();
    const {remaining,dp}=totals();
    showModal('Pembayaran',`<div class="total-row final"><span>Sisa tagihan</span><span>${rp(remaining)}</span></div>${dp?`<p class="small muted">DP sudah diterima ${rp(dp)}.</p>`:''}${labels.map((label,index)=>moneyField(label.toUpperCase(),label,index===0?remaining:0)).join('')}<div class="panel small" id="pay-diff">Jumlah pembayaran ${rp(remaining)}.</div>`,async form=>{
      const input={id:cart.id,version:cart.version,payments:labels.map(method=>({method,value:Number(form.get(method)||0)}))};
      const {value}=await act('order.pay',input,`pay-${cart.id}-${cart.version}-${draftFingerprint(input)}`);
      cart=blankCart();cartOpen=false;lastStatus='';draftChanged=false;saveLocal();await refresh(false);renderApp();
      if(compactCart.matches)returnFocus=document.querySelector('#cart-float');
      toast(`Pesanan #${value.number} lunas. Nota masuk antrean printer Kasir.`);
    },{submit:'Selesaikan pembayaran',detail:'Isi jumlah per metode setelah pembayaran diterima.'});
    const form=modalContent.querySelector('form');form.addEventListener('input',()=>{
      const data=new FormData(form),value=sum(labels.map(label=>Number(data.get(label)||0))),diff=remaining-value;
      modalContent.querySelector('#pay-diff').textContent=diff===0?`Jumlah pembayaran ${rp(value)}.`:diff>0?`Kurang ${rp(diff)}.`:`Lebih ${rp(-diff)}.`;
    });
  }
  function bookingDialog(){
    const products=(state.products||[]).filter(item=>item.active);
    if(!products.length)throw Error('Tambahkan produk sebelum membuat reservasi.');
    let items=[];
    showModal('Reservasi baru',`${field('Nama pelanggan','customer','text','','required')}${field('Nomor HP','phone','tel','','required')}
      <div class="field-row">${field('Tanggal','date','date',info.date,'required')}${field('Jam','time','time')}</div>${field('Meja','table')}
      <div class="row">${select('Produk reservasi','product',products.map(item=>[item.id,item.name]))}${button('Tambah','booking-item-add',{icon:'plus'})}</div><div id="booking-items"></div>
      <div class="field-row">${moneyField('DP diterima','deposit',0)}${select('Metode DP','method',labels.map(label=>[label,label]),'Tunai')}</div>`,async form=>{
      await dispatch('booking.create',{customer:form.get('customer'),phone:form.get('phone'),date:form.get('date'),time:form.get('time'),table:form.get('table'),deposit:Number(form.get('deposit')),method:form.get('method'),lines:items},'Reservasi disimpan.');
    });
    const container=modalContent.querySelector('#booking-items');
    const draw=()=>{container.innerHTML=items.length?table(['Menu','Varian','Jumlah',''],items.map((line,index)=>{
      const item=productInfo(line.productId);
      return [html(item.name),item.variants.length?`<select aria-label="Varian ${html(item.name)}" data-booking-variant="${index}"><option value="">Standar</option>${item.variants.map(v=>`<option ${line.variant===v.name?'selected':''}>${html(v.name)}</option>`).join('')}</select>`:'—',`<input type="number" min="1" max="999" value="${line.qty}" data-booking-qty="${index}" aria-label="Jumlah ${html(item.name)}">`,`<button type="button" class="btn danger" data-booking-remove="${index}" aria-label="Hapus ${html(item.name)}">×</button>`];
    })):empty('Tambahkan item reservasi','');};
    draw();
    modalContent.querySelector('[data-act=booking-item-add]').addEventListener('click',event=>{
      event.stopPropagation();const productId=modalContent.querySelector('[name=product]').value;
      const existing=items.find(line=>line.productId===productId&&!line.variant);
      if(existing)existing.qty++;else items.push({productId,qty:1,variant:'',note:''});draw();
    });
    container.addEventListener('click',event=>{const node=event.target.closest('[data-booking-remove]');if(node){items.splice(Number(node.dataset.bookingRemove),1);draw();}});
    container.addEventListener('change',event=>{const {bookingQty,bookingVariant}=event.target.dataset;if(bookingQty!==undefined)items[bookingQty].qty=Number(event.target.value);if(bookingVariant!==undefined)items[bookingVariant].variant=event.target.value;});
  }
  function editProduct(entry){
    const item=entry||{};
    showModal(entry?'Edit produk':'Produk baru',`${field('Nama produk','name','text',item.name,'required')}<div class="field-row">${field('Kategori','category','text',item.category,'required')}${field('SKU','sku','text',item.sku)}</div><div class="field-row">${moneyField('Harga dasar','price',item.price)}${field('Satuan','unit','text',item.unit||'porsi')}</div>${select('Tujuan cetak tambahan','route',[['kitchen','CO · Kitchen'],['bar','Bar'],['pizza','Pizza Maker'],['none','Hanya checker dan captain order']],item.route||'kitchen')}
        <div class="field-row">${moneyField('Stok minimum','minimum',item.minimum||0)}<div class="checks">${check('Pantau stok','track',item.track!==false)}${check('Produk aktif','active',item.active!==false)}</div></div>
        ${textarea('Varian, satu per baris. Contoh Ukuran besar | 35000','variants',(item.variants||[]).map(v=>`${v.name} | ${v.price}`).join('\n'))}`,async form=>{
      const variants=String(form.get('variants')).split('\n').filter(line=>line.trim()).map(line=>{const [name,price,...rest]=line.split('|');if(!price?.trim()||rest.length)throw Error('Gunakan format Nama | Harga untuk setiap varian.');return {name:name.trim(),price:Number(price.trim())};});
      await dispatch('catalog.product',{id:item.id,name:form.get('name'),category:form.get('category'),sku:form.get('sku'),unit:form.get('unit'),price:Number(form.get('price')),minimum:Number(form.get('minimum')),route:form.get('route'),variants,active:form.has('active'),track:form.has('track')},'Produk disimpan.');
    });
  }
  function editDiscount(entry){
    const item=entry||{};
    showModal(entry?'Edit diskon':'Diskon baru',`${field('Nama diskon','name','text',item.name,'required')}${select('Jenis diskon','type',[['percent','Persentase'],['amount','Nominal rupiah']],item.type||'percent')}${moneyField('Nilai','value',item.value)}${check('Diskon aktif','active',item.active!==false)}`,async form=>{
      await dispatch('catalog.discount',{id:item.id,name:form.get('name'),type:form.get('type'),value:Number(form.get('value')),active:form.has('active')},'Diskon disimpan.');
    });
  }
  function editUser(entry){
    const item=entry||{},admin=item.roles?.includes('admin');
    const exclusive=['operations','cashier'],selectable=[...exclusive,'crew','stock'];
    showModal(entry?'Edit akun':'Akun baru',`${field('Nama','name','text',item.name,'required')}${field('Username','username','text',item.username,'required autocomplete="off"')}${field(entry?'Kata sandi baru (opsional)':'Kata sandi','password','password','',`minlength="10" autocomplete="new-password" ${entry?'':'required'}`)}<div class="checks">${admin?pill('Owner'):selectable.map(role=>check(roleLabels[role],role,item.roles?.includes(role))).join('')}${admin?'':check('Akun aktif','active',item.active!==false)}</div>`,async form=>{
      await dispatch('admin.user',{id:item.id,name:form.get('name'),username:form.get('username'),password:form.get('password'),roles:admin?['admin']:selectable.filter(role=>form.has(role)),active:admin||form.has('active')},'Akun disimpan.');
    });
    const editor=modalContent.querySelector('form');
    editor.addEventListener('change',event=>{
      const selected=event.target;
      if(!selected.checked||!selectable.includes(selected.name))return;
      for(const role of selectable)if(role!==selected.name&&(exclusive.includes(role)||exclusive.includes(selected.name)))editor.elements[role].checked=false;
    });
  }
  function scheduleDialog(){
    const people=(state.staff||[]).filter(item=>item.active&&item.id!==state.user.id);
    if(!people.length)throw Error('Tambahkan akun crew terlebih dahulu.');
    const times=[['08:00','08.00'],['10:00','10.00'],['12:00','12.00'],['13:00','13.00'],['','Libur']];
    const chosen=new Set();
    showModal('Jadwal bulanan',`<div class="field-row">${select('Crew','userId',people.map(item=>[item.id,item.name]))}${field('Bulan','month','month',info.date?.slice(0,7),'required')}</div>${select('Terapkan jam','slot',times)}<div id="month-grid" class="calendar-grid"></div><span class="small muted" id="month-count">Pilih tanggal pada kalender.</span>`,async form=>{
      const assignments=[...chosen].map(date=>({date,userId:form.get('userId'),slot:form.get('slot')}));
      await dispatch('schedule.set',{assignments},'Jadwal bulanan disimpan.');
    },{wide:true,detail:'Pilih satu atau beberapa tanggal untuk jam yang sama.'});
    const form=modalContent.querySelector('form'),grid=form.querySelector('#month-grid');
    const draw=()=>{
      const ym=form.elements.month.value, others=state.schedule.filter(entry=>entry.userId===form.elements.userId.value);
      if(!/^\d{4}-\d\d$/.test(ym)){grid.innerHTML='';return;}
      const [y,m]=ym.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate(), start=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;
      grid.innerHTML=['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(day=>`<span class="eyebrow">${day}</span>`).join('')+'<span></span>'.repeat(start)+Array.from({length:days},(_,i)=>{
        const date=`${ym}-${String(i+1).padStart(2,'0')}`,entry=others.find(value=>value.date===date);
        return `<button type="button" data-day="${date}" class="${chosen.has(date)?'selected':''}" aria-pressed="${chosen.has(date)}"><strong>${i+1}</strong><span>${entry?entry.slot||'Libur':'—'}</span></button>`;
      }).join('');
      form.querySelector('#month-count').textContent=chosen.size?`${chosen.size} tanggal dipilih.`:'Pilih tanggal pada kalender.';
    };
    draw();form.addEventListener('change',event=>{if(['userId','month'].includes(event.target.name)){chosen.clear();draw();}});
    grid.addEventListener('click',event=>{const target=event.target.closest('[data-day]');if(target){const {day}=target.dataset;if(chosen.has(day))chosen.delete(day);else chosen.add(day);draw();}});
  }
  function localDateTime(timestamp){
    if(!timestamp)return '';
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:info.timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(timestamp);
    const p=Object.fromEntries(parts.map(({type,value})=>[type,value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  }
  function outletTime(value){
    if(!value)return null;
    const nominal=Date.parse(`${value}:00Z`),timeAsLocal=localDateTime(nominal), difference=Date.parse(`${timeAsLocal}:00Z`)-nominal;
    return nominal-difference;
  }
  function attendanceCorrect(entry){
    const people=(state.staff||[]).filter(item=>item.active&&item.id!==state.user.id),base=entry||{};
    showModal('Koreksi absensi',`${entry?`<p class="muted">${html(nameOf(base.userId))} · ${html(base.date)}</p>`:select('Crew','userId',people.map(item=>[item.id,item.name]))}${select('Jam jadwal','slot',['08:00','10:00','12:00','13:00'].map(value=>[value,value]),base.slot||'08:00')}${field('Waktu masuk outlet','checkIn','datetime-local',localDateTime(base.checkIn),'required')}${field('Waktu pulang outlet','checkOut','datetime-local',localDateTime(base.checkOut))}${textarea('Alasan koreksi','reason',base.correction)}`,async form=>{
      await dispatch('attendance.review',{id:base.id,userId:form.get('userId'),date:String(form.get('checkIn')).slice(0,10),slot:form.get('slot'),checkIn:outletTime(form.get('checkIn')),checkOut:outletTime(form.get('checkOut')),reason:form.get('reason')},'Koreksi disimpan.');
    });
  }
  async function clockDialog(){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Buka aplikasi Android atau portal HTTPS untuk mengakses kamera.');
    const open=state.attendance.find(entry=>entry.userId===state.user.id&&!entry.checkOut),direction=open?'out':'in';
    let photo='';
    showModal(open?'Foto absen pulang':'Foto absen masuk',`<div class="camera"><video id="selfie-video" autoplay playsinline muted></video><img id="selfie-result" class="hide" alt="Foto absensi"></div><div class="row">${button('Ambil foto','capture-photo',{icon:'camera',attrs:'id="capture-photo" disabled'})}<span class="small muted" id="camera-state">Membuka kamera…</span></div>`,async()=>{
      if(!photo)throw Error('Ambil foto terlebih dahulu.');
      const value=await dispatch('attendance.clock',{direction,photo},'Absensi tersimpan.');
      toast(direction==='in'?`Absen masuk ${clock(value.checkIn)}. Target pulang ${clock(value.target)}.`:`Absen pulang ${clock(value.checkOut)}.`);
    },{detail:'Foto tersedia bagi Owner dan Admin Operasional.',submit:'Kirim absensi'});
    const video=modalContent.querySelector('#selfie-video'),capture=modalContent.querySelector('#capture-photo'),label=modalContent.querySelector('#camera-state');
    capture.addEventListener('click',event=>{
      event.stopPropagation();if(!video.videoWidth)return;const canvas=document.createElement('canvas');
      const width=Math.min(video.videoWidth,720);canvas.width=width;canvas.height=Math.round(width*video.videoHeight/video.videoWidth);
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);photo=canvas.toDataURL('image/jpeg',.78);
      const image=modalContent.querySelector('#selfie-result');image.src=photo;image.classList.remove('hide');video.classList.add('hide');label.textContent='Foto siap dikirim.';
    });
    try {
      const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:720}},audio:false});
      if(!video.isConnected||!modal.open){camera.getTracks().forEach(track=>track.stop());return;}
      stream=camera;video.srcObject=camera;await video.play();capture.disabled=false;label.textContent='Posisikan wajah di dalam bingkai.';
    }catch{label.textContent='Kamera tidak dapat dibuka. Periksa izin kamera pada perangkat.';}
  }
  function reportCSV(){
    if(!reportData)return;
    const cell=(value)=>{let text=String(value);if(typeof value==='string'&&/^\s*[=+\-@]/.test(text))text=`'${text}`;return `"${text.replace(/"/g,'""')}"`;};
    const rows=[['Produk','Jumlah terjual','Jumlah refund','Omzet bersih'],...reportData.products.map(item=>[item.name,item.qty,item.returned,item.total])];
    const blob=new Blob(['\uFEFF',rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download=`maison-${reportData.from}-${reportData.to}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  async function loadReport(from,to){
    const session=token,result=await request(`/api/report?${new URLSearchParams({from,to})}`);
    if(hasLoggedOut||token!==session)return;
    reportData=result;renderApp();
  }
  const printPromises=new Map();
  globalThis.maisonPrintResult=(id,result)=>{const handler=printPromises.get(id);if(handler){printPromises.delete(id);handler(result);}};
  function nativePrint(job,device){
    return new Promise(resolve=>{
      const ticketId=`print-${id()}`;const timeout=setTimeout(()=>{printPromises.delete(ticketId);resolve({status:'unknown',error:'Waktu tunggu printer habis.'});},25000);
      printPromises.set(ticketId,result=>{clearTimeout(timeout);resolve(result);});
      try {deviceBridge.printTicket(JSON.stringify({id:ticketId,address:device,title:job.title,outlet:state.outlet,content:job.content}));}
      catch(error){globalThis.maisonPrintResult(ticketId,{status:'failed',error:error.message});}
    });
  }
  const mappings=()=>store('maison-printers',{});
  function nativeMode(){try{return JSON.parse(deviceBridge.mode());}catch{return {};}}
  async function sendToPrinters(){
    if(!deviceBridge||printBusy||!online||nativeMode().role!=='primary'||!canCash())return;
    const session=token,map=mappings(),jobs=[...(state.tickets||[])].reverse().filter(job=>job.status==='queued'&&map[job.destination]);
    if(!jobs.length)return;
    printBusy=true;
    try {
      for(const job of jobs.slice(0,12)){
        let claimed;
        try{claimed=(await act('ticket.claim',{id:job.id,device:deviceId})).value;}
        catch(error){if(error.status===409)continue;throw error;}
        const result=await nativePrint(claimed,map[job.destination]);
        if(hasLoggedOut||session!==token)break;
        await act('ticket.finish',{id:claimed.id,device:deviceId,status:result.status,error:result.error});
        if(result.status!=='printed')toast(`Periksa printer ${station[job.destination]} di antrean cetak.`,true);
      }
    }catch(error){if(!error.sessionChanged)toast(error.message,true);}finally{printBusy=false;}
  }
  function printersDialog(){
    const priority=(job)=>['queued','sending','failed','unknown'].includes(job.status)?0:1;
    const review=(job)=>['failed','unknown'].includes(job.status)||job.status==='sending'&&Date.now()-job.claimed>30000;
    const jobs=[...(state.tickets||[])].sort((a,b)=>priority(a)-priority(b)||(priority(a)===0?a.ts-b.ts:b.ts-a.ts)).slice(0,45);
    showModal('Antrean cetak',`<div class="row wrap">${button('Segarkan','printer-refresh',{icon:'refresh'})}${deviceBridge&&canOperate()?button('Atur printer','printer-map',{icon:'gear'}):''}</div>${table(['Tujuan','Kertas','Status',''],jobs.map(job=>[
      html(station[job.destination]),`${html(job.title)}<br><span class="small muted">${clock(job.ts)}</span>`,`${pill(statusLabels[job.status],review(job)?'bad':'')}${job.error?`<div class="small muted">${html(job.error)}</div>`:''}${job.verifiedBy?`<div class="small muted">Dicek oleh ${html(job.verifiedBy)}</div>`:''}`,`<div class="row wrap">${button('Lihat','ticket-preview',{attrs:`data-id="${html(job.id)}"`})}${canCash()&&(review(job)||['printed','reviewed'].includes(job.status))?button('Cetak ulang','ticket-copy',{attrs:`data-id="${html(job.id)}"`}):''}${canCash()&&review(job)?button('Tandai tercetak','ticket-review',{attrs:`data-id="${html(job.id)}"`}):''}</div>`,
    ]),'Belum ada tiket cetak')}`,null,{wide:true,detail:'Jika hasil cetak belum pasti, cek kertas di printer. Tandai tercetak jika kertasnya sudah keluar, atau pilih cetak ulang jika belum.'});
  }
  function printerMap(){
    if(!canOperate())throw Error('Pengaturan printer hanya untuk Admin Operasional.');
    if(!deviceBridge)throw Error('Pengaturan Bluetooth tersedia di APK Maison.');
    if(nativeMode().role!=='primary')throw Error('Atur printer dari tablet utama.');
    const paired=JSON.parse(deviceBridge.pairedPrinters());if(paired.error)throw Error(paired.error);
    const values=mappings(),choices=[['','Belum dipetakan'],...paired.devices.map(device=>[device.address,`${device.name} · ${device.address}`])];
    showModal('Tujuan printer',Object.entries(station).map(([key,label])=>select(label,key,choices,values[key]||'')).join(''),async form=>{
      const mapping=Object.fromEntries(Object.keys(station).map(key=>[key,form.get(key)])),selected=Object.values(mapping).filter(Boolean);
      if(new Set(selected).size!==selected.length)throw Error('Pilih satu perangkat fisik yang berbeda untuk setiap posisi.');
      if(!put('maison-printers',mapping))throw Error('Pengaturan tidak dapat disimpan di tablet.');
      toast('Pemetaan printer disimpan.');await sendToPrinters();
    },{detail:paired.devices.length?'Bedakan alamat perangkat karena keempat modelnya sama.':'Pasangkan printer di pengaturan Bluetooth Android, lalu buka lagi menu ini.'});
  }
  app.addEventListener('input',event=>{
    const {id,value}=event.target;
    if(id==='catalog-search'){search=value;document.querySelector('#product-results').innerHTML=catalogResults();return;}
    const fieldName={'order-table':'table','order-customer':'customer','order-phone':'phone'}[id];
    if(fieldName){cart[fieldName]=value;touch(false);}
  });
  app.addEventListener('change',event=>{if(event.target.name==='order-discount'){cart.discountId=event.target.value;touch();}});
  app.addEventListener('submit',event=>{
    if(!['report-filter','records-filter'].includes(event.target.id))return;event.preventDefault();const form=new FormData(event.target);
    const load=event.target.id==='records-filter'?loadRecords(event.target.dataset.kind,form.get('from'),form.get('to')):loadReport(form.get('from'),form.get('to'));
    load.catch(error=>{if(!error.sessionChanged)toast(error.message,true);});
  });
  document.addEventListener('click',async(event)=>{
    const node=event.target.closest('[data-act]');if(!node||node.disabled)return;
    const action=node.dataset.act,key=node.dataset.id;
    try {
      switch(action){
        case 'close':modal.close();break;
        case 'home':current=landing();renderApp();break;
        case 'demo-login':if(info.demo&&demoAccounts.some(([user])=>user===key))await signIn({username:key,password:'MaisonDemo2026'});break;
        case 'device-demo':deviceBridge?.openDemo();break;
        case 'device-live':deviceBridge?.closeDemo();break;
        case 'accounts':if(canReview()){current='settings';section='users';renderApp();}break;
        case 'operational-settings':current='settings';section='products';renderApp();break;
        case 'overview-attendance':current='attendance';renderApp();break;
        case 'overview-orders':current='orders';renderApp();break;
        case 'overview-cashier':if(canCash()){current='pos';renderApp();}break;
        case 'overview-reports':current='reports';renderApp();if(!reportData&&online)await loadReport(...reportDates('today'));break;
        case 'mobile-menu':showModal('Menu',`<nav class="nav mobile-nav" aria-label="Navigasi utama">${navLinks(visibleTabs())}</nav><div class="mobile-nav">${accountButton()}</div>`);break;
        case 'nav':
          modal.close();current=key;cartOpen=false;renderApp();
          window.scrollTo(0,0);document.querySelector('#page-main')?.focus({preventScroll:true});
          if(key==='reports'&&!reportData&&online)await loadReport(...reportDates('today'));
          if(key==='cash-report')await loadCashSessions();
          break;
        case 'logout':await logout();break;
        case 'section':section=key;renderApp();break;
        case 'records-clear':delete histories[key];renderApp();break;
        case 'records-page':{
          const record=histories[key],offset=Number(node.dataset.offset);
          if(key==='cash')await loadCashSessions(offset);
          else if(record)await loadRecords(key,record.from,record.to,offset);
          break;
        }
        case 'legacy-ops-setup':showModal('Aktivasi Admin Operasional',field('Kata sandi baru','password','password','','required minlength="10"'),async form=>{const result=await request('/api/setup-operations','POST',{password:form.get('password')});await refresh(false);renderApp();toast(`Akun ${result.username} sudah aktif.`);});break;
        case 'category':category=key;renderApp();break;
        case 'toggle-cart':cartOpen=!cartOpen;syncCartPanel(true);break;
        case 'new-order':await newOrder();break;
        case 'notifications':showModal('Notifikasi',state.notifications.length?`<ul class="notice-list">${state.notifications.map(notice=>`<li>${html(notice.text)}<br><span class="small muted">${formatDate(notice.ts,{dateStyle:'short',timeStyle:'short'})}</span></li>`).join('')}</ul>`:empty('Belum ada notifikasi','','bell'));break;
        case 'shift':cashDialog();break;
        case 'shift-detail':{const shift=reportData?.shifts.find(entry=>entry.id===key);if(shift)cashDialog(shift);break;}
        case 'cash-report-refresh':await loadCashSessions();break;
        case 'cash-report-detail':{
          const shift=await request(`/api/cash-sessions?${new URLSearchParams({id:key})}`);
          if(current==='cash-report')cashDialog(shift);
          break;
        }
        case 'cash-expense':showModal('Pengeluaran laci',`${select('Jenis pengeluaran','kind',[['Es batu','Es batu'],['Galon','Galon'],['Lainnya','Lainnya']])}${moneyField('Nominal','value')}${field('Keterangan','note')}`,async form=>{await dispatch('shift.expense',{value:Number(form.get('value')),reason:[form.get('kind'),form.get('note')].filter(Boolean).join(' · ')},'Pengeluaran dicatat.');});break;
        case 'cash-close':{
          await refresh(false);const shift=openShift();
          if(!shift)throw Error('Laci sudah ditutup. Lihat sesi terakhir di laporan.');
          showModal('Tutup kasir',`<p>Kas semestinya <b>${rp(shift.expected)}</b>. Hitung uang fisik di laci.</p>${field('Uang aktual','actual','number','','min="0" step="1" inputmode="numeric" required')}`,async form=>{
            if(form.get('actual')==='')throw Error('Isi hasil hitung uang fisik.');
            const result=await dispatch('shift.close',{id:shift.id,ledgerCount:shift.ledgerCount,actual:Number(form.get('actual'))});toast(`Sesi ditutup. Selisih ${rp(result.difference)}.`);
          },{submit:'Tutup dan cetak'});break;
        }
        case 'product':{
          const item=productInfo(key);if(!item)return;
          if(item.track&&!(item.available??item.stock))throw Error(item.reserved?'Sisa stok produk sedang ditahan untuk pesanan aktif.':'Produk habis.');
          if(item.variants.length)showModal(html(item.name),`${select('Varian','variant',[['','Standar'],...item.variants.map(v=>[v.name,`${v.name} · ${rp(v.price)}`])])}${field('Catatan item','note')}`,async form=>appendLine(item,form.get('variant'),String(form.get('note')).trim()),{submit:'Tambah ke pesanan'});
          else appendLine(item);break;
        }
        case 'qty':{const index=Number(key),line=cart.lines[index];if(line){line.qty+=Number(node.dataset.step);if(line.qty<=0)cart.lines.splice(index,1);touch();}break;}
        case 'line-note':{const index=Number(key),line=cart.lines[index];showModal('Catatan item',textarea(html(line.name),'note',line.note),async form=>{
          const note=String(form.get('note')).trim().slice(0,150),other=cart.lines.find((v,i)=>i!==index&&v.productId===line.productId&&v.variant===line.variant&&v.note===note);
          if(other){other.qty+=line.qty;cart.lines.splice(index,1);}else line.note=note;touch();
        });break;}
        case 'find-customer':{
          const customer=await request(`/api/customer?${new URLSearchParams({phone:cart.phone})}`);
          if(customer.name&&!cart.customer){cart.customer=customer.name;touch();}
          toast(customer.visits?`Pelanggan pernah berkunjung ${customer.visits} kali.`:'Belum ada pembelian dengan nomor ini.');break;
        }
        case 'active-orders':current='orders';renderApp();break;
        case 'open-order':if(canCash())await openOrder(recordById('orders',key));break;
        case 'local-order':{
          const draft=localDrafts()[key];if(!draft)throw Error('Draft tidak ditemukan.');
          if(cart.id!==key&&draftChanged){if(online&&!draftConflict)await flushDraft();else if(!saveLocal())throw Error('Draft tidak dapat disimpan.');}
          clearTimeout(saveTimer);cart=draft;draftChanged=true;draftConflict=false;editCounter++;lastStatus='Draft tersimpan di perangkat';saveLocal();current='pos';cartOpen=true;renderApp();scheduleSave();break;
        }
        case 'current-details':orderDetail(cart);break;
        case 'order-detail':orderDetail(recordById('orders',key));break;
        case 'order-cancel':case 'order-refund':{
          const item=recordById('orders',key)||cart;
          const refund=action==='order-refund';
          showModal(refund?'Refund transaksi':'Batalkan pesanan',`${refund?`<p>Kembalikan ${rp(item.total)} melalui metode pembayaran yang sudah dicatat.</p>${check('Kembalikan stok produk yang masih dapat dijual','restock',false)}`:''}${textarea('Alasan','reason')}`,async form=>{
            if(cart?.id===item.id&&draftChanged)await flushDraft();
            await dispatch(refund?'order.refund':'order.cancel',{id:key,version:cart?.id===item.id?cart.version:item.version,reason:form.get('reason'),restock:form.has('restock')},refund?'Refund dicatat.':'Pesanan dibatalkan.');
            if(cart?.id===item.id){cart=blankCart();draftChanged=false;saveLocal();renderApp();}
          },{submit:refund?'Catat refund':'Batalkan pesanan'});break;
        }
        case 'send':node.disabled=true;try{await sendCurrent();}finally{node.disabled=false;}break;
        case 'pay':node.disabled=true;try{await paymentDialog();}finally{node.disabled=false;}break;
        case 'conflict':showModal('Pesanan berubah di tablet lain',`<p>Periksa versi yang sudah tersimpan bersama sebelum mencatat pembayaran atau mengirim item.</p><div class="row wrap">${button('Buka versi bersama','conflict-load',{style:'primary'})}${button('Salin edit sebagai draft baru','conflict-copy')}</div>`);break;
        case 'conflict-load':{await refresh(false);const remote=state.orders.find(entry=>entry.id===cart.id);if(!remote||!['draft','sent'].includes(remote.status)){cart=blankCart();draftChanged=false;draftConflict=false;saveLocal();modal.close();renderApp();}else await openOrder(remote);break;}
        case 'conflict-copy':cart={...blankCart(),lines:cart.lines,table:cart.table,customer:cart.customer,phone:cart.phone,discountId:cart.discountId};draftConflict=false;modal.close();touch();break;
        case 'new-booking':bookingDialog();break;
        case 'booking-open':{await flushDraft();const {value}=await act('booking.order',{id:key});await refresh(false);await openOrder(value);break;}
        case 'booking-cancel':{
          const item=recordById('reservations',key);
          showModal('Pembatalan reservasi',`<p>Kembalikan DP ${rp(item.deposit)} melalui ${html(item.method)} dan catat alasannya.</p>${textarea('Alasan','reason')}`,async form=>{
            await dispatch('booking.cancel',{id:key,reason:form.get('reason')},'Reservasi dibatalkan. Admin menerima notifikasi.');
          },{submit:'Catat pembatalan'});break;
        }
        case 'booking-detail':{
          const item=recordById('reservations',key);
          showModal('Detail reservasi',`<p><b>${html(item.customer)}</b> · ${html(item.phone)}</p><p>${html(item.date)} ${html(item.time)} · DP ${rp(item.deposit)} · ${html(statusLabels[item.status])}</p>${table(['Item','Jumlah'],item.lines.map(line=>[html(line.name),line.qty]))}`);break;
        }
        case 'stock-move':{
          const item=productInfo(key);showModal(`Stok ${html(item.name)}`,`${select('Jenis','direction',[['1','Stok masuk'],['-1','Stok keluar']])}${field('Jumlah','value','number','','min="1" step="1" required')}${textarea('Alasan / keterangan','reason')}`,async form=>{
            await dispatch('stock.move',{id:key,direction:Number(form.get('direction')),value:Number(form.get('value')),reason:form.get('reason')},'Pergerakan stok disimpan.');
          });break;
        }
        case 'edit-product':editProduct(productInfo(key));break;
        case 'edit-discount':editDiscount((state.discounts||[]).find(item=>item.id===key));break;
        case 'edit-user':editUser((state.users||[]).find(item=>item.id===key));break;
        case 'monthly':scheduleDialog();break;
        case 'clock':await clockDialog();break;
        case 'attendance-detail':{
          const item=await request(`/api/attendance/${encodeURIComponent(key)}`);
          if(!item)throw Error('Catatan absensi tidak ditemukan.');
          const photo=(uri,caption)=>uri?`<figure><img src="${html(uri)}" alt="${caption}"><figcaption>${caption}</figcaption></figure>`:'';
          showModal('Detail absensi',`<p><b>${html(nameOf(item.userId))}</b> · ${item.date} · Jadwal ${item.slot}</p>${item.approvedBy?`<p class="muted">Lembur disahkan oleh ${html(item.approvedBy)}.</p>`:''}<div class="row wrap">${pill(`Masuk ${clock(item.checkIn)}`)}${pill(`Target ${clock(item.target)}`)}${pill(`Pulang ${clock(item.checkOut)}`)}</div><div class="photo-grid">${photo(item.inPhoto,'Foto masuk')}${photo(item.outPhoto,'Foto pulang')}</div><div class="row wrap">${canOperate()?button('Koreksi','attendance-correct',{attrs:`data-id="${html(key)}"`}):''}${canOperate()&&item.overtime&&!item.approved?button('Sahkan lembur','approve-overtime',{style:'primary',attrs:`data-id="${html(key)}"`}):''}</div>`);break;
        }
        case 'attendance-correct':attendanceCorrect(recordById('attendance',key));break;
        case 'approve-overtime':await dispatch('attendance.review',{id:key,approve:true},'Lembur disahkan.');modal.close();break;
        case 'swap':{
          const people=state.staff.filter(item=>item.active&&item.id!==state.user.id);
          showModal('Tukar jadwal',`${select('Rekan crew','targetId',people.map(item=>[item.id,item.name]))}<div class="field-row">${field('Tanggal saya','date','date',info.date,'required')}${field('Tanggal rekan','targetDate','date',info.date,'required')}</div>${textarea('Alasan','reason')}`,async form=>{
            await dispatch('schedule.swap',Object.fromEntries(form),'Permintaan dikirim ke rekan.');
          });break;
        }
        case 'swap-review':await dispatch('schedule.review',{id:key,approve:node.dataset.approve==='true'},'Status pertukaran diperbarui.');break;
        case 'report-range':await loadReport(...reportDates(key));break;
        case 'report-export':reportCSV();break;
        case 'printers':printersDialog();break;
        case 'printer-refresh':await refresh(false);printersDialog();break;
        case 'printer-map':printerMap();break;
        case 'device-setup':deviceBridge?.configure();break;
        case 'ticket-copy':await dispatch('ticket.copy',{id:key},'Salinan masuk antrean.');printersDialog();break;
        case 'ticket-review':showModal('Konfirmasi hasil cetak','<p>Apakah kertas untuk tiket ini benar-benar sudah keluar dari printer?</p>',async()=>{await dispatch('ticket.review',{id:key},'Hasil cetak dikonfirmasi.');printersDialog();},{submit:'Ya, sudah tercetak'});break;
        case 'ticket-preview':{
          const job=state.tickets.find(item=>item.id===key);
          if(!job)throw Error('Tiket tidak ditemukan.');
          const text=[state.outlet,job.title,'',...job.content].join('\n');
          showModal(html(job.title),`<pre class="ticket-preview">${html(text)}</pre><div class="row">${canCash()&&!deviceBridge&&job.status==='queued'?button('Cetak dari perangkat','browser-print',{icon:'printer',attrs:`data-id="${html(key)}"`}):''}</div>`);break;
        }
        case 'browser-print':{
          const job=state.tickets.find(item=>item.id===key);
          await act('ticket.claim',{id:key,device:deviceId});
          document.querySelector('#printed-page').textContent=[state.outlet,job.title,'',...job.content].join('\n');
          try{window.print();}finally{await dispatch('ticket.finish',{id:key,device:deviceId,status:'unknown',error:'Periksa hasil cetak dari dialog perangkat.'});printersDialog();}
          break;
        }
      }
    }catch(error){if(!error.sessionChanged)toast(error.message,true);}
  });
  async function start(){
    try{info=await request('/api/info');put('maison-info',info);}
    catch{online=false;}
    if(token){await refresh(false);if(state&&token){restoreCart();current=landing();renderApp();}}
    if(!token||!state)renderLogin();
    if('serviceWorker'in navigator&&!deviceBridge)navigator.serviceWorker.register('/sw.js').catch(()=>{});
    window.addEventListener('online',()=>refresh());
    setInterval(()=>refresh(),6500);
    setInterval(()=>sendToPrinters(),3000);
  }
  start();
})();
