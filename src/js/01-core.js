
const KEY='ncs_accounts_v2',$=id=>document.getElementById(id);
const E=(id,t,type,desc,cat,amt,x)=>({id,d:'2026-10-08',t,type,desc,cat,pay:'Cash',amt,...x});
const seed=()=>({start:0,theme:'auto',dayStart:'06:00',dayEnd:'18:00',sound:false,entries:[
 E(1,'20:30','Sale','Sales till 8:30 PM','Printing',55100),
 E(2,'20:30','Purchase','Purchases till 8:30 PM','Stock',27560,{act:36550,adj:1}),
 E(3,'20:30','Adjustment','Cash adjustment · Extra cash','',9010),
 E(4,'21:46','Sale','Sales till 9:46 PM','Stationery',37500),
 E(5,'21:46','Purchase','Purchases till 9:46 PM','Stock',24360,{act:49750}),
 E(6,'23:47','Sale','Sales till 11:47 PM','Computer Service',4610),
 E(7,'23:47','Purchase','Tea & snacks','Other',10,{act:55280})]});
 let S,rawStorageAtLoad=null,storageLoadError=null,recoveryBackupKey='',recoveryRaw=null;
 try{rawStorageAtLoad=localStorage.getItem(KEY);S=rawStorageAtLoad?JSON.parse(rawStorageAtLoad):seed()}
 catch(e){storageLoadError=e;recoveryRaw=rawStorageAtLoad;S=seed()}
S.names=S.names||{};S.parties=S.parties||{};
try{if(!S.location){var savedLoc=localStorage.getItem('ncs_location_v1');if(savedLoc)S.location=JSON.parse(savedLoc)}}catch(e){}
if(!Array.isArray(S.walletDates))S.walletDates=[];
if(!Array.isArray(S.counts))S.counts=[];
if(!S.sync&&window.NCS_CONFIG&&/^https:\/\//.test(NCS_CONFIG.url||'')&&NCS_CONFIG.key)S.sync={url:NCS_CONFIG.url,key:NCS_CONFIG.key};
const LH=new Map(),sig=x=>JSON.stringify(x,(k,v)=>k==='u'?undefined:v),COLS=['entries','products','bills','moves','cust','ltx','atts','tasks','brams'];
let META_SIGS={days:{},walletDates:{},wManual:{}};
function ensureCols(){COLS.forEach(c=>{S[c]=S[c]||[]});S.days=S.days||{};S.log=S.log||[]}
function metaSig(x){return JSON.stringify(x,(k,v)=>k==='u'?undefined:v)}
function primeMetaSigs(){
  META_SIGS={days:{},walletDates:{},wManual:{}};
  Object.keys(S.days||{}).forEach(k=>META_SIGS.days[k]=metaSig(S.days[k]));
  (S.walletDates||[]).forEach(x=>{if(x&&x.d)META_SIGS.walletDates[x.d]=metaSig(x)});
  Object.keys(S.wManual||{}).forEach(k=>META_SIGS.wManual[k]=metaSig(S.wManual[k]));
}
function primeLH(){LH.clear();COLS.forEach(c=>S[c].forEach(x=>LH.set(c+x.id,sig(x))));if(S.users)LH.set('users',sig(S.users));primeMetaSigs()}
function stampChanged(){
  let maxU=Number(S._lastU)||0;
  COLS.forEach(c=>S[c].forEach(x=>{maxU=Math.max(maxU,Number(x.u)||0)}));
  if(S.users)maxU=Math.max(maxU,Number(S.users.u)||0);
  Object.keys(S.days||{}).forEach(k=>{maxU=Math.max(maxU,Number(S.days[k]&&S.days[k].u)||0)});
  (S.walletDates||[]).forEach(x=>{maxU=Math.max(maxU,Number(x&&x.u)||0)});
  Object.keys(S.wManualU||{}).forEach(k=>{maxU=Math.max(maxU,Number(S.wManualU[k])||0)});
  const now=Math.max(Date.now(),maxU+1,(window.NcsSync&&typeof window.NcsSync.nextU==='function')?window.NcsSync.nextU():0);
  if (S._lastU === undefined || S._lastU < now) S._lastU = now;
  COLS.forEach(c=>S[c].forEach(x=>{
    const k=c+x.id,j=sig(x);
    if(LH.get(k)!==j){
      x.u=now;
      LH.set(k,j);
    }
  }));
  if(S.users){
    const j=sig(S.users);
    if(LH.get('users')!==j){
      S.users.u=now;
      LH.set('users',j);
    }
  }
  Object.keys(S.days||{}).forEach(k=>{
    const j=metaSig(S.days[k]);
    if(META_SIGS.days[k]!==j)S.days[k].u=now;
  });
  (S.walletDates||[]).forEach(x=>{
    if(!x||!x.d)return;
    const j=metaSig(x);
    if(META_SIGS.walletDates[x.d]!==j)x.u=now;
  });
  S.wManualU=S.wManualU||{};
  Object.keys(S.wManual||{}).forEach(k=>{
    if(META_SIGS.wManual[k]!==metaSig(S.wManual[k]))S.wManualU[k]=now;
  });
  primeMetaSigs();
}
ensureCols();primeLH();

const NcsDB = (function() {
  const DB_NAME = 'ncs_idb_v1';
  const STORE_NAME = 'state';
  let dbPromise = null;
  let writeQueue=Promise.resolve();

  function isSupported() {
    try {
      return typeof window !== 'undefined' && !!window.indexedDB;
    } catch (e) {
      return false;
    }
  }

  function getDB() {
    if (!isSupported()) return Promise.resolve(null);
    if (!dbPromise) {
      dbPromise = new Promise(function(resolve) {
        try {
          const req = window.indexedDB.open(DB_NAME, 1);
          req.onupgradeneeded = function(e) {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
          };
          req.onsuccess = function(e) { resolve(e.target.result); };
          req.onerror = function() { resolve(null); };
        } catch (err) {
          resolve(null);
        }
      });
    }
    return dbPromise;
  }

  return {
    isSupported: isSupported,
    get: function(key) {
      return getDB().then(function(db) {
        if (!db) return null;
        return new Promise(function(resolve) {
          try {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const req = store.get(key);
            req.onsuccess = function() { resolve(req.result || null); };
            req.onerror = function() { resolve(null); };
          } catch (e) {
            resolve(null);
          }
        });
      });
    },
    set: function(key, val) {
      const write=writeQueue.then(function(){return getDB()}).then(function(db) {
        if (!db) return false;
        return new Promise(function(resolve) {
          let settled=false;
          const finish=function(ok){if(settled)return;settled=true;resolve(ok)};
          try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.put(val, key);
            tx.oncomplete = function() { finish(true); };
            tx.onerror = function() { finish(false); };
            tx.onabort = function() { finish(false); };
          } catch (e) {
            finish(false);
          }
        });
      });
      writeQueue=write.then(function(){},function(){});
      return write;
    }
  };
})();

// Background check to synchronize from IndexedDB if it has a newer revision
if (typeof window !== 'undefined' && NcsDB.isSupported()) {
  NcsDB.get(KEY).then(function(idbState) {
    if (idbState && idbState.rev && (!S || !S.rev || idbState.rev > S.rev)) {
      console.log('IndexedDB has newer state (rev ' + idbState.rev + ' > ' + (S ? S.rev : 0) + '), updating active state...');
      S = idbState;
      window.S = S;
      ensureCols();
      primeLH();
      if (typeof redrawActiveView === 'function') redrawActiveView();
    } else if (S) {
      NcsDB.set(KEY, S);
    }
  }).catch(function(err) {
    console.warn('IndexedDB initial sync warning:', err);
  });
}

let storageFailureActive=false;
function storageNotice(message){
  let box=document.getElementById('ncsStorageNotice');
  if(!message){if(box)box.style.display='none';return}
  if(!box){
    box=document.createElement('div');
    box.id='ncsStorageNotice';
    box.setAttribute('role','alert');
    box.style.cssText='position:fixed;left:12px;right:12px;bottom:86px;z-index:380;padding:12px 14px;border:1px solid var(--warn);border-radius:12px;background:var(--card);color:var(--ink);box-shadow:0 6px 24px rgba(0,0,0,.22);display:none;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap';
    const text=document.createElement('span');text.dataset.storageMessage='1';
    const button=document.createElement('button');button.type='button';button.className='ghost';button.setAttribute('aria-label','Dismiss');button.textContent='Dismiss';
    button.onclick=function(){box.style.display='none';window._storageWarnDismissed=true};
    box.append(text,button);document.body.appendChild(box);
  }
  box.querySelector('[data-storage-message]').textContent=message;
  box.style.display='flex';
}

const persist=async()=>{
  let sStr='';
  try{
    if(storageLoadError){
      if(rawStorageAtLoad===null)throw new Error('Could not preserve the unreadable saved data');
      recoveryBackupKey=KEY+'_recovery_'+Date.now();
      localStorage.setItem(recoveryBackupKey,rawStorageAtLoad);
      recoveryRaw=rawStorageAtLoad;
      storageLoadError=null;
    }
    const persistedState=Object.assign({},S);
    if(S.changeMeVault)delete persistedState.changeMe;
    delete persistedState._cmLegacyPending;
    delete persistedState._cmPrivacyBlocked;
    sStr=JSON.stringify(persistedState);
    if(sStr.length>4000000&&!window._storageWarnDismissed){
      storageNotice(lb('Storage advisory: Data size is high ('+Math.round(sStr.length/1024)+' KB). Consider exporting a backup JSON soon.','স্টোরেজ নোটিশ: ডেটার আকার ('+Math.round(sStr.length/1024)+' KB)। শিগগিরই একটি ব্যাকআপ JSON ডাউনলোড করুন.'));
    }
    let lsOk=true;
    try {
      localStorage.setItem(KEY,sStr);
    } catch(lsErr) {
      lsOk=false;
      console.warn('localStorage.setItem failed; the synchronous save could not confirm persistence', lsErr);
    }
    if(lsOk){
      if(NcsDB.isSupported())NcsDB.set(KEY,JSON.parse(sStr)).then(function(ok){if(!ok)console.warn('IndexedDB mirror write failed; localStorage copy is intact')}).catch(function(err){console.warn('IndexedDB mirror write failed; localStorage copy is intact',err)});
      if(storageFailureActive){storageNotice('');storageFailureActive=false}
      return true;
    }
    if(NcsDB.isSupported()){
      storageFailureActive=true;
      storageNotice('Browser storage is full. Saving to IndexedDB…');
      const idbOk=await NcsDB.set(KEY,JSON.parse(sStr));
      if(idbOk){storageNotice('Saved to IndexedDB. Browser storage is full; download a backup and free space.');return true}
    }
    storageFailureActive=true;
    storageNotice('Save failed: browser storage is full or unavailable. Changes are only in memory. Download a backup, free space, and try again.');
    return false;
  }catch(e){
    console.error('Local save failed',e);
    storageFailureActive=true;
    storageNotice('Save failed: browser storage is full or unavailable. Download a backup and free space.');
    return false;
  }
};
 
const save=async()=>{
    S.rev=(S.rev||0)+1;
    try{ledReconcile()}catch(e){console.error('Ledger link failed',e)}
    stampChanged();
    const ok=await persist();
    if(ok)schedule();
    return ok;
};

function selectAccountsDate(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  if(date>todayIso()){if(typeof ltoast==='function')ltoast(lb('Future dates are not allowed','ভবিষ্যতের তারিখ নির্বাচন করা যাবে না'));return false}
  if(date<NCS_MIN_DATE){if(typeof ltoast==='function')ltoast(lb('Date cannot be before November 2020','নভেম্বর ২০২০ এর আগের তারিখ গ্রহণযোগ্য নয়'));return false}
  cur=date;
  if(typeof U!=='undefined'&&U&&typeof go==='function'){
    if(typeof CUR!=='undefined'&&CUR!=='acc'){window._ncsDateTarget=true;go('acc')}
    else{if(typeof reset==='function')reset();if(typeof render==='function')render()}
  }else{if(typeof reset==='function')reset();if(typeof render==='function')render()}
  return true;
}

const NCS_MIN_DATE='2020-11-01';
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const todayIso=()=>iso(new Date());
let cur=todayIso(),editing=null;
const n=v=>Number(v).toLocaleString('en-US'),tk=v=>'৳'+n(v);
const money=v=>v?n(v):'–',dif=v=>v===0?'0':(v>0?'+':'−')+n(Math.abs(v)),dc=v=>v>0?'pos':v<0?'neg':'zero';
const t12=t=>{const h=+t.slice(0,2);return ((h+11)%12+1)+':'+t.slice(3,5)+' '+(h<12?'AM':'PM')};
const r2=x=>Math.round((+x||0)*100)/100;

/* 7 days, 7 distinct colors */
const DAY_COLORS=['#EF4444','#F59E0B','#10B981','#0EA5E9','#8B5CF6','#16A34A','#6366F1'];
const DAY_NAMES_EN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DAY_NAMES_BN=['রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার','শনিবার'];

function toBnNum(num){
  var bn=['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
  return String(num!=null?num:'').replace(/[0-9]/g,function(d){return bn[+d]||d});
}

function getBengaliDate(d){
  var date=d?(typeof d==='string'?new Date(d+'T00:00:00'):d):new Date();
  var year=date.getFullYear(),month=date.getMonth(),day=date.getDate();
  var isLeap=(year%4===0&&year%100!==0)||(year%400===0);
  var bnMonths=['বৈশাখ','জ্যৈষ্ঠ','আষাঢ়','শ্রাবণ','ভাদ্র','আশ্বিন','কার্তিক','অগ্রহায়ণ','পৌষ','মাঘ','ফাল্গুন','চৈত্র'];
  var bnYear=(month>3||(month===3&&day>=14))?year-593:year-594;
  var bDay=1,bMonthName='';
  if(month===0&&day<15){bDay=day+16;bMonthName=bnMonths[8]}
  else if(month===0||(month===1&&day<14)){bDay=month===0?day-14:day+17;bMonthName=bnMonths[9]}
  else if(month===1||(month===2&&day<15)){bDay=month===1?day-13:day+(isLeap?16:15);bMonthName=bnMonths[10]}
  else if(month===2||(month===3&&day<14)){bDay=month===2?day-14:day+17;bMonthName=bnMonths[11]}
  else if(month===3||(month===4&&day<15)){bDay=month===3?day-13:day+17;bMonthName=bnMonths[0]}
  else if(month===4||(month===5&&day<15)){bDay=month===4?day-14:day+17;bMonthName=bnMonths[1]}
  else if(month===5||(month===6&&day<16)){bDay=month===5?day-14:day+16;bMonthName=bnMonths[2]}
  else if(month===6||(month===7&&day<16)){bDay=month===6?day-15:day+16;bMonthName=bnMonths[3]}
  else if(month===7||(month===8&&day<16)){bDay=month===7?day-15:day+16;bMonthName=bnMonths[4]}
  else if(month===8||(month===9&&day<17)){bDay=month===8?day-15:day+15;bMonthName=bnMonths[5]}
  else if(month===9||(month===10&&day<16)){bDay=month===9?day-16:day+15;bMonthName=bnMonths[6]}
  else if(month===10||(month===11&&day<16)){bDay=month===10?day-15:day+15;bMonthName=bnMonths[7]}
  else{bDay=day-15;bMonthName=bnMonths[8]}
  return{day:bDay,month:bMonthName,year:bnYear,text:toBnNum(bDay)+' '+bMonthName+' '+toBnNum(bnYear)+' বঙ্গাব্দ'};
}

var HIJRI_MONTHS_BN=['মুহররম','সফর','রবিউল আউয়াল','রবিউস সানি','জুমাদাল উলা','জুমাদাস সানিয়া','রজব','শাবান','রমজান','শাওয়াল','জিলকদ','জিলহজ্জ'];
var HIJRI_MONTHS_EN=['Muharram','Safar','Rabi\' al-Awwal','Rabi\' al-Thani','Jumada al-Awwal','Jumada al-Thani','Rajab','Sha\'ban','Ramadan','Shawwal','Dhu al-Qi\'dah','Dhu al-Hijjah'];

function getHijriDate(d){
  var date=d?(typeof d==='string'?new Date(d+'T00:00:00'):d):new Date();
  try{
    var formatter=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{day:'numeric',month:'numeric',year:'numeric'});
    var parts=formatter.formatToParts(date);
    var dayPart=(parts.find(function(p){return p.type==='day'})||{}).value||'16';
    var monthPart=(parts.find(function(p){return p.type==='month'})||{}).value||'5';
    var yearPart=(parts.find(function(p){return p.type==='year'})||{}).value||'1448';
    var hDay=parseInt(dayPart,10);
    var hMonthIdx=(parseInt(monthPart,10)-1+12)%12;
    var hYear=parseInt(yearPart,10);
    var monthBn=HIJRI_MONTHS_BN[hMonthIdx]||'জুমাদাল উলা';
    var monthEn=HIJRI_MONTHS_EN[hMonthIdx]||'Jumada al-Awwal';
    return{
      day:hDay,
      monthBn:monthBn,
      monthEn:monthEn,
      year:hYear,
      textBn:toBnNum(hDay)+' '+monthBn+' '+toBnNum(hYear)+' হিজরি',
      textEn:hDay+' '+monthEn+' '+hYear+' AH'
    };
  }catch(e){
    return{day:16,monthBn:'জুমাদাল উলা',monthEn:'Jumada al-Awwal',year:1448,textBn:'১৬ জুমাদাল উলা ১৪৪৮ হিজরি',textEn:'16 Jumada al-Awwal 1448 AH'};
  }
}

function dayColor(d){
  var x=typeof d==='number'?d:(new Date((typeof d==='string'?d:iso(d))+'T00:00:00')).getDay();
  return DAY_COLORS[x]||DAY_COLORS[0];
}

const label=d=>{
  const x=new Date(d+'T00:00:00');
  const dow=x.getDay();
  const c=dayColor(dow);
  const wName=S.lang==='bn'?DAY_NAMES_BN[dow]:DAY_NAMES_EN[dow];
  const dateStr=S.lang==='bn'?(toBnNum(x.getDate())+'.'+toBnNum(String(x.getMonth()+1).padStart(2,'0'))+'.'+toBnNum(x.getFullYear())):(x.getDate()+'.'+String(x.getMonth()+1).padStart(2,'0')+'.'+x.getFullYear());
  return dateStr+' · <span class="day-chip" style="color:'+c+';background:'+c+'18;border:1px solid '+c+'44">'+wName+'</span>';
};

/* Strict calendar rules: Min Nov 2020 & ban future dates */
function enforceDateInput(el){
  if(!el||el.type!=='date')return;
  if(!el.dataset.allowPastMin&&(!el.min||el.min<NCS_MIN_DATE)){
    el.min=NCS_MIN_DATE;
  }
  if(!el.dataset.allowFuture&&(!el.max||el.max>todayIso())){
    el.max=todayIso();
  }
}

function applyDateInputRules(root){
  var scope=root||document;
  if(!scope.querySelectorAll)return;
  scope.querySelectorAll('input[type="date"]').forEach(enforceDateInput);
}

if(typeof MutationObserver!=='undefined'&&typeof document!=='undefined'){
  new MutationObserver(function(mutations){
    mutations.forEach(function(m){
      if(m.type==='childList'){
        m.addedNodes.forEach(function(node){
          if(node.nodeType===1){
            if(node.tagName==='INPUT'&&node.type==='date')enforceDateInput(node);
            else if(node.querySelectorAll)node.querySelectorAll('input[type="date"]').forEach(enforceDateInput);
          }
        });
      }
    });
  }).observe(document.documentElement,{childList:true,subtree:true});
}
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const csvCell=s=>{const v=String(s??''),safe=/^[\s\u0000-\u001f]*[=+\-@]/.test(v)?"'"+v:v;return'"'+safe.replace(/"/g,'""')+'"'}
const sorted=()=>[...S.entries].filter(e=>!e.removed).sort((a,b)=>{const x=a.d+a.t,y=b.d+b.t;return x<y?-1:x>y?1:a.id-b.id});
const cash=e=>(e.void||e.removed)?0:e.type==='Sale'?(e.pay==='Cash'?e.amt:0):e.type==='Purchase'?(e.pay==='Cash'?-e.amt:0):e.type==='Ledger'?(e.w?0:(e.ld==='in'?e.amt:-e.amt)):e.type==='Deposit'?e.amt:e.type==='Withdrawal'?-e.amt:e.amt;


async function encryptBackup(dataStr, password) {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(dataStr));
  return {
    app: 'NCS Daily Accounts',
    encrypted: true,
    alg: 'AES-GCM-256',
    salt: Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join(''),
    iv: Array.from(iv).map(b => b.toString(16).padStart(2, '0')).join(''),
    data: Array.from(new Uint8Array(encrypted)).map(b => b.toString(16).padStart(2, '0')).join('')
  };
}

async function decryptBackup(encObj, password) {
  const enc = new TextEncoder();
  const salt = new Uint8Array(encObj.salt.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
  const iv = new Uint8Array(encObj.iv.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
  const data = new Uint8Array(encObj.data.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, data);
  return new TextDecoder().decode(decrypted);
}

const DEFAULT_PRESETS = [
  { id: 'copy', name: 'Photocopy', bn: 'ফটোকপি', price: 5, icon: '📄', cat: 'Photocopy' },
  { id: 'print', name: 'Computer Print', bn: 'কম্পিউটার প্রিন্ট', price: 10, icon: '🖨️', cat: 'Computer Print' },
  { id: 'color', name: 'Color Print', bn: 'কালার প্রিন্ট', price: 20, icon: '🎨', cat: 'Color Print' },
  { id: 'photo', name: 'Photo Print', bn: 'ছবি প্রিন্ট', price: 30, icon: '🖼️', cat: 'Photo' },
  { id: 'lam', name: 'Lamination', bn: 'লেমিনেটিং', price: 30, icon: '📑', cat: 'Lamination' },
  { id: 'online', name: 'Online Application', bn: 'অনলাইন আবেদন', price: 50, icon: '🌐', cat: 'Online Service' },
  { id: 'scan', name: 'Document Scan', bn: 'স্ক্যানিং', price: 10, icon: '🔍', cat: 'Scan' }
];

function getPresets() {
  return (S.presets && Array.isArray(S.presets) && S.presets.length) ? S.presets : DEFAULT_PRESETS;
}
