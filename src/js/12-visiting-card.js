var _ncsVcData=null,_ncsVcBound=false,_ncsVcUiLang='';
function ncsVcDefaults(lang){
  lang=lang==='bn'?'bn':'en';
  return {
    template:'modern',orientation:'landscape',language:lang,
    company:lang==='bn'?SHOP_BN:SHOP_EN,
    owner:lang==='bn'?SHOP_PROP_BN:SHOP_PROP_EN,
    role:lang==='bn'?'স্বত্বাধিকারী':'Proprietor',
    tagline:lang==='bn'?SHOP_TAGLINE_BN:SHOP_TAGLINE_EN,
    phone:lang==='bn'?toBnNum(SHOP_PHONES):SHOP_PHONES,
    email:SHOP_EMAIL,address:lang==='bn'?SHOP_ADDR_BN:SHOP_ADDR_EN,
    primary:'#10243a',accent:'#0f766e',text:'#f8fafc',logoData:''
  };
}
function ncsVcClean(data){
  var base=ncsVcDefaults(data&&data.language||S.lang),out=Object.assign(base,data||{});
  if(!['modern','classic','minimal'].includes(out.template))out.template='modern';
  if(!['landscape','portrait'].includes(out.orientation))out.orientation='landscape';
  ['primary','accent','text'].forEach(function(k){if(!/^#[0-9a-f]{6}$/i.test(out[k]))out[k]=base[k]});
  if(typeof out.logoData!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(out.logoData))out.logoData='';
  return out;
}
function ncsVcCardMarkup(data,printCard){
  var orientation=data.orientation==='portrait'?'portrait':'landscape';
  var contacts=[];
  if(data.phone)contacts.push('<span><i aria-hidden="true">☎</i><bdi>'+esc(data.phone)+'</bdi></span>');
  if(data.email)contacts.push('<span><i aria-hidden="true">✉</i><bdi>'+esc(data.email)+'</bdi></span>');
  if(data.address)contacts.push('<span><i aria-hidden="true">⌖</i><bdi>'+esc(data.address)+'</bdi></span>');
  return '<article class="ncs-vc-card ncs-vc-'+esc(data.template)+' ncs-vc-'+orientation+(printCard?' ncs-vc-print-card':'')+'" style="--nvc-primary:'+esc(data.primary)+';--nvc-accent:'+esc(data.accent)+';--nvc-text:'+esc(data.text)+'" aria-label="'+esc(data.company)+' visiting card">'+
    '<div class="ncs-vc-card-shape" aria-hidden="true"></div><div class="ncs-vc-card-inner">'+
      '<div class="ncs-vc-brand"><img src="'+esc(data.logoData||'icon-192.png')+'" alt=""><div><strong dir="auto">'+esc(data.company||lb('Your shop name','আপনার দোকানের নাম'))+'</strong><small dir="auto">'+esc(data.tagline||'')+'</small></div></div>'+
      '<div class="ncs-vc-rule" aria-hidden="true"></div>'+
      '<div class="ncs-vc-details"><div class="ncs-vc-owner"><strong dir="auto">'+esc(data.owner||'')+'</strong><small dir="auto">'+esc(data.role||'')+'</small></div><div class="ncs-vc-contacts">'+contacts.join('')+'</div></div>'+
    '</div></article>';
}
function renderNcsVisitingCard(){
  var host=$('visitingCardMaker');if(!host||!_ncsVcData)return;
  var d=_ncsVcData;
  var fields=[
    ['company',lb('Shop name','দোকানের নাম'),80],['owner',lb('Owner name','মালিকের নাম'),70],['role',lb('Role','পদবি'),40],
    ['tagline',lb('Services / tagline','সেবা / ট্যাগলাইন'),140],['phone',lb('Phone numbers','ফোন নম্বর'),55],
    ['email',lb('Email','ইমেইল'),90],['address',lb('Address','ঠিকানা'),100]
  ];
  host.innerHTML='<article class="card ncs-vc-maker">'+
    '<header class="ncs-vc-maker-head"><div><span class="ncs-vc-eyebrow">'+lb('SHOP BRANDING','দোকানের পরিচিতি')+'</span><h2 id="visitingCardHeading">'+lb('Visiting Card Maker','ভিজিটিং কার্ড ডিজাইন')+'</h2><p>'+lb('A ready-to-edit NCS shop card. Changes save with your app data.','NCS দোকানের প্রস্তুত কার্ড। পরিবর্তন অ্যাপের তথ্যের সাথে সংরক্ষিত হবে।')+'</p></div><div class="ncs-vc-head-actions"><button type="button" class="ghost" data-vc-action="reset">'+lb('Reset shop design','দোকানের ডিজাইন ফিরিয়ে নিন')+'</button></div></header>'+
    '<div class="ncs-vc-layout"><section class="ncs-vc-controls" aria-label="'+lb('Card customization','কার্ড কাস্টমাইজ')+'">'+
      '<div class="ncs-vc-form-section"><h3>'+lb('Shop details','দোকানের তথ্য')+'</h3><div class="ncs-vc-locale-actions"><button type="button" class="ghost" data-vc-action="preset-en">'+lb('English details','ইংরেজি তথ্য')+'</button><button type="button" class="ghost" data-vc-action="preset-bn">'+lb('Bangla details','বাংলা তথ্য')+'</button></div>'+fields.map(function(f){return '<label>'+f[1]+'<input data-vc-field="'+f[0]+'" maxlength="'+f[2]+'" value="'+esc(d[f[0]]||'')+'"'+(f[0]==='email'?' type="email" autocomplete="email"':f[0]==='phone'?' type="tel" autocomplete="tel"':' type="text"')+'></label>'}).join('')+'</div>'+
      '<div class="ncs-vc-form-section"><h3>'+lb('Design','ডিজাইন')+'</h3><label>'+lb('Layout','লেআউট')+'<select data-vc-field="template"><option value="modern"'+(d.template==='modern'?' selected':'')+'>'+lb('NCS Modern','NCS মডার্ন')+'</option><option value="classic"'+(d.template==='classic'?' selected':'')+'>'+lb('Classic','ক্লাসিক')+'</option><option value="minimal"'+(d.template==='minimal'?' selected':'')+'>'+lb('Minimal','মিনিমাল')+'</option></select></label><label>'+lb('Card direction','কার্ডের দিক')+'<select data-vc-field="orientation"><option value="landscape"'+(d.orientation==='landscape'?' selected':'')+'>'+lb('Landscape','আড়াআড়ি')+'</option><option value="portrait"'+(d.orientation==='portrait'?' selected':'')+'>'+lb('Portrait','লম্বা')+'</option></select></label><div class="ncs-vc-colors">'+[['primary',lb('Background','ব্যাকগ্রাউন্ড')],['accent',lb('Accent','অ্যাকসেন্ট')],['text',lb('Text','লেখা')]].map(function(x){return '<label>'+x[1]+'<input type="color" data-vc-field="'+x[0]+'" value="'+esc(d[x[0]])+'"></label>'}).join('')+'</div><div class="ncs-vc-logo-tools"><label class="ghost ncs-vc-upload">'+lb('Upload logo','লোগো দিন')+'<input type="file" data-vc-logo accept="image/png,image/jpeg,image/webp" hidden></label><button type="button" class="ghost" data-vc-action="clear-logo">'+lb('Use NCS logo','NCS লোগো ব্যবহার করুন')+'</button></div></div>'+
      '<p class="ncs-vc-save-state" data-vc-status role="status">'+lb('Saved with app data','অ্যাপের তথ্যের সাথে সংরক্ষিত')+'</p></section>'+
      '<section class="ncs-vc-preview" aria-label="'+lb('Live card preview','কার্ডের নমুনা')+'"><div class="ncs-vc-preview-title"><div><h3>'+lb('Live preview','লাইভ প্রিভিউ')+'</h3><span>'+lb('Standard business card · 3.5 × 2 in','স্ট্যান্ডার্ড ভিজিটিং কার্ড · ৩.৫ × ২ ইঞ্চি')+'</span></div></div><div class="ncs-vc-preview-stage" data-vc-preview>'+ncsVcCardMarkup(d,false)+'</div><div class="ncs-vc-export-actions"><button type="button" class="go" data-vc-action="print">'+lb('Print A4 sheet','A4 শিট প্রিন্ট')+'</button><button type="button" class="ghost" data-vc-action="vcard">'+lb('Download contact','কন্টাক্ট ডাউনলোড')+'</button><button type="button" class="ghost" data-vc-action="json">'+lb('Export design JSON','ডিজাইন JSON এক্সপোর্ট')+'</button></div><p class="ncs-vc-print-hint">'+lb('Prints 10 landscape cards or 9 portrait cards on A4.','A4-এ ১০টি আড়াআড়ি বা ৯টি লম্বা কার্ড প্রিন্ট হবে।')+'</p></section></div></article>';
  _ncsVcUiLang=S.lang;
}
function ncsVcPersist(){
  if(!_ncsVcData)return;
  clearTimeout(ncsVcPersist.timer);
  var status=$('visitingCardMaker')&&$('visitingCardMaker').querySelector('[data-vc-status]');
  if(status)status.textContent=lb('Saving…','সংরক্ষণ হচ্ছে…');
  ncsVcPersist.timer=setTimeout(function(){
    S.visitingCard=Object.assign({},_ncsVcData);
    Promise.resolve(save()).then(function(ok){if(status)status.textContent=ok?lb('Saved with app data','অ্যাপের তথ্যের সাথে সংরক্ষিত'):lb('Could not save changes','পরিবর্তন সংরক্ষণ হয়নি')}).catch(function(){if(status)status.textContent=lb('Could not save changes','পরিবর্তন সংরক্ষণ হয়নি')});
  },450);
}
function ncsVcUpdatePreview(){
  var host=$('visitingCardMaker'),target=host&&host.querySelector('[data-vc-preview]');
  if(target)target.innerHTML=ncsVcCardMarkup(_ncsVcData,false);
  ncsVcPersist();
}
function ncsVcUsePreset(lang){
  var base=ncsVcDefaults(lang);
  ['template','orientation','primary','accent','text','logoData'].forEach(function(k){base[k]=_ncsVcData[k]});
  _ncsVcData=base;renderNcsVisitingCard();ncsVcPersist();
}
function ncsVcDownload(filename,type,body){
  var blob=new Blob([body],{type:type}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1500);
}
function ncsVcCanExport(){
  var d=_ncsVcData;
  if(!String(d.company||'').trim()||!String(d.owner||'').trim()){
    if(typeof toast==='function')toast(lb('Add the shop and owner names before exporting.','এক্সপোর্টের আগে দোকান ও মালিকের নাম দিন।'));
    return false;
  }
  if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email).trim())){
    if(typeof toast==='function')toast(lb('Enter a valid email address.','সঠিক ইমেইল ঠিকানা দিন।'));
    return false;
  }
  return true;
}
function ncsVcVcard(){
  if(!ncsVcCanExport())return;
  var d=_ncsVcData;
  function field(s){return String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;')}
  var rows=['BEGIN:VCARD','VERSION:3.0','FN:'+field(d.owner),'ORG:'+field(d.company),'TITLE:'+field(d.role)];
  String(d.phone||'').replace(/[০-৯]/g,function(ch){return String('০১২৩৪৫৬৭৮৯'.indexOf(ch))}).split(/[,;]+/).map(function(x){return x.trim()}).filter(Boolean).forEach(function(x){rows.push('TEL;TYPE=WORK,CELL:'+field(x))});
  if(d.email)rows.push('EMAIL;TYPE=WORK:'+field(d.email));
  if(d.address)rows.push('ADR;TYPE=WORK:;;'+field(d.address));
  rows.push('END:VCARD');
  ncsVcDownload('NCS-Contact.vcf','text/vcard;charset=utf-8','\uFEFF'+rows.join('\r\n'));
}
function ncsVcPrint(){
  if(!ncsVcCanExport())return;
  var area=$('visitingCardPrintArea');if(!area)return;
  var portrait=_ncsVcData.orientation==='portrait',copies=portrait?9:10;
  area.className='ncs-vc-print-area '+(portrait?'ncs-vc-sheet-portrait':'ncs-vc-sheet-landscape');
  area.innerHTML=Array.from({length:copies},function(){return ncsVcCardMarkup(_ncsVcData,true)}).join('');
  area.hidden=false;document.body.classList.add('ncs-vc-print');
  var cleanup=function(){document.body.classList.remove('ncs-vc-print');area.hidden=true;area.innerHTML='';window.removeEventListener('afterprint',cleanup)};
  window.addEventListener('afterprint',cleanup);
  try{window.print()}catch(e){cleanup();if(typeof toast==='function')toast(lb('Could not open printing.','প্রিন্ট চালু করা যায়নি।'))}
}
function ncsVcLogo(file){
  if(!file)return;
  if(file.size>5*1024*1024){if(typeof toast==='function')toast(lb('Choose an image smaller than 5 MB.','৫ এমবির কম ছবি নির্বাচন করুন।'));return}
  var url=URL.createObjectURL(file),image=new Image();
  image.onload=function(){
    URL.revokeObjectURL(url);
    var canvas=document.createElement('canvas'),scale=Math.min(1,320/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    var ctx=canvas.getContext('2d');if(!ctx)return;
    if(file.type!=='image/png'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)}
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    var data=canvas.toDataURL(file.type==='image/png'?'image/png':'image/jpeg',.82);
    if(data.length>360000)data=canvas.toDataURL('image/jpeg',.68);
    _ncsVcData.logoData=data;ncsVcUpdatePreview();
  };
  image.onerror=function(){URL.revokeObjectURL(url);if(typeof toast==='function')toast(lb('That image could not be opened.','ছবিটি খোলা যায়নি।'))};
  image.src=url;
}
function initVisitingCardMaker(){
  var section=$('visitingCardSection'),host=$('visitingCardMaker');if(!section||!host)return;
  if(typeof isA==='function'&&!isA()){section.hidden=true;return}
  section.hidden=false;
  if(!_ncsVcData)_ncsVcData=ncsVcClean(S.visitingCard||ncsVcDefaults(S.lang));
  if(!_ncsVcBound){
    _ncsVcBound=true;
    host.addEventListener('input',function(e){var field=e.target.closest('[data-vc-field]');if(!field)return;_ncsVcData[field.dataset.vcField]=field.value;ncsVcUpdatePreview()});
    host.addEventListener('change',function(e){var file=e.target.closest('[data-vc-logo]');if(file&&file.files&&file.files[0])ncsVcLogo(file.files[0])});
    host.addEventListener('click',function(e){var btn=e.target.closest('[data-vc-action]');if(!btn)return;var action=btn.dataset.vcAction;
      if(action==='preset-en'||action==='preset-bn'){ncsVcUsePreset(action==='preset-bn'?'bn':'en');return}
      if(action==='reset'){_ncsVcData=ncsVcDefaults(S.lang);renderNcsVisitingCard();ncsVcPersist();return}
      if(action==='clear-logo'){_ncsVcData.logoData='';ncsVcUpdatePreview();return}
      if(action==='print'){ncsVcPrint();return}
      if(action==='vcard'){ncsVcVcard();return}
      if(action==='json'){ncsVcDownload('NCS-Visiting-Card.json','application/json;charset=utf-8',JSON.stringify(_ncsVcData,null,2))}
    });
  }
  if(_ncsVcUiLang!==S.lang)renderNcsVisitingCard();
  else if(!host.querySelector('[data-vc-preview]'))renderNcsVisitingCard();
}
