(function(g){
const APP='Kıvılcım';
const PROV={
 gemini:{name:'Gemini',url:'https://generativelanguage.googleapis.com/v1beta/openai',model:'gemini-3.5-flash',link:'aistudio.google.com/apikey (ücretsiz)'},
 openrouter:{name:'OpenRouter (tüm modeller)',url:'https://openrouter.ai/api/v1',model:'meta-llama/llama-3.3-70b-instruct:free',link:'openrouter.ai/keys'},
 openai:{name:'OpenAI',url:'https://api.openai.com/v1',model:'gpt-4o-mini',link:'platform.openai.com/api-keys'},
 groq:{name:'Groq',url:'https://api.groq.com/openai/v1',model:'llama-3.3-70b-versatile',link:'console.groq.com/keys'},
 anthropic:{name:'Claude',url:'https://api.anthropic.com/v1',model:'claude-sonnet-4-5',link:'console.anthropic.com'}};
const sj=s=>{try{return typeof s==='string'?JSON.parse(s||'{}'):s||{}}catch{return{}}};
const T=(name,description,p={},req=[])=>({type:'function',function:{name,description,parameters:{type:'object',properties:Object.fromEntries(Object.entries(p).map(([k,v])=>[k,{type:'string',description:v}])),required:req}}});
const TOOLS=[
 T('add_reminder','Tek seferlik hatırlatma kur',{text:'ne hatırlatılsın',when:'yerel tarih ve saat, biçim YYYY-MM-DDTHH:MM'},['text','when']),
 T('add_routine','Tekrarlayan hatırlatma veya rutin ekle',{text:'metin',time:'HH:MM (24 saat)',day:'boş=her gün; 0=Pazar, 1=Pazartesi ... 6=Cumartesi'},['text','time']),
 T('add_task','Görev listesine görev ekle',{title:'görev'},['title']),
 T('remember','Kullanıcının söylediği kalıcı ve önemli bir bilgiyi hafızaya kaydet',{fact:'bilgi'},['fact']),
 T('kb_search','Kullanıcının bilgi tabanında (yüklediği belge ve notlar) ara',{query:'aranacak konu'},['query']),
 T('make_image','Görsel üret (Gemini anahtarı gerekir)',{prompt:'ayrıntılı tarif, tercihen İngilizce'},['prompt'])];
async function chat(cfg,messages,tools,f){const id=cfg.provider,p=PROV[id];if(!p)return{error:'Bilinmeyen sağlayıcı'};const key=(cfg.keys||{})[id];
 if(!key)return{error:p.name+' anahtarı yok. Ayarlar > Yapay zeka bölümünden girin.'};const model=(cfg.models||{})[id]||(id==='gemini'&&cfg.auto&&cfg.auto.chat)||p.model;
 const go=t=>f(p.url+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key,...(id==='anthropic'?{'anthropic-version':'2023-06-01'}:{})},body:JSON.stringify({model,messages,...(t?{tools:t,tool_choice:'auto'}:{})})});
 let r,noTools=false;try{r=await go(tools);if(r.status===400&&tools){r=await go(null);noTools=true}}catch{return{error:p.name+'’a erişemiyorum (internet bağlantısı var mı?)'}}
 if(!r.ok){let t='';try{t=(await r.text()).slice(0,200)}catch{}return{error:r.status===401||r.status===403?p.name+' anahtarı geçersiz ya da yetkisiz ('+r.status+')':r.status===429?p.name+': kota doldu ya da çok sık istek (429)':p.name+' '+r.status+': '+t}}
 let j;try{j=await r.json()}catch{return{error:p.name+': cevap okunamadı'}}const m=j.choices&&j.choices[0]&&j.choices[0].message;if(!m)return{error:p.name+': boş cevap'};
 return{noTools,message:{role:'assistant',content:m.content||'',tool_calls:(m.tool_calls||[]).map(x=>({id:x.id,function:{name:x.function.name,arguments:sj(x.function.arguments)}})),_raw:m}}}
async function agent(o){const m=[{role:'system',content:o.system},...o.history];let nt=false;
 for(let i=0;i<(o.max||6);i++){const r=await chat(o.cfg,m,o.tools,o.f);if(r.error)return{error:r.error};if(r.noTools)nt=true;m.push(r.message._raw||r.message);const tc=r.message.tool_calls;
  if(!tc.length)return{text:(r.message.content||'').trim()||'(boş cevap)',noTools:nt};
  for(const c of tc){let out;try{out=await o.exec(c.function.name,c.function.arguments)}catch(e){out='Hata: '+e.message}m.push({role:'tool',tool_call_id:c.id,name:c.function.name,content:String(out).slice(0,4000)})}}
 return{text:'İşlem çok uzadı, durdurdum.'}}
// ---- bilgi tabanı (yerel arama) ----
const tokz=s=>(String(s).toLocaleLowerCase('tr').match(/[\p{L}\p{N}]{2,}/gu)||[]).map(w=>w.slice(0,5));
function kbChunks(text){text=String(text);const ch=[];let i=0;while(i<text.length){let e=Math.min(text.length,i+700);if(e<text.length){const p=text.lastIndexOf('. ',e);if(p>i+300)e=p+1}ch.push(text.slice(i,e).trim());i=e}return ch.filter(Boolean)}
function kbSearch(docs,q,k=4){const all=[];docs.forEach(d=>d.chunks.forEach(c=>all.push({n:d.name,c,t:tokz(c)})));if(!all.length)return'Bilgi tabanı boş.';
 const qt=[...new Set(tokz(q))],N=all.length,df={};qt.forEach(w=>df[w]=all.filter(d=>d.t.includes(w)).length);
 const sc=all.map(d=>({d,s:qt.reduce((a,w)=>{const tf=d.t.filter(x=>x===w).length;return a+(tf?(1+Math.log(tf))*Math.log(1+N/(1+df[w])):0)},0)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).slice(0,k);
 return sc.length?sc.map(x=>`[${x.d.n}] ${x.d.c}`).join('\n---\n'):'İlgili kayıt bulunamadı.'}
// ---- bildirimler ----
const hid=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)%2000000000+1};
function routineNotif(r){const[h,mi]=String(r.t).split(':').map(Number);if(!(h>=0&&h<24&&mi>=0&&mi<60))return null;const on={hour:h,minute:mi};if(r.d!==undefined&&r.d!==''&&r.d!==null)on.weekday=(+r.d)+1;return{id:hid('r'+r.id),title:APP,body:r.text,schedule:{on,allowWhileIdle:true}}}
function oneOffNotif(x,now=Date.now()){const t=new Date(x.at).getTime();if(!(t>now))return null;return{id:hid('o'+x.id),title:APP,body:x.text,schedule:{at:new Date(t),allowWhileIdle:true}}}
const briefNotif=()=>({id:777,title:'Günlük brifing',body:'Brifingin hazır. Dokun ve dinle.',extra:{brief:true},schedule:{on:{hour:21,minute:0},allowWhileIdle:true}});
// ---- Gemini yardımcıları (ses, görsel, belge) ----
async function gem(cfg,model,body,f){const key=(cfg.keys||{}).gemini;if(!key)return{error:'Bu özellik için Gemini anahtarı gerekir (ücretsiz). Ayarlar > Yapay zeka.'};
 try{const r=await f('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(j.error)return{error:j.error.message||'Gemini hatası'};return{j}}catch{return{error:'Gemini’ye erişemiyorum (internet?)'}}}
const mdl=(cfg,k,d)=>((cfg.models||{})['gemini_'+k])||((cfg.auto||{})[k==='img'?'image':k])||d;
async function geminiSTT(cfg,b64,mime,f){const r=await gem(cfg,mdl(cfg,'stt',(cfg.auto&&cfg.auto.chat)||'gemini-3.5-flash'),{contents:[{parts:[{text:'Bu Türkçe konuşmayı aynen yazıya dök. Sadece metni yaz.'},{inline_data:{mime_type:mime||'audio/webm',data:b64}}]}]},f);if(r.error)return r;
 const t=r.j.candidates&&r.j.candidates[0]&&r.j.candidates[0].content.parts.map(p=>p.text||'').join('').trim();return t?{text:t}:{error:'Ses anlaşılamadı'}}
function pcmToWavB64(b64){const bin=atob(b64),n=bin.length,buf=new Uint8Array(44+n),dv=new DataView(buf.buffer);const W=(o,s)=>{for(let i=0;i<s.length;i++)buf[o+i]=s.charCodeAt(i)};
 W(0,'RIFF');dv.setUint32(4,36+n,true);W(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,24000,true);dv.setUint32(28,48000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);W(36,'data');dv.setUint32(40,n,true);
 for(let i=0;i<n;i++)buf[44+i]=bin.charCodeAt(i);let s='';for(let i=0;i<buf.length;i+=8192)s+=String.fromCharCode.apply(null,buf.subarray(i,i+8192));return btoa(s)}
async function geminiTTS(cfg,text,f){const r=await gem(cfg,mdl(cfg,'tts','gemini-3.1-flash-tts-preview'),{contents:[{parts:[{text:'Say calmly in a warm, natural voice, in Turkish: '+text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:cfg.gVoice||'Charon'}}}}},f);if(r.error)return r;
 const p=r.j.candidates&&r.j.candidates[0]&&r.j.candidates[0].content.parts.find(x=>x.inlineData);return p?{b64:pcmToWavB64(p.inlineData.data),mime:'audio/wav'}:{error:'Ses üretilemedi'}}
async function geminiImage(cfg,prompt,f){const r=await gem(cfg,mdl(cfg,'img','gemini-3.1-flash-image'),{contents:[{parts:[{text:prompt}]}],generationConfig:{responseModalities:['TEXT','IMAGE']}},f);if(r.error)return r;
 const p=r.j.candidates&&r.j.candidates[0]&&r.j.candidates[0].content.parts.find(x=>x.inlineData);return p?{b64:p.inlineData.data,mime:p.inlineData.mimeType||'image/png'}:{error:'Görsel üretilemedi (ücretsiz kota olmayabilir)'}}
const DOCQ={ozet:'Bu belgeyi Türkçe, öz ve maddeler halinde özetle. Önemli tarih, sınav ve yapılacakları ayrıca listele.',program:'Bu belgedeki haftalık ders programını çıkar. SADECE JSON dizi döndür: [{"gun":1,"saat":"09:00","ders":"Matematik"}]. gun: Pazar=0, Pazartesi=1, ... Cumartesi=6. saat 24 saat HH:MM. Başka hiçbir metin yazma.',kb:'Bu belgedeki tüm metni dili değiştirmeden aynen yaz.',
 ocr:'Bu görseldeki tüm yazıyı olduğu gibi oku. Sadece metni yaz.',solve:'Bu görseldeki soruyu veya denklemi adım adım çöz. Türkçe, kısa ve öğretici anlat, en sonda cevabı belirt.',describe:'Bu görseldeki şekli, çizimi veya diyagramı Türkçe ve kısaca açıkla.',
 what:x=>'Bu fotoğrafta ne var? Türkçe, kısa ve açık anlat.'+(x?' Kullanıcının sorusu: '+x:''),check:x=>'Soru: '+x.q+'\nBeklenen cevap: '+x.a+'\nGörseldeki el yazısı öğrencinin cevabıdır. Cevabına ilk kelime olarak DOĞRU veya YANLIŞ yaz, sonra okuduğun cevabı ve tek cümle geri bildirim ver.'};
async function geminiDoc(cfg,mode,b64,mime,f,extra){const q=typeof DOCQ[mode]==='function'?DOCQ[mode](extra):DOCQ[mode];const r=await gem(cfg,mdl(cfg,'doc',(cfg.auto&&cfg.auto.chat)||'gemini-3.5-flash'),{contents:[{parts:[{text:q},{inline_data:{mime_type:mime,data:b64}}]}]},f);if(r.error)return r;
 const t=r.j.candidates&&r.j.candidates[0]&&r.j.candidates[0].content.parts.map(p=>p.text||'').join('');return t?{text:t}:{error:'Belge okunamadı'}}
function parseProgram(text){let a;try{a=JSON.parse(String(text).replace(/```json|```/g,'').trim())}catch{return null}if(!Array.isArray(a))return null;
 return a.filter(x=>x&&x.saat&&x.ders&&/^\d{1,2}:\d{2}$/.test(String(x.saat))&&x.gun>=0&&x.gun<=6).map(x=>({t:String(x.saat).padStart(5,'0'),text:'Ders: '+x.ders,d:String(x.gun)}))}
function splitSpeech(t){return(String(t).match(/[^.!?\n]+[.!?]*/g)||[String(t)]).map(x=>x.trim()).filter(Boolean).reduce((a,s)=>{const l=a[a.length-1];l&&l.length+s.length<160?a[a.length-1]=l+' '+s:a.push(s);return a},[])}
function briefPrompt(kind,d){return`${kind} kişisel brifing yaz. Sesli okunacak, kısa, Türkçe, samimi. Bölümler: "Bugün" (rutin ve görevler), "Haberler" (aşağıdaki başlıklardan en önemli 3-4 tanesi, uydurma). Veri yoksa kısaca söyle, uydurma.\nBugünün rutinleri: ${d.routines.join(', ')||'yok'}\nAçık görevler: ${d.open.join(', ')||'yok'}\nTamamlanan görevler: ${d.done.join(', ')||'yok'}\nHaber başlıkları:\n${d.news.join('\n')||'yok'}`}

// ---- model listesi, test, görsel motorları ----
const ver=n=>{const m=String(n).match(/gemini-(\d+(?:\.\d+)?)/);return m?parseFloat(m[1]):0};
function pickGemini(names){const n=(names||[]).map(x=>String(x).replace(/^models\//,''));const best=(re,ex)=>n.filter(x=>re.test(x)&&!(ex&&ex.test(x))).sort((a,b)=>ver(b)-ver(a)||a.length-b.length)[0];
 return{chat:best(/^gemini-[\d.]+-flash$/)||best(/^gemini-[\d.]+-flash-lite$/)||best(/flash/,/tts|image|live|audio|embed|robot/),tts:best(/flash-tts/)||best(/tts/),image:best(/^gemini-[\d.]+-flash-image$/)||best(/image/,/lite/)||best(/image/)}}
async function listModels(cfg,f){const id=cfg.provider,p=PROV[id],key=(cfg.keys||{})[id];if(!p||!key)return{error:'Önce anahtarı gir'};
 try{if(id==='gemini'){const r=await f('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key='+key);const j=await r.json();if(j.error)return{error:j.error.message};return{names:(j.models||[]).map(m=>m.name.replace(/^models\//,''))}}
  if(id==='anthropic')return{error:'Claude için model adını elle yaz'};
  const r=await f(p.url+'/models',{headers:{Authorization:'Bearer '+key}});const j=await r.json();if(!r.ok)return{error:(j.error&&j.error.message)||'Hata '+r.status};return{names:(j.data||[]).map(m=>m.id).sort()}}catch{return{error:'Liste alınamadı (internet?)'}}}
async function makeImage(cfg,prompt,f,bin){const e=cfg.imgEngine||'free';
 if(e==='gemini'){const r=await geminiImage(cfg,prompt,f);if(r.error&&/limit: 0|quota|RESOURCE_EXHAUSTED|429/i.test(r.error))return{error:'Ücretsiz Gemini anahtarında görsel üretimi yok (ödeme planı gerekir). Ayarlar > Görsel motoru: "Ücretsiz" seç.'};return r}
 if(e==='openai'){const key=(cfg.keys||{}).openai;if(!key)return{error:'OpenAI anahtarı yok'};try{const r=await f(PROV.openai.url+'/images/generations',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model:(cfg.models||{}).openai_img||'gpt-image-1',prompt,size:'1024x1024'})});const j=await r.json();if(j.error)return{error:j.error.message};const d=j.data&&j.data[0];if(d&&d.b64_json)return{b64:d.b64_json,mime:'image/png'};if(d&&d.url&&bin)return await bin(d.url);return{error:'Görsel gelmedi'}}catch{return{error:'OpenAI’ye erişemiyorum'}}}
 try{const r=await bin('https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=768&height=768&nologo=true&seed='+Math.floor(Math.random()*1e6));return r&&r.b64?r:{error:'Ücretsiz görsel servisi cevap vermedi'}}catch{return{error:'Ücretsiz görsel servisi şu an çalışmıyor. Biraz sonra dene ya da başka motor seç.'}}}
async function testFeature(cfg,kind,f,bin){
 if(kind==='chat'){const r=await chat(cfg,[{role:'user',content:'Sadece "tamam" yaz.'}],null,f);return r.error?{ok:false,msg:r.error}:{ok:true,msg:'Çalışıyor: '+(r.message.content||'').slice(0,30)}}
 if(kind==='tools'){const r=await chat(cfg,[{role:'user',content:'Görev ekle: deneme görevi'}],TOOLS,f);if(r.error)return{ok:false,msg:r.error};if(r.noTools)return{ok:false,msg:'Bu model araç çağırmayı kabul etmedi. Hatırlatma/kayıt işleri çalışmaz; başka model seç.'};return r.message.tool_calls.length?{ok:true,msg:'Araç çağırma çalışıyor'}:{ok:false,msg:'Model araç çağırmadı. Daha güçlü bir model seç.'}}
 if(kind==='voice'){const r=await gem(cfg,mdl(cfg,'stt',(cfg.auto&&cfg.auto.chat)||'gemini-3.5-flash'),{contents:[{parts:[{text:'tamam yaz'}]}]},f);return r.error?{ok:false,msg:'Ses tanıma/belge modeli: '+r.error}:{ok:true,msg:'Ses tanıma ve belge modeli erişilebilir'}}
 if(kind==='tts'){const r=await geminiTTS(cfg,'Merhaba',f);return r.error?{ok:false,msg:'Seslendirme: '+r.error}:{ok:true,msg:'Seslendirme çalışıyor'}}
 if(kind==='image'){const r=await makeImage(cfg,'a small blue circle on white background',f,bin);return r.error?{ok:false,msg:r.error}:{ok:true,msg:'Görsel motoru çalışıyor'}}
 return{ok:false,msg:'Bilinmeyen test'}}
// ---- kasa (anahtarları şifreli saklama), yedek ----
const toB64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)},fromB64=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
async function vaultKey(store){let k=await store.get('vk');if(!k){k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);await store.set('vk',k)}return k}
async function vaultEnc(key,obj){const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(obj)));return{iv:toB64(iv),ct:toB64(new Uint8Array(ct))}}
async function vaultDec(key,o){const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(o.iv)},key,fromB64(o.ct));return JSON.parse(new TextDecoder().decode(p))}
const backupPack=o=>JSON.stringify({v:1,t:Date.now(),...o});
function backupUnpack(t){const o=JSON.parse(t);if(!o||o.v!==1)throw new Error('Yedek dosyası tanınmadı');return o}
// ---- ders: test, kart, tekrar ----
function parseJsonArr(t){try{const a=JSON.parse(String(t).replace(/```json|```/g,'').trim());return Array.isArray(a)?a:null}catch{return null}}
const quizPrompt=(n,src)=>`Aşağıdaki metne göre ${n} adet çoktan seçmeli soru üret. SADECE JSON dizi döndür: [{"q":"soru","o":["A şıkkı","B şıkkı","C şıkkı","D şıkkı"],"a":0,"e":"kısa açıklama"}]. a doğru şıkkın sıra numarası (0'dan başlar). Türkçe yaz.\n\nMETİN:\n${src}`;
const cardsPrompt=(n,src)=>`Aşağıdaki metinden ${n} adet çalışma kartı çıkar. SADECE JSON dizi döndür: [{"q":"ön yüz (soru)","a":"arka yüz (kısa cevap)"}]. Türkçe yaz.\n\nMETİN:\n${src}`;
const parseQuiz=t=>{const a=parseJsonArr(t);return a&&a.filter(x=>x&&x.q&&Array.isArray(x.o)&&x.o.length>=2&&Number.isInteger(x.a)&&x.a>=0&&x.a<x.o.length)};
const parseCards=t=>{const a=parseJsonArr(t);return a&&a.filter(x=>x&&x.q&&x.a).map(x=>({q:String(x.q),a:String(x.a)}))};
const BOX=[0,1,2,4,8,16];
const cardGrade=(c,ok,now=Date.now())=>{const b=ok?Math.min(5,(c.box||1)+1):1;return{...c,box:b,due:now+BOX[b]*864e5}};
const dueCards=(cards,now=Date.now())=>cards.filter(c=>!c.due||c.due<=now);
// ---- diğer yardımcılar ----
function htmlToText(h){return String(h).replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim()}
function streak(dates,today){const s=new Set(dates);const d=new Date(today+'T12:00:00');let n=0;if(!s.has(today))d.setDate(d.getDate()-1);while(s.has(d.toISOString().slice(0,10))){n++;d.setDate(d.getDate()-1)}return n}
const inQuiet=(hhmm,q)=>{if(!q||!q.from||!q.to)return false;const t=String(hhmm).padStart(5,'0');return q.from<q.to?t>=q.from&&t<q.to:t>=q.from||t<q.to};
const TONES={samimi:'Samimi ve sıcak konuş.',resmi:'Resmi ve saygılı konuş.',ogretmen:'Sabırlı bir öğretmen gibi adım adım anlat, örnek ver.',kisa:'Çok kısa ve net cevap ver.',esprili:'Hafif esprili ama saygılı konuş.'};
const summaryPrompt=(kind,d)=>`${kind} özetimi yaz. Sesli okunacak, kısa, Türkçe, motive edici. Sadece verilen verileri kullan, uydurma.\nTamamlanan görevler: ${d.done.join(', ')||'yok'}\nAçık görevler: ${d.open.join(', ')||'yok'}\nAlışkanlıklar (seri): ${d.habits.join(', ')||'yok'}\nÇalışma (pomodoro) sayısı: ${d.pomos}\nYaklaşan sınavlar: ${d.exams.join(', ')||'yok'}`;
const examNotifs=(e,now=Date.now())=>[7,1].map(n=>{const t=new Date(e.date+'T09:00:00');t.setDate(t.getDate()-n);return t.getTime()>now?{id:hid('e'+e.id+n),title:APP,body:e.name+' sınavına '+n+' gün kaldı',schedule:{at:t,allowWhileIdle:true}}:null}).filter(Boolean);
const weeklyNotif=()=>({id:778,title:'Haftalık özet',body:'Haftalık özetin hazır. Dokun ve dinle.',extra:{weekly:true},schedule:{on:{weekday:1,hour:20,minute:0},allowWhileIdle:true}});

const api={listModels,pickGemini,makeImage,testFeature,vaultKey,vaultEnc,vaultDec,backupPack,backupUnpack,parseJsonArr,quizPrompt,cardsPrompt,parseQuiz,parseCards,cardGrade,dueCards,htmlToText,streak,inQuiet,TONES,summaryPrompt,examNotifs,weeklyNotif,toB64,fromB64,APP,PROV,TOOLS,chat,agent,tokz,kbChunks,kbSearch,hid,routineNotif,oneOffNotif,briefNotif,geminiSTT,geminiTTS,geminiImage,geminiDoc,pcmToWavB64,parseProgram,splitSpeech,briefPrompt};
if(typeof module!=='undefined')module.exports=api;else g.Core=api})(typeof window!=='undefined'?window:globalThis);
