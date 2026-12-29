'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdtemp,readFile,rm,writeFile}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {setTimeout:pause}=require('node:timers/promises');
const {serve}=require('./support/server.cjs');

const browser=process.env.MAISON_CHROME||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
async function waitFor(check,label){
  let lastError;
  for(let attempt=0;attempt<120;attempt++){
    try{const result=await check();if(result)return result;}catch(error){lastError=error;}
    await pause(100);
  }
  throw new Error(`${label} tidak muncul. ${lastError?.message||''}`);
}
async function workflow(){
  const folder=await mkdtemp(path.join(tmpdir(),'maison-browser-'));
  let server,chrome,socket,chromeError;
  try{
    server=await serve(path.join(folder,'browser.sqlite'));
    const profile=path.join(folder,'chrome');
    chrome=spawn(browser,[`--user-data-dir=${profile}`,'--remote-debugging-port=0','--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
    chrome.once('error',error=>{chromeError=error;});
    const port=await waitFor(async()=>{
      if(chromeError)throw chromeError;
      return (await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];
    },'Chrome debugger');
    const tabs=await fetch(`http://127.0.0.1:${port}/json/list`).then(response=>response.json());
    socket=new WebSocket(tabs.find(item=>item.type==='page').webSocketDebuggerUrl);
    await Promise.race([once(socket,'open'),pause(8000).then(()=>{throw new Error('Sambungan Chrome tidak tersedia.');})]);
    let sequence=0;const pending=new Map(),errors=[];
    socket.addEventListener('message',event=>{
      const msg=JSON.parse(event.data);
      if(msg.id){const task=pending.get(msg.id);if(task){pending.delete(msg.id);clearTimeout(task.timer);if(msg.error)task.reject(new Error(msg.error.message));else task.resolve(msg.result);}}
      if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
    });
    const cdp=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Chrome timeout ${method}`));},9000);
      pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
    });
    const evaluate=async(expression)=>{
      const response=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(response.exceptionDetails)throw new Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
      return response.result.value;
    };
    const until=(expression)=>waitFor(()=>evaluate(expression),expression);
    const click=(selector)=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const set=(selector,value,event='input')=>evaluate(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});node.value=${JSON.stringify(value)};node.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
    const submit=(selector='#dialog-form')=>evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);
    const heading=(value)=>until(`document.querySelector('h1')?.textContent===${JSON.stringify(value)}`);
    const closed=()=>until('!document.querySelector("#modal").open');
    const role=async(username,title)=>{
      await until('document.querySelectorAll(".demo-account").length===5');await click(`[data-act=demo-login][data-id=${username}]`);await heading(title);
    };
    const namedRow=(name,action)=>evaluate(`Array.from(document.querySelectorAll('tbody tr')).find(row=>row.textContent.includes(${JSON.stringify(name)})).querySelector('[data-act=${action}]').click()`);
    async function screen(width,height,mobile=false){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
      await cdp('Emulation.setTouchEmulationEnabled',{enabled:mobile});
      await until(`window.innerWidth===${width}`);
    }
    async function fits(width,view){
      const actual=await evaluate('document.documentElement.scrollWidth');
      assert.ok(actual<=width,`${view} tidak muat di ${width}px (${actual}px)`);
    }
    async function hit(selector){
      const point=await evaluate(`(()=>{
        const node=document.querySelector(${JSON.stringify(selector)});
        node.scrollIntoView({block:'center',inline:'nearest'});
        const rect=node.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
        return {x,y,reachable:node.contains(document.elementFromPoint(x,y))};
      })()`);
      assert.ok(point.reachable,`${selector} tertutup elemen lain`);
      await cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:point.x,y:point.y});
      await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:point.x,y:point.y});
    }
    await cdp('Runtime.enable');await cdp('Page.enable');
    await cdp('Page.navigate',{url:server.address});
    await until('document.querySelectorAll(".demo-account").length===5');
    await screen(320,568,true);await fits(320,'Pilihan akun');
    await screen(1440,920);
    await role('operasional','Ringkasan outlet');
    await click('[data-act=nav][data-id=settings]');await click('[data-act=edit-product]');
    await set('[name=name]','Kopi Uji Browser');await set('[name=category]','Minuman');await set('[name=sku]','QA-BROWSER-COFFEE');
    await set('[name=price]','30000');await set('[name=minimum]','3');await set('[name=route]','bar');
    await submit();await closed();
    await until('document.querySelector("table").textContent.includes("Kopi Uji Browser")');
    await click('[data-act=nav][data-id=stock]');await namedRow('Kopi Uji Browser','stock-move');
    await set('[name=value]','8');await set('[name=reason]','Stok awal uji browser');await submit();await closed();
    await click('[data-act=nav][data-id=settings]');await click('[data-act=section][data-id=discounts]');await click('[data-act=edit-discount]');
    await set('[name=name]','Promo Alur Rp5.000');await set('[name=type]','amount');await set('[name=value]','5000');await submit();await closed();
    await click('[data-act=section][data-id=users]');await click('[data-act=edit-user]');
    await set('[name=name]','Kasir Pengujian');await set('[name=username]','kasir.browser');await set('[name=password]','BrowserWorkflow2026');
    await click('[name=cashier]');await submit();await closed();
    await click('[data-act=logout]');await until('document.querySelectorAll(".demo-account").length===5');
    await click('.demo-manual summary');await set('#login [name=username]','kasir.browser');await set('#login [name=password]','BrowserWorkflow2026');await submit('#login');await heading('Kasir');
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".nav [data-id]"),node=>node.dataset.id)'),['pos','orders','reservations','cash-report']);
    await screen(390,844,true);await fits(390,'Kasir');
    await hit('[data-act=shift]');await set('[name=opening]','300000');await submit();await closed();
    await set('#catalog-search','Kopi Uji Browser');
    await hit('#product-results [data-act=product]');await hit('#product-results [data-act=product]');
    await hit('#cart-float');
    assert.equal(await evaluate('document.querySelector("#cart-float").getAttribute("aria-expanded")'),'true');
    assert.equal(await evaluate('document.querySelector(".catalog").inert'),true);
    await set('#order-table','7');
    const discount=await evaluate('Array.from(document.querySelectorAll(\'[name="order-discount"] option\')).find(n=>n.textContent==="Promo Alur Rp5.000").value');
    await set('[name="order-discount"]',discount,'change');
    await until('document.querySelector(".total-row.final").textContent.includes("55.000")');
    await click('[data-act=send]');await until('document.querySelector("[data-act=send]").disabled');
    await click('[data-act=pay]');await until('document.querySelector("#modal h2")?.textContent==="Pembayaran"');
    await set('[name=Tunai]','20000');await set('[name=QRIS]','35000');await submit();await closed();
    await until('document.querySelector("#toast").textContent.includes("lunas")');
    assert.equal(await evaluate('getComputedStyle(document.querySelector("#ticket")).display'),'none');
    assert.equal(await evaluate('document.querySelector(".catalog").inert'),false);
    await hit('[data-act=shift]');await click('[data-act=cash-expense]');
    await set('[name=kind]','Galon');await set('[name=value]','12000');await set('[name=note]','Pembelian uji');await submit();await closed();
    await click('[data-act=shift]');await click('[data-act=cash-close]');
    await until('document.querySelector("#modal h2")?.textContent==="Tutup kasir"');
    await until('document.querySelector("#modal").textContent.includes("Rp308.000")');
    await set('[name=actual]','308000');await submit();await closed();
    await until('document.querySelector("#toast").textContent.includes("Selisih Rp0")');
    await screen(1440,920);
    await click('.nav [data-id=cash-report]');await heading('Laporan Kasir');
    await screen(390,844,true);await fits(390,'Laporan Kasir');
    await until('Boolean(document.querySelector("[data-act=cash-report-detail]"))');
    await hit('[data-act=cash-report-detail]');
    await until('document.querySelector("#modal").textContent.includes("Galon · Pembelian uji")');
    assert.ok(await evaluate('document.querySelector("#modal").textContent.includes("Rp308.000")'));
    assert.equal(await evaluate('Boolean(document.querySelector("#modal [data-act=cash-expense]"))'),false);
    await click('#modal [data-act=close]');await screen(1440,920);
    await click('.nav [data-id=pos]');await heading('Kasir');
    await set('#order-phone','081234567890');
    await evaluate(`(()=>{const original=window.fetch;window.fetch=(url,options)=>{
      if(!String(url).startsWith('/api/customer?'))return original(url,options);
      window.fetch=original;
      return new Promise(resolve=>setTimeout(()=>resolve(new Response(JSON.stringify({visits:1,name:'Respons sesi lama'}))),700));
    };})()`);
    await click('[data-act=find-customer]');
    await click('[data-act=logout]');await role('admin','Ringkasan outlet');
    await pause(900);
    assert.equal(await evaluate('document.querySelector("#toast").textContent'), '');
    assert.equal(await evaluate('Boolean(document.querySelector(".nav [data-id=pos]"))'),false);
    await click('.nav [data-id=reports]');
    await until('document.querySelector(".main").textContent.includes("Kopi Uji Browser")');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('table')[0].tBodies[0].rows[0].cells,n=>n.textContent)`),['Kopi Uji Browser','2','0','Rp55.000']);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('table')[1].tBodies[0].rows[0].cells,n=>n.textContent).slice(1,8)`),['Rp300.000','Rp20.000','Rp35.000','Rp0','Rp12.000','Rp308.000','Rp0']);
    if(process.env.MAISON_SCREENSHOT){
      const screenshot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      await writeFile(process.env.MAISON_SCREENSHOT,Buffer.from(screenshot.data,'base64'));
    }
    await click('[data-act=shift-detail]');
    await until('document.querySelector("#modal").textContent.includes("Galon")');
    assert.equal(await evaluate('Boolean(document.querySelector("#modal [data-act=cash-close]"))'),false);
    await click('#modal [data-act=close]');
    for(const [width,height,mobile] of [[320,568,true],[390,844,true],[844,390,true],[768,1024,true],[1024,768,true],[1366,768,false],[1920,1080,false]]){
      await screen(width,height,mobile);await fits(width,'Laporan Owner');
    }
    await click('.nav [data-id=orders]');await heading('Pesanan');
    for(const [width,height,mobile] of [[320,568,true],[390,844,true],[428,926,true],[600,800,true],[768,1024,true],[1366,768,false]]){
      await screen(width,height,mobile);await fits(width,'Pesanan');
      assert.equal(await evaluate(`(()=>{
        const controls=Array.from(document.querySelectorAll('#records-filter input, #records-filter button'),node=>node.getBoundingClientRect());
        return controls.every((a,i)=>a.left>=0&&a.right<=innerWidth&&controls.slice(i+1).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));
      })()`),true,`Filter Pesanan bertabrakan di ${width}px`);
      if(width<=600)assert.equal(await evaluate(`(()=>{
        const button=document.querySelector('[data-act=order-detail]').getBoundingClientRect();
        return button.left>=0&&button.right<=innerWidth;
      })()`),true,`Tombol Detail terpotong di ${width}px`);
    }
    await screen(390,844,true);await hit('[data-act=order-detail]');
    await until('document.querySelector("#modal").textContent.includes("Kopi Uji Browser")');
    await click('#modal [data-act=close]');
    await screen(320,568,true);
    await hit('[data-act=mobile-menu]');
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("#modal .nav [data-id]"),node=>node.dataset.id)'),['overview','orders','reservations','stock','attendance','reports','settings']);
    await hit('#modal [data-id=settings]');await heading('Data outlet');await fits(320,'Data outlet');
    assert.deepEqual(errors,[]);
    console.log('Browser workflow passed: Ops made product, stock, discount and account; cashier sold and closed drawer; Owner verified Rp55,000 sales, Rp308,000 cash, Rp0 difference.');
  }finally{
    socket?.close();
    if(chrome&&chrome.exitCode===null&&chrome.signalCode===null){const exit=once(chrome,'exit');chrome.kill();await Promise.race([exit,pause(2500)]);}
    if(server)await server.stop();
    await rm(folder,{recursive:true,force:true,maxRetries:3});
  }
}
workflow().catch(error=>{console.error(error);process.exitCode=1;});
