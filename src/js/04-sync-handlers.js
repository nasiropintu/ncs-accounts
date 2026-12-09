/* ---------- merge ---------- */
function mergeState(R){NcsSyncMerge.mergeState(S,R,COLS)}
function checkMergedMismatches(){S.pending=S.pending||[];var seen={};S.pending.forEach(function(x){if(x.type==='sync-mismatch'&&x.state==='pending')seen[x.reason]=1});var add=function(reason,details){if(seen[reason])return;S.pending.unshift({id:uid(),type:'sync-mismatch',state:'pending',at:Date.now(),reason:reason,details:details})};S.entries.forEach(function(e){if(e.type==='Sale'&&e.pay==='Due'&&e.cu&&!S.ltx.some(function(t){return t.src===e.id&&!t.void===!e.void}))add('Due sale/customer ledger mismatch',{entry:e.id,customer:e.cu})});S.ltx.forEach(function(t){if(t.lnk&&(t.le||0)===(S.epoch||0)&&!t.src&&!S.entries.some(function(e){return e.lk===t.id&&!e.void===!t.void}))add('Linked ledger/cash mismatch',{ledger:t.id,customer:t.c})});var w=checkWalletLimit();if(!w.ok)add('Wallet balance would be negative',{wallet:w.wallet,balance:w.bal})}
function mergeRemoteFrom(r){if(!r||!r.ok||!r.state)return false;try{mergeState(JSON.parse(r.state));checkMergedMismatches();ensureCols();S.synced=r.rev;S.rev=r.rev+1;primeLH();persist();if(U){render();try{homeUI()}catch(e){}POS.refresh();if(CUR==='led')ledUI()}return true}catch(e){return false}}
const mergeRemote=async()=>{try{return mergeRemoteFrom(await getRemote())}catch(e){return false}};
async function importCatalog(){if(S.catImported||S.products.length||!SY())return;
  try{
    const u=syncUrl(),k=syncKey();
    let r=null;
    try{
      const res=await fetch(u,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'catalog',key:k,token:k}),
        redirect:'follow'
      });
      if(res.ok)r=await res.json();
    }catch(err){}
    if(!r){
      try{
        const res2=await fetch(u,{
          method:'POST',
          headers:{'Content-Type':'text/plain;charset=utf-8'},
          body:JSON.stringify({action:'catalog',key:k,token:k}),
          redirect:'follow'
        });
        if(res2.ok)r=await res2.json();
      }catch(e2){}
    }
    if(!r)throw new Error('sync_post_unsupported');
    if(r&&r.ok&&r.items&&r.items.length){r.items.filter(p=>!p.del).forEach(p=>S.products.push({id:p.id,name:p.name,barcode:p.barcode||'',buy:0,price:+p.price||0,img:''}));S.catImported=1;save();if(U)POS.refresh()}
    else{S.catImported=1;persist()}
  }catch(e){}}
