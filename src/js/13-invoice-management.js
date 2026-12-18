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
    list.innerHTML=rows.length?rows.map(function(b){var label=(b.mode==='purchase'?'Purchase':'Sale')+(b.void?' · VOID':'');var pending=b.deleteReq&&b.deleteReq.state==='pending';return '<article class="invoice-workspace-row"><label class="invoice-select"><input type="checkbox" data-invoice-select="'+esc(String(b.id))+'" '+(selected[b.id]?'checked':'')+' aria-label="Select invoice '+esc(String(b.no||''))+'"></label><div class="invoice-workspace-meta"><b>#'+esc(String(b.no||'—'))+' · '+esc(b.party||lb('Walk-in customer','সাধারণ গ্রাহক'))+'</b><small>'+esc(b.d||'')+' · '+esc(label)+' · '+esc(b.pay||'')+(b.editedAt?' · Edited':'')+(pending?' · '+lb('Delete pending','মুছে ফেলার অনুমোদন বাকি'):'')+'</small></div><strong>'+tk(+b.total||0)+'</strong><div class="invoice-workspace-actions"><button type="button" class="ghost pbtn" data-invoice-view="'+esc(String(b.id))+'">View</button>'+(isA()||role()==='accountant'||b.user===U.name?'<button type="button" class="ghost pbtn" data-invoice-edit="'+esc(String(b.id))+'">Edit</button>':'')+(pending?'':'<button type="button" class="ghost pbtn" data-invoice-delete="'+esc(String(b.id))+'">'+lb('Delete','মুছুন')+'</button>')+'</div></article>'}).join(''):'<div class="empty">No invoices match these filters.</div>';
    $('invoiceExportHint').textContent=all.length+' invoice'+(all.length===1?'':'s')+' match. Export selected invoices, or all matching invoices when none are selected. ZIP contains printable HTML invoices.';
    var pager=document.createElement('div');pager.className='invoice-pager';pager.innerHTML='<span>'+ (all.length?('Showing '+(start+1)+'–'+Math.min(start+pageSize,all.length)+' of '+all.length):'0 invoices')+'</span><div><button type="button" class="ghost" id="invoicePrev" '+(page===0?'disabled':'')+'>Previous</button> <button type="button" class="ghost" id="invoiceNext" '+(start+pageSize>=all.length?'disabled':'')+'>Next</button></div>';list.appendChild(pager);
    $('invoicePrev').onclick=function(){page=Math.max(0,page-1);workspaceRender()};$('invoiceNext').onclick=function(){page++;workspaceRender()};
    list.querySelectorAll('[data-invoice-select]').forEach(function(x){x.onchange=function(){selected[x.dataset.invoiceSelect]=x.checked}});
    list.querySelectorAll('[data-invoice-view]').forEach(function(x){x.onclick=function(){
      var b=S.bills.find(function(y){return String(y.id)===x.dataset.invoiceView});if(!b)return;
      $('invoiceWorkspace').hidden=true;
      try{POS.receipt(b);$('oc').onclick=function(){$('ov').hidden=true;$('invoiceWorkspace').hidden=false;$('oc').onclick=function(){$('ov').hidden=true}}}
      catch(err){$('invoiceWorkspace').hidden=false;ltoast(lb('Could not view challan','চালান দেখা যায়নি'))}
    }});
    list.querySelectorAll('[data-invoice-delete]').forEach(function(x){x.onclick=function(){var b=S.bills.find(function(y){return String(y.id)===x.dataset.invoiceDelete});if(b)requestInvoiceDelete(b,workspaceRender)}});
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
  $('invoiceExportSelected').onclick=function(){var chosen=(S.bills||[]).filter(function(b){return selected[b.id]&&allowed(b)});if(!chosen.length)chosen=filtered();if(!chosen.length){ltoast(lb('No matching challans to export','এক্সপোর্টের জন্য চালান নেই'));return}if(chosen.length>500){ltoast(lb('Export up to 500 invoices per ZIP','একটি ZIP-এ সর্বোচ্চ ৫০০টি চালান এক্সপোর্ট করুন'));return}exportInvoiceArchive(chosen,$('invoiceGroup').value)};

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
    var files=bills.map(function(b,i){var base=safeName('Invoice_'+(b.no||i+1)+'_'+(b.party||'Walk-in'))+'_'+(i+1);var markup=POS.invoiceMarkup(b);markup=archiveIcon?markup.replace(/src="icon-192\.png"/g,'src="../icon-192.png"'):markup.replace(/<img\b[^>]*src="icon-192\.png"[^>]*>/g,'<span>NCS</span>');var html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(base)+'</title><link rel="stylesheet" href="../styles.css"></head><body>'+markup+'</body></html>';var folder=group==='customer'?safeName(b.party||'Walk-in'):safeName(b.d||'Undated');return{name:folder+'/'+base+'.html',data:html}});
    files.push({name:'styles.css',data:styles+'\n@page{size:A4;margin:12mm}body{background:#fff!important;padding:0!important}.invoice-paper{margin:0 auto!important;box-shadow:none!important}'});
    files.unshift({name:'README.txt',data:'Invoice archive · '+new Date().toLocaleString()+'\n'+bills.length+' printable HTML invoices. Open each file in a browser to print or save as PDF.\n'});
    ltoast(lb('Preparing invoice archive…','চালানের আর্কাইভ তৈরি হচ্ছে…'));
    if(archiveIcon)files.push({name:'icon-192.png',data:archiveIcon});
    var blob=zipStore(files),name='NCS_Invoices_'+new Date().toISOString().slice(0,10)+'.zip';
    saveChallanZip(blob,name).then(function(){ltoast(window.NCS_NATIVE?lb('ZIP saved to Downloads','ZIP Downloads-এ সংরক্ষিত'):lb('ZIP download started','ZIP ডাউনলোড শুরু হয়েছে'))}).catch(function(err){console.warn('ZIP download failed',err);ltoast(lb('Could not save ZIP: ','ZIP সংরক্ষণ করা যায়নি: ')+(err.message||err))});
    }catch(err){console.warn('Invoice archive export failed',err);ltoast(lb('Could not export invoice ZIP. Please try again.','চালানের ZIP এক্সপোর্ট করা যায়নি। আবার চেষ্টা করুন।'))}
  }
})();

async function saveChallanZip(blob,name){
  if(window.NCS_ELECTRON&&typeof window.NCS_ELECTRON.saveChallanZip==='function'){
    var result=await window.NCS_ELECTRON.saveChallanZip(name,new Uint8Array(await blob.arrayBuffer()));
    if(!result||!result.ok)throw new Error('Downloads save failed');
    return result;
  }
  if(window.NCS_NATIVE==='android'){
    var plugin=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.NativeDownloads;
    if(!plugin||typeof plugin.saveZip!=='function')throw new Error(lb('Update the Android app to save directly to Downloads.','সরাসরি Downloads-এ সংরক্ষণ করতে Android অ্যাপ আপডেট করুন।'));
    var data=await new Promise(function(resolve,reject){
      var reader=new FileReader();reader.onload=function(){resolve(String(reader.result).split(',')[1]||'')};reader.onerror=function(){reject(reader.error||new Error('Could not read ZIP'))};reader.readAsDataURL(blob);
    });
    return plugin.saveZip({name:name,data:data});
  }
  var a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(url);a.remove()},30000);
  return {ok:true};
}

function requestInvoiceDelete(b,refresh){
  if(!b||b.removed||!(isA()||role()==='accountant'||b.user===U.name))return;
  if(b.deleteReq&&b.deleteReq.state==='pending'){ltoast(lb('Delete request already pending','মুছে ফেলার অনুরোধ অপেক্ষমাণ'));return}
  ask(lb('Request challan deletion','চালান মুছে ফেলার অনুরোধ'),
    '<p>#'+esc(String(b.no||''))+' · '+tk(+b.total||0)+'</p><p class="mut">'+lb('The challan remains active until an admin approves the request.','অ্যাডমিন অনুমোদন না করা পর্যন্ত চালান সক্রিয় থাকবে।')+'</p><div class="f"><label>'+lb('Reason (required)','কারণ (আবশ্যক)')+'</label><input id="invoiceDeleteReason" maxlength="160"></div>',
    async function(){
      var reason=$('invoiceDeleteReason').value.trim();if(!reason)return false;
      if(b.removed||b.deleteReq&&b.deleteReq.state==='pending')return false;
      var prior=b.deleteReq;b.deleteReq={state:'pending',reason:reason,by:U.name,at:Date.now()};
      if(!await save()){if(prior)b.deleteReq=prior;else delete b.deleteReq;ltoast(lb('Could not save request','অনুরোধ সংরক্ষণ হয়নি'));return false}
      ltoast(lb('Sent to admin review','অ্যাডমিন পর্যালোচনায় পাঠানো হয়েছে'));if(refresh)refresh();
    },lb('Send request','অনুরোধ পাঠান'));
}

function reviewInvoiceDelete(id){
  if(!isA())return;
  var b=(S.bills||[]).find(function(x){return String(x.id)===String(id)});
  if(!b||b.removed||!b.deleteReq||b.deleteReq.state!=='pending')return;
  var q=b.deleteReq;
  ask(lb('Review challan deletion','চালান মুছে ফেলা পর্যালোচনা'),
    '<p><b>#'+esc(String(b.no||''))+' · '+tk(+b.total||0)+'</b></p><p>'+esc(q.by||'')+' · '+esc(q.reason||'')+'</p><p class="mut">'+lb('Approval removes the challan from view and voids its linked accounts entry. Stock movements linked to the bill are excluded.','অনুমোদনে চালানটি আড়াল হবে এবং সংযুক্ত হিসাব এন্ট্রি বাতিল হবে। চালানের স্টক মুভমেন্ট বাদ যাবে।')+'</p><button type="button" class="ghost" id="invoiceDeleteReject">'+lb('Reject request','অনুরোধ প্রত্যাখ্যান')+'</button>',
    async function(){
      if(!isA()||b.removed||b.deleteReq!==q||q.state!=='pending')return false;
      var e=(S.entries||[]).find(function(x){return x.id===b.id||x.id===b.entryId||x.billId===b.id});
      var day=e&&e.d||b.d;
      if(S.days[day]&&S.days[day].closed){ltoast(lb('Reopen the original day before approving deletion','অনুমোদনের আগে মূল দিনটি খুলুন'));return false}
      if(e&&!e.void&&wltVoidBlocked(e))return false;
      var beforeBill=JSON.parse(JSON.stringify(b)),beforeEntry=e?JSON.parse(JSON.stringify(e)):null,beforeLog=JSON.parse(JSON.stringify(S.log||[]));
      var at=Date.now(),reason=q.reason,meta={removed:1,removedReason:reason,removedBy:U.name,removedAt:at};
      Object.assign(b,meta,{void:1,vr:reason});
      if(e)Object.assign(e,meta,{void:1,vr:'Challan deletion: '+reason});
      Object.assign(q,{state:'approved',reviewedBy:U.name,reviewedAt:at});
      lg('Challan delete approved','#'+b.no+' · '+reason);
      if(!await save()){
        restoreChallanReviewRecord(b,beforeBill);restoreChallanReviewRecord(q,beforeBill.deleteReq);b.deleteReq=q;
        if(e)restoreChallanReviewRecord(e,beforeEntry);S.log=beforeLog;
        ltoast(lb('Could not save approval','অনুমোদন সংরক্ষণ হয়নি'));return false;
      }
      ltoast(lb('Challan deletion approved','চালান মুছে ফেলার অনুমোদন হয়েছে'));
      if(typeof render==='function')render();setTimeout(reviewQueue,0);
    },lb('Approve deletion','মুছে ফেলার অনুমোদন'));
  $('invoiceDeleteReject').onclick=function(){
    ask(lb('Reject deletion request','মুছে ফেলার অনুরোধ প্রত্যাখ্যান'),'<div class="f"><label>'+lb('Reason (required)','কারণ (আবশ্যক)')+'</label><input id="invoiceRejectReason" maxlength="160"></div>',
      async function(){
        var reason=$('invoiceRejectReason').value.trim();if(!reason||!isA()||q.state!=='pending')return false;
        var before=JSON.parse(JSON.stringify(q)),log=JSON.parse(JSON.stringify(S.log||[]));
        Object.assign(q,{state:'rejected',reviewedBy:U.name,reviewedAt:Date.now(),reviewReason:reason});
        lg('Challan delete rejected','#'+b.no+' · '+reason);
        if(!await save()){restoreChallanReviewRecord(q,before);S.log=log;ltoast(lb('Could not save rejection','প্রত্যাখ্যান সংরক্ষণ হয়নি'));return false}
        setTimeout(reviewQueue,0);
      },lb('Reject','প্রত্যাখ্যান'));
  };
}

function restoreChallanReviewRecord(target,snapshot){
  Object.keys(target).forEach(function(k){delete target[k]});Object.assign(target,snapshot);
}
