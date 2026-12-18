/* Invoice workspace: searchable bill history, edits and local ZIP archives. */
(function(){
  var page=0,pageSize=75,selected={};
  function allowed(b){return !b.removed&&(isA()||role()==='accountant'||b.user===U.name)}
  function dateValue(d){return String(d||'')}
  function filtered(){
    var from=$('invoiceFrom').value,to=$('invoiceTo').value,party=$('invoiceCustomer').value,q=$('invoiceSearch').value.trim().toLowerCase();
    return (S.bills||[]).filter(function(b){if(!allowed(b))return false;if(from&&dateValue(b.d)<from)return false;if(to&&dateValue(b.d)>to)return false;if(party&&String(b.party||'')!==party)return false;if(q&&String(b.no||'').toLowerCase().indexOf(q)<0&&String(b.party||'').toLowerCase().indexOf(q)<0&&String(b.phone||'').toLowerCase().indexOf(q)<0)return false;return true}).sort(function(a,b){return String(b.d||'').localeCompare(String(a.d||''))||(b.ts||0)-(a.ts||0)});
  }
  function workspaceRender(){
    var all=filtered(),start=page*pageSize,rows=all.slice(start,start+pageSize),list=$('invoiceWorkspaceList');
    selected=selected||{};
    list.innerHTML=rows.length?rows.map(function(b){var label=(b.mode==='purchase'?'Purchase':'Sale')+(b.void?' · VOID':'');return '<article class="invoice-workspace-row"><label class="invoice-select"><input type="checkbox" data-invoice-select="'+esc(String(b.id))+'" '+(selected[b.id]?'checked':'')+' aria-label="Select invoice '+esc(String(b.no||''))+'"></label><div class="invoice-workspace-meta"><b>#'+esc(String(b.no||'—'))+' · '+esc(b.party||lb('Walk-in customer','সাধারণ গ্রাহক'))+'</b><small>'+esc(b.d||'')+' · '+esc(label)+' · '+esc(b.pay||'')+(b.editedAt?' · Edited':'')+'</small></div><strong>'+tk(+b.total||0)+'</strong><div class="invoice-workspace-actions"><button type="button" class="ghost pbtn" data-invoice-view="'+esc(String(b.id))+'">View</button>'+(isA()||role()==='accountant'||b.user===U.name?'<button type="button" class="ghost pbtn" data-invoice-edit="'+esc(String(b.id))+'">Edit</button>':'')+'</div></article>'}).join(''):'<div class="empty">No invoices match these filters.</div>';
    $('invoiceExportHint').textContent=all.length+' invoice'+(all.length===1?'':'s')+' match · '+(Object.keys(selected).filter(function(k){return selected[k]}).length)+' selected. ZIP contains printable HTML invoices.';
    var pager=document.createElement('div');pager.className='invoice-pager';pager.innerHTML='<span>'+ (all.length?('Showing '+(start+1)+'–'+Math.min(start+pageSize,all.length)+' of '+all.length):'0 invoices')+'</span><div><button type="button" class="ghost" id="invoicePrev" '+(page===0?'disabled':'')+'>Previous</button> <button type="button" class="ghost" id="invoiceNext" '+(start+pageSize>=all.length?'disabled':'')+'>Next</button></div>';list.appendChild(pager);
    $('invoicePrev').onclick=function(){page=Math.max(0,page-1);workspaceRender()};$('invoiceNext').onclick=function(){page++;workspaceRender()};
    list.querySelectorAll('[data-invoice-select]').forEach(function(x){x.onchange=function(){selected[x.dataset.invoiceSelect]=x.checked}});
    list.querySelectorAll('[data-invoice-view]').forEach(function(x){x.onclick=function(){var b=S.bills.find(function(y){return String(y.id)===x.dataset.invoiceView});if(b)receipt(b)}});
    list.querySelectorAll('[data-invoice-edit]').forEach(function(x){x.onclick=function(){var b=S.bills.find(function(y){return String(y.id)===x.dataset.invoiceEdit});if(!b)return;$('invoiceWorkspace').hidden=true;openCustomInvoice({editBill:b,editBillId:b.id})}});
  }
  function openInvoiceWorkspace(){
    var box=$('invoiceWorkspace');if(!box)return;
    var cust=$('invoiceCustomer'),prior=cust.value,parties=Array.from(new Set((S.bills||[]).filter(allowed).map(function(b){return b.party||''}).filter(Boolean))).sort(function(a,b){return a.localeCompare(b)});
    cust.innerHTML='<option value="">All customers</option>'+parties.map(function(p){return '<option value="'+esc(p)+'">'+esc(p)+'</option>'}).join('');cust.value=parties.indexOf(prior)>=0?prior:'';
    box.hidden=false;page=0;workspaceRender();$('invoiceSearch').focus();
  }
  window.openInvoiceWorkspace=openInvoiceWorkspace;
  $('invoiceWorkspaceClose').onclick=function(){$('invoiceWorkspace').hidden=true};
  $('invoiceCreate').onclick=function(){$('invoiceWorkspace').hidden=true;openCustomInvoice()};
  ['invoiceFrom','invoiceTo','invoiceCustomer','invoiceSearch'].forEach(function(id){$(id).addEventListener(id==='invoiceSearch'?'input':'change',function(){page=0;workspaceRender()})});
  $('invoiceExportSelected').onclick=function(){var chosen=(S.bills||[]).filter(function(b){return selected[b.id]&&allowed(b)});if(!chosen.length){toast(lb('Select at least one invoice','কমপক্ষে একটি চালান নির্বাচন করুন'));return}if(chosen.length>500){toast(lb('Export up to 500 invoices per ZIP','একটি ZIP-এ সর্বোচ্চ ৫০০টি চালান এক্সপোর্ট করুন'));return}exportInvoiceArchive(chosen,$('invoiceGroup').value)};

  function crc32(bytes){var c=0xffffffff;for(var i=0;i<bytes.length;i++){c^=bytes[i];for(var j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
  function put16(a,n){a.push(n&255,(n>>>8)&255)}function put32(a,n){a.push(n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255)}
  function zipStore(files){
    var enc=new TextEncoder(),parts=[],central=[],offset=0,centralSize=0;
    files.forEach(function(f){
      var name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data),local=[],c=[];
      put32(local,0x04034b50);put16(local,20);put16(local,0x0800);put16(local,0);put16(local,0);put16(local,0);
      put32(local,crc);put32(local,data.length);put32(local,data.length);put16(local,name.length);put16(local,0);
      put32(c,0x02014b50);put16(c,20);put16(c,20);put16(c,0x0800);put16(c,0);put16(c,0);put16(c,0);
      put32(c,crc);put32(c,data.length);put32(c,data.length);put16(c,name.length);put16(c,0);put16(c,0);
      put16(c,0);put16(c,0);put32(c,0);put32(c,offset);
      parts.push(new Uint8Array(local),name,data);central.push(new Uint8Array(c),name);
      offset+=local.length+name.length+data.length;centralSize+=c.length+name.length;
    });
    var end=[];put32(end,0x06054b50);put16(end,0);put16(end,0);put16(end,files.length);put16(end,files.length);
    put32(end,centralSize);put32(end,offset);put16(end,0);
    return new Blob(parts.concat(central,[new Uint8Array(end)]),{type:'application/zip'});
  }
  function safeName(s){return String(s||'invoice').normalize('NFKD').replace(/[^a-z0-9_-]+/gi,'_').replace(/^_+|_+$/g,'').slice(0,50)||'invoice'}
  var archiveIcon=null;
  if(typeof fetch==='function')fetch('./icon-192.png').then(function(r){return r.ok?r.arrayBuffer():null}).then(function(data){if(data)archiveIcon=new Uint8Array(data)}).catch(function(){});
  function exportInvoiceArchive(bills,group){
    try{
    var styles='';try{Array.from(document.styleSheets).forEach(function(s){if(s.href)return;try{styles+=Array.from(s.cssRules).map(function(r){return r.cssText}).join('\n')}catch(e){}})}catch(e){}
    var files=bills.map(function(b,i){var base=safeName('Invoice_'+(b.no||i+1)+'_'+(b.party||'Walk-in'))+'_'+(i+1);var markup=invoiceMarkup(b);markup=archiveIcon?markup.replace(/src="icon-192\.png"/g,'src="../icon-192.png"'):markup.replace(/<img\b[^>]*src="icon-192\.png"[^>]*>/g,'<span>NCS</span>');var html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(base)+'</title><style>'+styles+'\n@page{size:A4;margin:12mm}body{background:#fff!important;padding:0!important}.invoice-paper{margin:0 auto!important;box-shadow:none!important}</style></head><body>'+markup+'</body></html>';var folder=group==='customer'?safeName(b.party||'Walk-in'):safeName(b.d||'Undated');return{name:folder+'/'+base+'.html',data:html}});
    files.unshift({name:'README.txt',data:'Invoice archive · '+new Date().toLocaleString()+'\n'+bills.length+' printable HTML invoices. Open each file in a browser to print or save as PDF.\n'});
    toast(lb('Preparing invoice archive…','চালানের আর্কাইভ তৈরি হচ্ছে…'));
    if(archiveIcon)files.push({name:'icon-192.png',data:archiveIcon});
    var blob=zipStore(files),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='NCS_Invoices_'+new Date().toISOString().slice(0,10)+'.zip';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);
    }catch(err){console.warn('Invoice archive export failed',err);toast(lb('Could not export invoice ZIP. Please try again.','চালানের ZIP এক্সপোর্ট করা যায়নি। আবার চেষ্টা করুন।'))}
  }
})();
