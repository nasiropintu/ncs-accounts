/* Offline A4 challan PDFs. Canvas supplies the platform's Bengali text shaping. */
function challanPdfFromJpegs(pages){
  if(!pages.length)throw new Error('PDF has no pages');
  var encoder=new TextEncoder(),parts=[],offsets=[0],size=0;
  function add(bytes){if(typeof bytes==='string')bytes=encoder.encode(bytes);parts.push(bytes);size+=bytes.length}
  function object(id,body){offsets[id]=size;add(id+' 0 obj\n');add(body);add('\nendobj\n')}
  add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(function(_,i){return (3+i*3)+' 0 R'}).join(' ')+'] >>');
  pages.forEach(function(page,i){
    var id=3+i*3,commands=encoder.encode('q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n');
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
    offsets[id+1]=size;add((id+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+page.width+' /Height '+page.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+page.bytes.length+' >>\nstream\n');
    add(page.bytes);add('\nendstream\nendobj\n');
    offsets[id+2]=size;add((id+2)+' 0 obj\n<< /Length '+commands.length+' >>\nstream\n');add(commands);add('endstream\nendobj\n');
  });
  var xref=size,count=offsets.length;
  add('xref\n0 '+count+'\n0000000000 65535 f \n');
  for(var i=1;i<count;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  var out=new Uint8Array(size),pos=0;parts.forEach(function(p){out.set(p,pos);pos+=p.length});return out;
}

async function makeChallanPdf(b){
  if(document.fonts){
    try{await document.fonts.load('16px SolaimanLipi','চালান বাংলা ০১২৩')}catch(e){}
    await document.fonts.ready;
  }
  var bn=S.lang==='bn',label=function(en,local){return bn?local:en};
  var number=function(v){var s=(Number(v)||0).toLocaleString('en-US',{maximumFractionDigits:2});return bn?toBnNum(s):s};
  var money=function(v){return '৳ '+number(v)};
  var lines=Array.isArray(b.lines)?b.lines:[],subtotal=b.subtotal==null?lines.reduce(function(s,l){return s+(+l.qty||0)*(+l.price||0)},0):+b.subtotal;
  var discount=+b.disc||0,total=b.total==null?subtotal-discount:+b.total;
  var pages=[],canvas,ctx,y,pageNo=0;
  var ink='#172334',mut='#475569',accent='#0f766e',border='#cbd5e1';
  function font(size,bold){ctx.font=(bold?'bold ':'')+size+'px SolaimanLipi, Arial, sans-serif'}
  function text(value,x,top,size,bold,color,align){
    font(size,bold);ctx.fillStyle=color||ink;ctx.textAlign=align||'left';ctx.textBaseline='top';ctx.fillText(String(value==null?'':value),x,top);
  }
  function rule(top,color){ctx.strokeStyle=color||border;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(35,top);ctx.lineTo(560,top);ctx.stroke()}
  function box(x,top,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,top,w,h)}
  function wrap(value,width,size,bold){
    font(size,bold);var result=[];
    String(value==null?'':value).split(/\r?\n/).forEach(function(paragraph){
      var words=paragraph.split(/\s+/).filter(Boolean),line='';
      words.forEach(function(word){
        var candidate=line?line+' '+word:word;
        if(ctx.measureText(candidate).width<=width){line=candidate;return}
        if(line){result.push(line);line=''}
        if(ctx.measureText(word).width<=width){line=word;return}
        var chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(bn?'bn':'en',{granularity:'grapheme'}).segment(word),function(x){return x.segment}):Array.from(word);
        chars.forEach(function(ch){if(line&&ctx.measureText(line+ch).width>width){result.push(line);line=''}line+=ch});
      });
      result.push(line);
    });return result.length?result:[''];
  }
  function block(value,x,top,width,size,bold,color){
    var rows=wrap(value,width,size,bold);rows.forEach(function(s,i){text(s,x,top+i*(size+4),size,bold,color)});return rows.length*(size+4);
  }
  function start(first){
    canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('Canvas unavailable');
    ctx.scale(canvas.width/595.28,canvas.height/841.89);box(0,0,596,843,'#ffffff');pageNo++;
    box(35,32,35,35,accent);text('NCS',52.5,41,13,true,'#ffffff','center');
    text(bn?SHOP_BN:SHOP_EN,80,31,19,true);
    text(label('Proprietor: ','স্বত্বাধিকারী: ')+(bn?SHOP_PROP_BN:SHOP_PROP_EN),560,31,10,false,mut,'right');
    text(SHOP_PHONES,560,46,10,false,mut,'right');text(SHOP_EMAIL,560,61,9,false,mut,'right');
    text(bn?SHOP_ADDR_BN:SHOP_ADDR_EN,35,78,10,false,mut);rule(96,accent);
    text(b.mode==='purchase'?label('PURCHASE VOUCHER','ক্রয় ভাউচার'):label('SALES INVOICE','বিক্রয় চালান'),35,106,16,true);
    text(b.void?label('VOID','বাতিল'):b.pay==='Due'?label('PAYMENT DUE','বাকি আছে'):label('PAID','পরিশোধিত'),560,110,11,true,accent,'right');
    text(label('Invoice','চালান')+' #'+String(b.no||''),35,132,11,true);
    text(String(b.d||'')+'  '+String(b.t||''),560,132,10,false,mut,'right');
    y=154;
    if(first){
      y+=block(label('Customer: ','গ্রাহক: ')+(b.party||label('Walk-in customer','সাধারণ গ্রাহক')),35,y,525,11,true);
      if(b.phone)y+=block(label('Mobile: ','মোবাইল: ')+b.phone,35,y,525,10,false,mut);
      if(b.addr)y+=block(label('Address: ','ঠিকানা: ')+b.addr,35,y,525,10,false,mut);
      if(b.user)y+=block(label('Served by: ','বিল প্রস্তুতকারী: ')+b.user,35,y,525,10,false,mut);
      y+=8;
    }
  }
  function tableHead(){
    box(35,y,525,24,accent);
    text('#',42,y+6,10,true,'#ffffff');text(label('Item / service','পণ্য / কাজ'),64,y+6,10,true,'#ffffff');
    text(label('Qty','পরিমাণ'),365,y+6,10,true,'#ffffff','right');text(label('Unit','একক'),375,y+6,10,true,'#ffffff');
    text(label('Rate','দর'),470,y+6,10,true,'#ffffff','right');text(label('Amount','মোট'),552,y+6,10,true,'#ffffff','right');y+=24;
  }
  function footer(){rule(794);text(label('Computer-generated challan','কম্পিউটারে তৈরি চালান'),35,803,9,false,mut);text(String(pageNo),560,803,9,false,mut,'right')}
  async function finish(){
    footer();
    var jpeg=await new Promise(function(resolve,reject){canvas.toBlob(function(blob){if(blob)resolve(blob);else reject(new Error('Could not render PDF page'))},'image/jpeg',0.94)});
    pages.push({width:canvas.width,height:canvas.height,bytes:new Uint8Array(await jpeg.arrayBuffer())});
    canvas.width=0;canvas.height=0;
  }
  start(true);tableHead();
  for(var i=0;i<lines.length;i++){
    var line=lines[i]||{},qty=+line.qty||0,price=+line.price||0;
    var names=wrap(line.name||'',270,11,true),units=wrap(line.unit||'',46,9,false),rowCount=Math.max(names.length,units.length),at=0;
    while(at<rowCount){
      if(y+20>782){await finish();start(false);tableHead()}
      var take=Math.min(rowCount-at,Math.max(1,Math.floor((782-y-8)/15))),height=take*15+8;
      if(i%2===0)box(35,y,525,height,'#f1f5f9');
      if(at===0){
        text(number(i+1),42,y+4,10,false);text(number(qty),365,y+4,10,false,ink,'right');
        text(money(price),470,y+4,10,false,ink,'right');text(money(Math.round(qty*price*100)/100),552,y+4,10,true,ink,'right');
      }
      for(var j=0;j<take;j++){
        if(names[at+j])text(names[at+j],64,y+4+j*15,11,true);
        if(units[at+j])text(units[at+j],375,y+4+j*15,9,false,mut);
      }
      y+=height;rule(y);at+=take;
      if(at<rowCount){await finish();start(false);tableHead()}
    }
  }
  if(!lines.length){text(label('No line items','কোনো আইটেম নেই'),45,y+8,11,false,mut);y+=28}
  if(y+115>782){await finish();start(false)}
  y+=14;
  function totalRow(name,value,bold){text(name,335,y,11,!!bold,bold?accent:mut);text(value,552,y,11,!!bold,bold?accent:ink,'right');y+=19}
  totalRow(label('Subtotal','উপমোট'),money(subtotal),false);
  if(discount)totalRow(label('Discount','ছাড়'),money(discount),false);
  rule(y);y+=7;totalRow(label('Grand total','সর্বমোট'),money(total),true);
  y+=4;
  y+=block(label('Payment: ','পেমেন্ট: ')+String(b.pay||'Cash')+(b.w?' · '+wN(b.w):''),35,y,525,10,false,mut);
  if(b.void&&b.vr)y+=block(label('Void reason: ','বাতিলের কারণ: ')+b.vr,35,y,525,10,false,mut);
  var words=b.words||(total>0?POS.bnWords(total):'');
  var wordLines=wrap(label('In words: ','টাকার পরিমাণ কথায়: ')+words,525,10,false);
  for(var k=0;k<wordLines.length;k++){
    if(y+15>782){await finish();start(false)}
    text(wordLines[k],35,y,10,false,mut);y+=15;
  }
  if(y+52>782){await finish();start(false)}
  y+=34;ctx.strokeStyle=border;ctx.beginPath();ctx.moveTo(35,y);ctx.lineTo(205,y);ctx.moveTo(390,y);ctx.lineTo(560,y);ctx.stroke();
  text(label('Customer signature','গ্রাহকের স্বাক্ষর'),35,y+4,9,false,mut);text(label('Authorized signatory','অনুমোদিত স্বাক্ষর'),560,y+4,9,false,mut,'right');
  await finish();return challanPdfFromJpegs(pages);
}
