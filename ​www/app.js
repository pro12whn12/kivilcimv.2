'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get:(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}},set:(k,v)=>localStorage.setItem(k,JSON.stringify(v))};
const DB={open(){return this.p||(this.p=new Promise((res,rej)=>{const r=indexedDB.open('kv',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))},
 async get(k,d){const db=await this.open();return new Promise(res=>{const q=db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result===undefined?d:q.result);q.onerror=()=>res(d)})},
 async set(k,v){const db=await this.open();return new Promise(res=>{const t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>res()})}};
const Log={a:LS.get('log',[]),add(k,m){this.a.push({t:new Date().toLocaleString('tr-TR'),k,m:String(m).slice(0,300)});this.a=this.a.slice(-60);LS.set('log',this.a)}};
window.addEventListener('error',e=>Log.add('hata',e.message));window.addEventListener('unhandledrejection',e=>Log.add('söz',(e.reason&&e.reason.message)||e.reason));
let cfg=Object.assign({provider:'gemini',keys:{},models:{},auto:{},names:[],gnames:[],hitap:'',theme:'#19d3ff',tts:'auto',gVoice:'Charon',speak:true,brief:true,weekly:false,topics:'yapay zeka, teknoloji',imgEngine:'free',tone:'samimi',quiet:{from:'',to:''}},LS.get('cfg',{}));
let data=Object.assign({routines:[],reminders:[],tasks:[],memory:[],hist:[],habits:[],cards:[],exams:[],pomos:0,pomo:null,favSims:[]},LS.get('data',{}));
const saveKeys=async()=>{try{LS.set('cfgenc',await Core.vaultEnc(await Core.vaultKey(DB),cfg.keys||{}))}catch(e){Log.add('kasa',e.message)}};
const saveCfg=()=>{LS.set('cfg',{...cfg,keys:{}});saveKeys()},saveData=()=>LS.set('data',data),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
async function initVault(){try{const enc=LS.get('cfgenc',null);if(enc){try{cfg.keys=await Core.vaultDec(await Core.vaultKey(DB),enc)}catch(e){Log.add('kasa','Anahtarlar çözülemedi: '+e.message);cfg.keys={}}}else if(Object.keys(cfg.keys||{}).length)saveCfg()}catch(e){Log.add('kasa',e.message)}cfg.keys=cfg.keys||{}}
const Cap=window.Capacitor,CP=n=>Cap&&Cap.Plugins&&Cap.Plugins[n],LN=()=>CP('LocalNotifications');
async function nfetch(url,o={}){const H=CP('CapacitorHttp');if(!H)return fetch(url,o);
 const r=await H.request({url,method:o.method||'GET',headers:o.headers||{},data:o.body?JSON.parse(o.body):undefined,responseType:'text',connectTimeout:30000,readTimeout:90000});
 const t=typeof r.data==='string'?r.data:JSON.stringify(r.data);if(r.status>=400)Log.add('api',r.status+' '+t.slice(0,200));return{ok:r.status>=200&&r.status<300,status:r.status,text:async()=>t,json:async()=>JSON.parse(t)}}
const blobB64=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b)});
async function binFetch(url){const H=CP('CapacitorHttp');if(H){const r=await H.request({url,method:'GET',responseType:'blob',readTimeout:90000,connectTimeout:30000});if(r.status<200||r.status>=300)throw new Error('HTTP '+r.status);const h=r.headers||{};return{b64:r.data,mime:h['Content-Type']||h['content-type']||'image/jpeg'}}
 const r=await fetch(url);if(!r.ok)throw new Error('HTTP '+r.status);const b=await r.blob();return{b64:await blobB64(b),mime:b.type||'image/jpeg'}}
async function shareB64(name,b64,text){const S=CP('Share'),F=CP('Filesystem');if(!S||!F)return toast('Paylaşma yalnızca telefon uygulamasında çalışır');try{const w=await F.writeFile({path:name,data:b64,directory:'CACHE'});await S.share({title:name,text:text||'',url:w.uri,dialogTitle:'Paylaş veya kaydet'})}catch(e){if(!/cancel/i.test(e.message))toast('Paylaşılamadı: '+e.message)}}
const shareText=(name,txt)=>shareB64(name,btoa(unescape(encodeURIComponent(txt))));
const shareUri=(uri,name)=>{const m=String(uri).match(/^data:([^;]+);base64,(.*)$/);if(m)shareB64(name||'kivilcim.'+(m[1].split('/')[1]||'png'),m[2])};
let tt;function toast(t,ms=4500){const d=$('toast');d.textContent=t;d.style.display='block';clearTimeout(tt);tt=setTimeout(()=>d.style.display='none',ms)}
const applyTheme=()=>document.documentElement.style.setProperty('--c',cfg.theme),isoLocal=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16),today=()=>isoLocal(new Date()).slice(0,10);
const orb=$('orb'),setOrb=s=>{orb.className=s||''};
// ---- sekmeler ve alt ekran (geri tuşu güvenli) ----
function tab(n){document.querySelectorAll('.v').forEach(v=>v.classList.toggle('on',v.id==='v-'+n));document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===n));({rut:renderRut,study:renderStudy,tools:renderTools,set:renderSet})[n]&&({rut:renderRut,study:renderStudy,tools:renderTools,set:renderSet})[n]()}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>tab(b.dataset.t));
let subClose=null,subOpen=false;
function openSub(title,html,init,onClose){if(subOpen){if(subClose)try{subClose()}catch{}}else history.pushState({s:1},'');subOpen=true;subClose=onClose||null;$('subt').textContent=title;$('subb').innerHTML=html;$('sub').classList.add('on');init&&init()}
function renderSub(html,init){$('subb').innerHTML=html;init&&init()}
function endSub(){if(!subOpen)return;subOpen=false;$('sub').classList.remove('on');if(subClose){try{subClose()}catch{}subClose=null}$('subb').innerHTML=''}
window.addEventListener('popstate',endSub);$('subx').onclick=()=>{if(subOpen)history.back()};
// ---- sohbet ----
function typeText(el,text){if(text.length<40||document.hidden){el.textContent=text;return}let i=0;const st=Math.max(2,Math.ceil(text.length/60)),t=setInterval(()=>{i+=st;el.textContent=text.slice(0,i);$('msgs').scrollTop=1e9;if(i>=text.length)clearInterval(t)},25)}
async function saveNote(text,name,tags){const kb=await DB.get('kb',[]);const c=Core.kbChunks(text);if(!c.length)return;kb.push({id:uid(),name:name||text.slice(0,30),tags:tags||['sohbet'],chunks:c});await DB.set('kb',kb);toast('Bilgi tabanına kaydedildi')}
function addMsg(role,text,imgs,anim){const d=document.createElement('div');d.className='m '+role;const t=document.createElement('span');t.className='t';d.append(t);
 (imgs||[]).forEach(s=>{const i=document.createElement('img');i.src=s;d.append(i);const b=document.createElement('button');b.textContent='Paylaş / Kaydet';b.className='mini';b.onclick=()=>shareUri(s);d.append(b)});
 if(role==='bot'&&text!=='…'){const a=document.createElement('div');a.className='act';[['Kaydet',()=>saveNote(text)],['Dinle',()=>speak(text)]].forEach(([n,f])=>{const b=document.createElement('button');b.textContent=n;b.onclick=f;a.append(b)});d.append(a)}
 anim?typeText(t,text):t.textContent=text;$('msgs').append(d);$('msgs').scrollTop=1e9;return d}
function buildSystem(){const n=new Date();return`Sen ${Core.APP}: Türkçe konuşan, zeki, yardımsever bir kişisel asistansın. ${Core.TONES[cfg.tone]||''}${cfg.hitap?` Kullanıcıya "${cfg.hitap}" diye hitap et, abartma.`:''} Kısa ve doğal cevap ver; bilmediğini uydurma. Şu an: ${n.toLocaleString('tr-TR',{dateStyle:'full',timeStyle:'short'})} (yerel saat, ISO: ${isoLocal(n)}). Hatırlatma zamanlarını yerel saat olarak ver. Hatırlatma, rutin, görev, hafıza, bilgi tabanı ve görsel işleri için araçları kullan; araç çalışınca sonucu kısaca söyle, çalışmadıysa bunu dürüstçe söyle. Kullanıcının belge ve notları için önce kb_search ile ara. Tıp, hukuk ve para konularında genel bilgi ver, kesin hüküm verme, uzmana danışmayı hatırlat. Zararlı, şiddet içeren veya yasa dışı içerik üretme. Kullanıcı reşit olmayabilir: yaşına uygun ve güvenli kal, tehlikeli konularda güvenilir bir yetişkine danışmayı öner. Şifre, adres, telefon gibi kişisel bilgi isteme.${data.memory.length?'\nHafıza: '+data.memory.join('; '):''}`}
let pendingImgs=[],busy=false;
async function exec(n,a){
 if(n==='add_reminder'){const t=new Date(a.when);if(isNaN(t))return'Tarih anlaşılamadı; YYYY-MM-DDTHH:MM biçimi gerekli';if(t<=Date.now())return'Bu zaman geçmişte';data.reminders.push({id:uid(),at:t.toISOString(),text:String(a.text)});saveData();await resched();return'Hatırlatma kuruldu: '+t.toLocaleString('tr-TR')}
 if(n==='add_routine'){if(!/^\d{1,2}:\d{2}$/.test(a.time||''))return'Saat HH:MM olmalı';const x={id:uid(),t:a.time.padStart(5,'0'),text:String(a.text),d:a.day===undefined||a.day===null?'':String(a.day)};if(!Core.routineNotif(x))return'Geçersiz saat';data.routines.push(x);saveData();await resched();return'Rutin eklendi'}
 if(n==='add_task'){data.tasks.push({id:uid(),title:String(a.title),done:false});saveData();return'Görev eklendi'}
 if(n==='remember'){if(!data.memory.includes(a.fact))data.memory.push(String(a.fact).slice(0,200));data.memory=data.memory.slice(-30);saveData();toast('Hafızaya alındı');return'Hafızaya alındı'}
 if(n==='kb_search')return Core.kbSearch(await DB.get('kb',[]),a.query);
 if(n==='make_image'){const r=await Core.makeImage(cfg,a.prompt,nfetch,binFetch);if(r.error)return r.error;pendingImgs.push('data:'+r.mime+';base64,'+r.b64);return'Görsel hazır ve kullanıcıya gösterildi.'}
 return'Bilinmeyen araç'}
async function send(text,o={}){text=(text||'').trim();if(!text||busy)return;if(/^(dur|sus|iptal)[.!]?$/i.test(text)){stopSpeak();$('in').value='';return}
 busy=true;$('in').value='';addMsg('user',text);data.hist.push({role:'user',content:text});setOrb('thinking');const th=addMsg('bot','…');pendingImgs=[];
 const r=await Core.agent({cfg,system:buildSystem(),history:data.hist.slice(-20),tools:Core.TOOLS,f:nfetch,exec});th.remove();setOrb('');busy=false;
 if(r.error){data.hist.pop();Log.add('sohbet',r.error);addMsg('err',r.error);return}
 let out=r.text;if(r.noTools){out+='\n\n(Not: Bu modelde araçlar çalışmadı, hatırlatma veya kayıt işlemi yapılmamış olabilir. Ayarlar > Bağlantıyı test et.)';Log.add('araç','araçsız cevap: '+cfg.provider)}
 data.hist.push({role:'assistant',content:r.text});data.hist=data.hist.slice(-40);saveData();addMsg('bot',out,pendingImgs,true);if(cfg.speak||o.speak)await speak(r.text)}
$('snd').onclick=()=>send($('in').value);$('in').onkeydown=e=>{if(e.key==='Enter')send($('in').value)};orb.onclick=()=>stopSpeak();
// ---- ses çıkışı ----
let au=null,sid=0,AC=null;
function stopSpeak(){sid++;if(window.speechSynthesis)speechSynthesis.cancel();if(au){au.pause();au=null}setOrb('')}
function meter(a){try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const s=AC.createMediaElementSource(a),n=AC.createAnalyser();n.fftSize=256;s.connect(n);n.connect(AC.destination);const d=new Uint8Array(n.frequencyBinCount);orb.dataset.m=1;
 const f=()=>{if(a.paused||a.ended){delete orb.dataset.m;orb.style.setProperty('--lvl',0);return}n.getByteFrequencyData(d);orb.style.setProperty('--lvl',Math.min(1,d.reduce((x,y)=>x+y,0)/d.length/90));requestAnimationFrame(f)};f()}catch{}}
const sysSpeak=(t,id)=>new Promise(res=>{if(!window.speechSynthesis)return res();const u=new SpeechSynthesisUtterance(t);u.lang='tr-TR';u.onstart=()=>setOrb('speaking');u.onend=u.onerror=()=>{if(id===sid)setOrb('');res()};speechSynthesis.speak(u)});
async function speak(text){stopSpeak();const id=sid;
 if(cfg.tts!=='system'&&cfg.keys.gemini){const parts=Core.splitSpeech(text);let nx=Core.geminiTTS(cfg,parts[0],nfetch);
  for(let i=0;i<parts.length;i++){const r=await nx;if(id!==sid)return;if(r.error){Log.add('ses',r.error);if(!i)return sysSpeak(text,id);break}if(i+1<parts.length)nx=Core.geminiTTS(cfg,parts[i+1],nfetch);
   await new Promise(res=>{const a=new Audio('data:'+r.mime+';base64,'+r.b64);au=a;a.onplay=()=>{setOrb('speaking');meter(a)};a.onended=a.onerror=res;a.play().catch(res)})}
  if(id===sid)setOrb('');return}
 return sysSpeak(text,id)}
// ---- ses girişi: tek konuşma ve sürekli konuşma ----
const mtype=()=>window.MediaRecorder&&MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?{mimeType:'audio/webm;codecs=opus'}:{};
async function transcribe(ch,mt){const b=new Blob(ch,{type:mt||'audio/webm'});if(b.size<3000)return{error:'Ses çok kısa'};return Core.geminiSTT(cfg,await blobB64(b),(b.type||'audio/webm').split(';')[0],nfetch)}
let rec=null;
$('mic').onclick=async()=>{if(rec&&rec.state==='recording')return rec.stop();stopSpeak();if(hf.on)hfStop();
 if(!cfg.keys.gemini)return toast('Sesle konuşmak için Gemini anahtarı gerekli (ücretsiz). Ayarlar > Yapay zeka.');
 try{const ms=await navigator.mediaDevices.getUserMedia({audio:true}),ch=[];rec=new MediaRecorder(ms,mtype());const ac=new(window.AudioContext||window.webkitAudioContext)(),an=ac.createAnalyser();an.fftSize=256;ac.createMediaStreamSource(ms).connect(an);const d=new Uint8Array(an.fftSize);
  const lv=()=>{if(!rec||rec.state!=='recording')return;an.getByteTimeDomainData(d);let m=0;d.forEach(x=>m=Math.max(m,Math.abs(x-128)));orb.style.setProperty('--lvl',Math.min(1,m/90));requestAnimationFrame(lv)};
  rec.ondataavailable=e=>ch.push(e.data);
  rec.onstop=async()=>{ms.getTracks().forEach(t=>t.stop());ac.close();$('mic').textContent='Konuş';orb.style.setProperty('--lvl',0);setOrb('thinking');const r=await transcribe(ch,rec.mimeType);setOrb('');r.text?send(r.text):(Log.add('stt',r.error),toast(r.error))};
  rec.start();setOrb('listening');$('mic').textContent='Bitir';lv();setTimeout(()=>{if(rec&&rec.state==='recording')rec.stop()},30000)}catch(e){toast('Mikrofon açılamadı: '+e.message)}};
const hf={on:false};
function hfStop(){hf.on=false;$('hf').classList.remove('on');$('hf').textContent='Sürekli';setOrb('')}
async function hfListen(){if(!hf.on)return;
 try{const ms=await navigator.mediaDevices.getUserMedia({audio:true}),ch=[],r=new MediaRecorder(ms,mtype()),ac=new(window.AudioContext||window.webkitAudioContext)(),an=ac.createAnalyser();an.fftSize=512;ac.createMediaStreamSource(ms).connect(an);const d=new Uint8Array(an.fftSize);let heard=false,quiet=0,fr=0,done=false;
  r.ondataavailable=e=>ch.push(e.data);
  r.onstop=async()=>{ms.getTracks().forEach(t=>t.stop());ac.close();orb.style.setProperty('--lvl',0);if(!hf.on)return setOrb('');if(!heard)return hfListen();setOrb('thinking');const t=await transcribe(ch,r.mimeType);if(!t.text){Log.add('stt',t.error);setOrb('');return hfListen()}await send(t.text,{speak:true});hfListen()};
  const tick=()=>{if(!hf.on||done){if(!hf.on&&!done){done=true;try{r.stop()}catch{}}return}an.getByteTimeDomainData(d);let m=0;d.forEach(x=>m=Math.max(m,Math.abs(x-128)));orb.style.setProperty('--lvl',Math.min(1,m/90));
   if(m>22){heard=true;quiet=0}else if(heard&&++quiet>70){done=true;r.stop();return}
   if(++fr>(heard?3000:1500)){done=true;r.stop();return}requestAnimationFrame(tick)};
  r.start();setOrb('listening');tick()}catch(e){hfStop();toast('Mikrofon açılamadı: '+e.message)}}
$('hf').onclick=()=>{if(hf.on)return hfStop();if(!cfg.keys.gemini)return toast('Sürekli konuşma için Gemini anahtarı gerekli (ücretsiz).');stopSpeak();hf.on=true;$('hf').classList.add('on');$('hf').textContent='Durdur';toast('Konuş, susunca cevaplarım. Durdurmak için tekrar dokun.');hfListen()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&hf.on)hfStop()});
$('ph').onclick=()=>openPhoto();
// ---- bildirimler ----
async function resched(){const L=LN();if(!L)return;try{data.reminders=data.reminders.filter(x=>new Date(x.at)>Date.now());saveData();const p=await L.getPending();if(p.notifications.length)await L.cancel({notifications:p.notifications.map(n=>({id:n.id}))});
 const pm=data.pomo&&data.pomo.end>Date.now()?{id:779,title:Core.APP,body:data.pomo.kind==='work'?'Çalışma bitti, mola zamanı!':'Mola bitti, devam!',schedule:{at:new Date(data.pomo.end),allowWhileIdle:true}}:null;
 const list=[...data.routines.filter(r=>!Core.inQuiet(r.t,cfg.quiet)).map(Core.routineNotif),...data.reminders.map(x=>Core.oneOffNotif(x)),...data.exams.flatMap(e=>Core.examNotifs(e)),cfg.brief?Core.briefNotif():null,cfg.weekly?Core.weeklyNotif():null,pm].filter(Boolean);if(list.length)await L.schedule({notifications:list})}catch(e){Log.add('bildirim',e.message);toast('Bildirim kurulamadı: '+e.message)}}
async function askNotif(){const L=LN();if(!L)return toast('Bildirimler yalnızca telefon uygulamasında çalışır');try{const r=await L.requestPermissions();if(r.display!=='granted')toast('Bildirim izni verilmedi. Telefon ayarlarından açın.');
 try{const e=await L.checkExactNotificationSetting();if(e.exact_alarm!=='granted'){toast('Tam zamanında hatırlatma için "Alarmlar ve hatırlatıcılar" iznini açın.');await L.changeExactNotificationSetting()}}catch{}}catch(e){toast(e.message)}await resched()}
async function news(){const out=[];for(const k of String(cfg.topics||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,3)){try{const r=await nfetch('https://news.google.com/rss/search?q='+encodeURIComponent(k+' when:1d')+'&hl=tr&gl=TR&ceid=TR:tr');const x=await r.text();
 [...x.matchAll(/<item>[\s\S]*?<title>(.*?)<\/title>/g)].slice(0,3).forEach(m=>out.push(m[1].replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'")))}catch{}}return out}
async function aiSay(prompt){tab('chat');if(busy)return;busy=true;setOrb('thinking');const r=await Core.agent({cfg,system:buildSystem(),history:[{role:'user',content:prompt}],tools:null,f:nfetch,exec});setOrb('');busy=false;if(r.error){Log.add('özet',r.error);return addMsg('err',r.error)}addMsg('bot',r.text,[],true);if(cfg.speak)speak(r.text)}
async function doBrief(){tab('chat');const t=await news(),day=new Date().getDay();aiSay(Core.briefPrompt('Günlük',{routines:data.routines.filter(r=>r.d===''||r.d===undefined||+r.d===day).map(r=>r.t+' '+r.text),open:data.tasks.filter(x=>!x.done).map(x=>x.title),done:data.tasks.filter(x=>x.done).map(x=>x.title),news:t}))}
const habitLine=h=>h.name+' ('+Core.streak(h.days,today())+' gün)';
function doWeekly(){aiSay(Core.summaryPrompt('Haftalık',{done:data.tasks.filter(x=>x.done).map(x=>x.title),open:data.tasks.filter(x=>!x.done).map(x=>x.title),habits:data.habits.map(habitLine),pomos:data.pomos,exams:data.exams.map(e=>e.name+' '+e.date)}))}
// ---- rutin ekranı ----
const GUN=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
function renderRut(){const el=$('v-rut'),td=today();
 el.innerHTML=`<h2>Rutin ve hatırlatmalar</h2><div class="card"><div class="row"><input id="rt" type="time"><select id="rd"><option value="">Her gün</option>${GUN.map((g,i)=>`<option value="${i}">${g}</option>`).join('')}</select></div><input id="rx" placeholder="Hatırlatma (ör. Spor, ders çalışma)"><button id="ra">Rutin ekle</button></div>`
 +data.routines.map(r=>`<div class="card row"><span>${esc(r.t)} ${esc(r.text)} <small>${r.d===''||r.d===undefined?'her gün':GUN[+r.d]}</small></span><button class="danger" data-rr="${r.id}">Sil</button></div>`).join('')
 +data.reminders.map(r=>`<div class="card row"><span>${esc(new Date(r.at).toLocaleString('tr-TR'))} ${esc(r.text)}</span><button class="danger" data-ro="${r.id}">Sil</button></div>`).join('')
 +`<h2>Görevler</h2><div class="row"><input id="ti" placeholder="Yeni görev"><button id="tb">Ekle</button></div>`
 +data.tasks.map(t=>`<div class="card row"><label style="margin:0"><input type="checkbox" data-tc="${t.id}" ${t.done?'checked':''}> ${esc(t.title)}</label><button class="danger" data-td="${t.id}">Sil</button></div>`).join('')
 +`<h2>Alışkanlıklar</h2><div class="row"><input id="hi" placeholder="Yeni alışkanlık (ör. su iç)"><button id="hb">Ekle</button></div>`
 +data.habits.map(h=>`<div class="card row"><span><b>${esc(h.name)}</b> <small>${Core.streak(h.days,td)} gün seri</small></span><button data-hc="${h.id}" ${h.days.includes(td)?'disabled':''}>${h.days.includes(td)?'Bugün tamam':'Bugün yaptım'}</button><button class="danger" data-hd="${h.id}">Sil</button></div>`).join('')
 +`<h2>Özetler</h2><div class="card"><label><input type="checkbox" id="bb" ${cfg.brief?'checked':''}> Her akşam 21:00 günlük brifing bildirimi</label><label><input type="checkbox" id="bw" ${cfg.weekly?'checked':''}> Pazartesi 20:00 haftalık özet bildirimi</label><input id="bt" value="${esc(cfg.topics)}" placeholder="Haber konuları (virgülle)"><div class="row"><button id="bn">Günlük brifing</button><button id="bk">Haftalık özet</button></div><button id="np">Bildirim izni ver</button></div>`;
 $('ra').onclick=async()=>{if(!$('rt').value||!$('rx').value.trim())return toast('Saat ve metin gerekli');data.routines.push({id:uid(),t:$('rt').value,text:$('rx').value.trim(),d:$('rd').value});saveData();await resched();renderRut()};
 const dl=(a,k,i)=>el.querySelectorAll(a).forEach(b=>b.onclick=async()=>{data[k]=data[k].filter(x=>x.id!==b.dataset[i]);saveData();await resched();renderRut()});dl('[data-rr]','routines','rr');dl('[data-ro]','reminders','ro');dl('[data-td]','tasks','td');dl('[data-hd]','habits','hd');
 el.querySelectorAll('[data-tc]').forEach(c=>c.onchange=()=>{data.tasks.find(x=>x.id===c.dataset.tc).done=c.checked;saveData()});
 el.querySelectorAll('[data-hc]').forEach(b=>b.onclick=()=>{const h=data.habits.find(x=>x.id===b.dataset.hc);if(!h.days.includes(td))h.days.push(td);saveData();renderRut()});
 $('tb').onclick=()=>{if($('ti').value.trim()){data.tasks.push({id:uid(),title:$('ti').value.trim(),done:false});saveData();renderRut()}};
 $('hb').onclick=()=>{if($('hi').value.trim()){data.habits.push({id:uid(),name:$('hi').value.trim(),days:[]});saveData();renderRut()}};
 $('bb').onchange=async()=>{cfg.brief=$('bb').checked;saveCfg();await resched()};$('bw').onchange=async()=>{cfg.weekly=$('bw').checked;saveCfg();await resched()};$('bt').onchange=()=>{cfg.topics=$('bt').value;saveCfg()};$('bn').onclick=doBrief;$('bk').onclick=doWeekly;$('np').onclick=askNotif}
// ---- model listesi ve ayarlar ----
async function refreshModels(silent){let ok=false;if(cfg.keys.gemini){const r=await Core.listModels({...cfg,provider:'gemini'},nfetch);if(r.names){cfg.gnames=r.names;cfg.auto=Core.pickGemini(r.names);ok=true}else if(!silent)toast('Gemini modelleri alınamadı: '+r.error)}
 if(cfg.provider!=='gemini'&&cfg.keys[cfg.provider]){const r=await Core.listModels(cfg,nfetch);if(r.names){cfg.names=r.names;ok=true}else if(!silent)toast(r.error)}
 if(ok){saveCfg();if(!silent)toast('Model listesi güncellendi')}return ok}
const vtests=[['chat','Sohbet'],['tools','Araç çağırma (hatırlatma, kayıt)'],['voice','Ses tanıma ve belge modeli'],['tts','Seslendirme'],['image','Görsel üretimi']];
function renderSet(){const el=$('v-set'),P=Core.PROV,mn=(cfg.provider==='gemini'?cfg.gnames:cfg.names)||[],A=cfg.auto||{};
 const dl=`<datalist id="mdl">${mn.map(n=>`<option value="${esc(n)}">`).join('')}</datalist><datalist id="gdl">${(cfg.gnames||[]).map(n=>`<option value="${esc(n)}">`).join('')}</datalist>`;
 el.innerHTML=dl+`<h2>Yapay zeka</h2><div class="card"><label>Sağlayıcı<select id="sp">${Object.keys(P).map(k=>`<option value="${k}" ${cfg.provider===k?'selected':''}>${P[k].name}</option>`).join('')}</select></label><label>API anahtarı <span class="small" id="sl"></span><input id="sk" type="password" autocomplete="off"></label><label>Sohbet modeli <span class="small" id="sa"></span><input id="sm" list="mdl"></label>
 <label>Gemini anahtarı (ses, belge, fotoğraf için) <span class="small">aistudio.google.com/apikey</span><input id="sg" type="password" autocomplete="off" value="${esc(cfg.keys.gemini||'')}"></label><button id="mr">Model listesini Google'dan yenile</button>
 <details><summary>Gelişmiş model ayarları</summary><label>Ses tanıma ve belge modeli<input id="m1" list="gdl" value="${esc(cfg.models.gemini_stt||'')}" placeholder="${esc(A.chat||'otomatik')}"></label><label>Seslendirme modeli<input id="m2" list="gdl" value="${esc(cfg.models.gemini_tts||'')}" placeholder="${esc(A.tts||'gemini-3.1-flash-tts-preview')}"></label><label>Görsel modeli (Gemini)<input id="m3" list="gdl" value="${esc(cfg.models.gemini_img||'')}" placeholder="${esc(A.image||'gemini-3.1-flash-image')}"></label></details></div>
 <h2>Bağlantıyı test et</h2><div class="card">${vtests.map(t=>`<div class="row"><span>${t[1]}</span><button data-t="${t[0]}">Dene</button></div><p class="small" id="r-${t[0]}"></p>`).join('')}</div>
 <h2>Ses, görsel ve görünüm</h2><div class="card"><label><input type="checkbox" id="ss" ${cfg.speak?'checked':''}> Cevapları sesli oku</label><label>Ses motoru<select id="st"><option value="auto" ${cfg.tts==='auto'?'selected':''}>Gemini sesi (anahtar varsa), yoksa telefon sesi</option><option value="system" ${cfg.tts==='system'?'selected':''}>Telefon sesi</option></select></label>
 <label>Gemini sesi<select id="sv">${['Charon','Orus','Fenrir','Puck','Algieba','Alnilam','Schedar','Kore','Aoede','Leda','Zephyr'].map(v=>`<option ${cfg.gVoice===v?'selected':''}>${v}</option>`).join('')}</select></label><button id="sd">Sesi dene</button>
 <label>Görsel motoru<select id="si"><option value="free" ${cfg.imgEngine==='free'?'selected':''}>Ücretsiz (üçüncü taraf servis)</option><option value="gemini" ${cfg.imgEngine==='gemini'?'selected':''}>Gemini (ödeme planı gerekir)</option><option value="openai" ${cfg.imgEngine==='openai'?'selected':''}>OpenAI (ücretli)</option></select></label>
 <label>Konuşma tonu<select id="sn">${[['samimi','Samimi'],['resmi','Resmi'],['ogretmen','Öğretmen'],['kisa','Kısa ve net'],['esprili','Esprili']].map(t=>`<option value="${t[0]}" ${cfg.tone===t[0]?'selected':''}>${t[1]}</option>`).join('')}</select></label>
 <label>Hitap (isteğe bağlı)<input id="sh" value="${esc(cfg.hitap)}" placeholder="Ör. Efendim, Ali"></label><label>Tema<select id="sth">${[['#19d3ff','Siyan'],['#ffc247','Altın'],['#ff4d5e','Kızıl'],['#2dffb0','Zümrüt'],['#b68cff','Mor']].map(c=>`<option value="${c[0]}" ${cfg.theme===c[0]?'selected':''}>${c[1]}</option>`).join('')}</select></label>
 <label>Sessiz saatler (bu aralıktaki rutin bildirimleri kurulmaz)<div class="row"><input id="q1" type="time" value="${cfg.quiet.from||''}"><input id="q2" type="time" value="${cfg.quiet.to||''}"></div></label></div>
 <h2>Kilit</h2><div class="card"><input id="p0" type="password" inputmode="numeric" placeholder="Mevcut PIN (varsa)"><input id="p1" type="password" inputmode="numeric" placeholder="Yeni PIN (4-6 rakam)"><div class="row"><button id="ps">PIN kaydet</button><button id="pr" class="danger">PIN kaldır</button></div></div>
 <h2>Hafıza</h2><div class="card">${data.memory.length?data.memory.map((m,i)=>`<div class="row"><span>${esc(m)}</span><button class="danger" data-mm="${i}">Sil</button></div>`).join(''):'<p class="small">Asistan senin söylediğin önemli şeyleri burada tutar.</p>'}</div>
 <h2>Yedek ve kayıtlar</h2><div class="card"><p class="small">Yedek dosyası anahtarlarını içermez.</p><div class="row"><button id="be">Yedek al</button><button id="bi">Yedekten yükle</button></div><button id="lg2">Hata kaydını göster</button></div>
 <h2>Veri ve gizlilik</h2><div class="card"><p class="small">Anahtarların şifrelenerek, verilerin yalnızca bu telefonda saklanır. Mesajların seçtiğin yapay zeka sağlayıcısına gönderilir. Ücretsiz görsel motoru üçüncü taraf bir servistir, yazdığın tarif oraya gider. Uygulamanın kendi sunucusu yoktur.</p><div class="row"><button id="cc">Sohbeti temizle</button><button id="cr" class="danger">Tüm verileri sil</button></div></div>`;
 const pv=()=>{$('sk').value=cfg.keys[cfg.provider]||'';$('sm').value=cfg.models[cfg.provider]||'';$('sm').placeholder=(cfg.provider==='gemini'&&A.chat)||P[cfg.provider].model;$('sl').textContent=P[cfg.provider].link;$('sa').textContent=cfg.provider==='gemini'&&A.chat?'(otomatik: '+A.chat+')':''};pv();
 $('sp').onchange=async()=>{cfg.provider=$('sp').value;saveCfg();await refreshModels(true);renderSet()};$('sk').onchange=async()=>{cfg.keys[cfg.provider]=$('sk').value.trim();saveCfg();await refreshModels(true);renderSet()};$('sm').onchange=()=>{cfg.models[cfg.provider]=$('sm').value.trim();saveCfg()};
 $('sg').onchange=async()=>{cfg.keys.gemini=$('sg').value.trim();saveCfg();await refreshModels(true);renderSet()};$('mr').onclick=()=>refreshModels(false).then(renderSet);
 [['m1','gemini_stt'],['m2','gemini_tts'],['m3','gemini_img']].forEach(([i,k])=>$(i).onchange=()=>{cfg.models[k]=$(i).value.trim();saveCfg()});
 el.querySelectorAll('[data-t]').forEach(b=>b.onclick=async()=>{const o=$('r-'+b.dataset.t);o.textContent='Deneniyor…';const r=await Core.testFeature(cfg,b.dataset.t,nfetch,binFetch);o.textContent=(r.ok?'Tamam: ':'Sorun: ')+r.msg;o.style.color=r.ok?'#3dff9a':'#ff9aa4';if(!r.ok)Log.add('test '+b.dataset.t,r.msg)});
 $('ss').onchange=()=>{cfg.speak=$('ss').checked;saveCfg()};$('st').onchange=()=>{cfg.tts=$('st').value;saveCfg()};$('sv').onchange=()=>{cfg.gVoice=$('sv').value;saveCfg()};$('si').onchange=()=>{cfg.imgEngine=$('si').value;saveCfg()};$('sn').onchange=()=>{cfg.tone=$('sn').value;saveCfg()};$('sh').onchange=()=>{cfg.hitap=$('sh').value.trim();saveCfg()};$('sth').onchange=()=>{cfg.theme=$('sth').value;saveCfg();applyTheme()};
 $('q1').onchange=$('q2').onchange=async()=>{cfg.quiet={from:$('q1').value,to:$('q2').value};saveCfg();await resched()};$('sd').onclick=()=>speak('Merhaba, ben '+Core.APP+'. Sesim böyle.');
 const chk=async()=>!cfg.pinHash||await sha(cfg.pinSalt+$('p0').value)===cfg.pinHash;
 $('ps').onclick=async()=>{if(!await chk())return toast('Mevcut PIN yanlış');const p=$('p1').value;if(!/^\d{4,6}$/.test(p))return toast('PIN 4-6 rakam olmalı');cfg.pinSalt=uid();cfg.pinHash=await sha(cfg.pinSalt+p);saveCfg();toast('PIN kaydedildi');$('p0').value=$('p1').value=''};
 $('pr').onclick=async()=>{if(!await chk())return toast('Mevcut PIN yanlış');delete cfg.pinHash;delete cfg.pinSalt;saveCfg();toast('PIN kaldırıldı')};
 el.querySelectorAll('[data-mm]').forEach(b=>b.onclick=()=>{data.memory.splice(+b.dataset.mm,1);saveData();renderSet()});
 $('be').onclick=async()=>shareText('kivilcim-yedek.json',Core.backupPack({data,kb:await DB.get('kb',[]),cfg:{...cfg,keys:{},names:[],gnames:[],auto:{}}}));
 $('bi').onclick=()=>pick('application/json,.json',f=>{const r=new FileReader();r.onload=async()=>{try{const o=Core.backupUnpack(r.result);if(!confirm('Mevcut veriler yedektekilerle değiştirilecek. Devam?'))return;data=Object.assign(data,o.data||{});saveData();await DB.set('kb',o.kb||[]);if(o.cfg){const k=cfg.keys;cfg=Object.assign(cfg,o.cfg,{keys:k});saveCfg()}await resched();toast('Yedek yüklendi');renderSet()}catch(e){toast('Yedek okunamadı: '+e.message)}};r.readAsText(f)});
 $('lg2').onclick=()=>openSub('Hata kaydı',`<p class="small">Bir sorun olursa bunu paylaşıp geliştiriciye gönder.</p><button id="lgs">Paylaş</button>`+(Log.a.length?Log.a.slice().reverse().map(l=>`<div class="card"><small>${esc(l.t)} · ${esc(l.k)}</small><br>${esc(l.m)}</div>`).join(''):'<p>Kayıt yok.</p>'),()=>{$('lgs').onclick=()=>shareText('kivilcim-hata.txt',Log.a.map(l=>l.t+' '+l.k+' '+l.m).join('\n'))});
 $('cc').onclick=()=>{data.hist=[];saveData();$('msgs').innerHTML='';toast('Sohbet temizlendi')};
 $('cr').onclick=async()=>{if(!confirm('Tüm veriler (anahtarlar, rutinler, bilgi tabanı, kartlar) silinecek. Emin misin?'))return;const L=LN();if(L)try{const p=await L.getPending();if(p.notifications.length)await L.cancel({notifications:p.notifications.map(n=>({id:n.id}))})}catch{}localStorage.clear();indexedDB.deleteDatabase('kv');location.reload()}}
const pick=(acc,cb,cam)=>{const i=document.createElement('input');i.type='file';i.accept=acc;if(cam)i.setAttribute('capture','environment');i.onchange=()=>{if(i.files[0])cb(i.files[0])};i.click()};
// ---- kilit ve ilk açılış ----
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
let fails=0,until=0,hiddenAt=0;
const lockNow=()=>{if(cfg.pinHash){$('lock').classList.add('on');$('lp').value=''}};
$('lg').onclick=async()=>{if(fails>=5&&Date.now()<until)return toast('Biraz bekleyin');if(await sha(cfg.pinSalt+$('lp').value)===cfg.pinHash){$('lock').classList.remove('on');fails=0}else{if(++fails>=5)until=Date.now()+30000;toast('Hatalı PIN');$('lp').value=''}};$('lp').onkeydown=e=>{if(e.key==='Enter')$('lg').click()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else if(cfg.pinHash&&Date.now()-hiddenAt>30000)lockNow()});
function onboard(){const P=Core.PROV;$('ob-p').innerHTML=Object.keys(P).map(k=>`<option value="${k}">${P[k].name}</option>`).join('');const l=()=>$('ob-l').textContent='Anahtarı buradan alabilirsin: '+(P[$('ob-p').value]||P.gemini).link;l();$('ob-p').onchange=l;
 $('ob-go').onclick=async()=>{const k=$('ob-k').value.trim();if(!k)return toast('Anahtarı yapıştır');cfg.provider=$('ob-p').value;cfg.keys[cfg.provider]=k;saveCfg();$('onb').classList.remove('on');await refreshModels(true);await askNotif()};$('onb').classList.add('on')}
// ---- başlangıç ----
globalThis.__ready=(async()=>{await initVault();applyTheme();data.hist.slice(-12).forEach(m=>addMsg(m.role==='user'?'user':'bot',m.content));
 if(!Object.values(cfg.keys).some(Boolean))onboard();lockNow();resched();if(cfg.keys.gemini||Object.values(cfg.keys).some(Boolean))refreshModels(true);
 const L=LN();if(L)try{L.addListener('localNotificationActionPerformed',e=>{const x=e.notification&&e.notification.extra;if(x&&x.brief)doBrief();if(x&&x.weekly)doWeekly()})}catch{}})();
