/* ---------- 06c-brams: Birth Registration Application Management System (BRAMS) ---------- */

const BRAMS_TYPES = {
  new: {
    en: 'New Registration',
    bn: 'নতুন নিবন্ধন',
    subs: [
      { id: '0-45 days', en: '0–45 days', bn: '০–৪৫ দিন' },
      { id: '45 days-5 years', en: '45 days–5 years', bn: '৪৫ দিন–৫ বছর' },
      { id: 'Above 5 years', en: 'Above 5 years', bn: '৫ বছরের উপরে' }
    ]
  },
  correction: {
    en: 'Correction',
    bn: 'সংশোধন',
    subs: [
      { id: 'Applicant name', en: 'Applicant name', bn: 'আবেদনকারীর নাম' },
      { id: "Father's name", en: "Father's name", bn: 'পিতার নাম' },
      { id: "Mother's name", en: "Mother's name", bn: 'মাতার নাম' },
      { id: 'Date of birth', en: 'Date of birth', bn: 'জন্ম তারিখ' },
      { id: 'Address', en: 'Address', bn: 'ঠিকানা' },
      { id: 'Other correction', en: 'Other correction', bn: 'অন্যান্য সংশোধন' }
    ]
  },
  other: {
    en: 'Other',
    bn: 'অন্যান্য',
    subs: [
      { id: 'Duplicate/reprint', en: 'Duplicate / Reprint', bn: 'ডুপ্লিকেট / পুনর্মুদ্রণ' },
      { id: 'Cancellation', en: 'Cancellation', bn: 'বাতিল' },
      { id: 'Other', en: 'Other', bn: 'অন্যান্য' }
    ]
  }
};

const BRAMS_STATUSES = [
  { id: 'New application', en: 'New application', bn: 'নতুন আবেদন', color: 'var(--acc)', bg: 'var(--soft)' },
  { id: 'Online application completed', en: 'Online application completed', bn: 'অনলাইন আবেদন সম্পন্ন', color: '#0EA5E9', bg: 'rgba(14,165,233,0.12)' },
  { id: 'Documents pending', en: 'Documents pending', bn: 'কাগজপত্র বাকি', color: 'var(--warn)', bg: 'rgba(217,119,6,0.12)' },
  { id: 'Submitted to office', en: 'Submitted to office', bn: 'অফিসে জমা', color: '#6366F1', bg: 'rgba(99,102,241,0.12)' },
  { id: 'Verification in progress', en: 'Verification in progress', bn: 'যাচাই চলমান', color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)' },
  { id: 'Additional documents required', en: 'Additional documents required', bn: 'অতিরিক্ত কাগজ প্রয়োজন', color: 'var(--warn)', bg: 'rgba(245,158,11,0.14)' },
  { id: 'Correction required', en: 'Correction required', bn: 'সংশোধন প্রয়োজন', color: 'var(--neg)', bg: 'rgba(239,68,68,0.12)' },
  { id: 'Approved', en: 'Approved', bn: 'অনুমোদিত', color: '#10B981', bg: 'rgba(16,185,129,0.12)' },
  { id: 'Printed', en: 'Printed', bn: 'প্রিন্ট সম্পন্ন', color: '#059669', bg: 'rgba(5,150,105,0.12)' },
  { id: 'Ready for delivery', en: 'Ready for delivery', bn: 'ডেলিভারির জন্য প্রস্তুত', color: 'var(--pos)', bg: 'rgba(21,128,61,0.14)' },
  { id: 'Delivered to customer', en: 'Delivered to customer', bn: 'গ্রাহককে হস্তান্তরিত', color: 'var(--pos)', bg: 'rgba(21,128,61,0.18)' },
  { id: 'On hold', en: 'On hold', bn: 'স্থগিত', color: 'var(--mut)', bg: 'rgba(100,116,139,0.14)' },
  { id: 'Cancelled', en: 'Cancelled', bn: 'বাতিল', color: 'var(--neg)', bg: 'rgba(220,38,38,0.12)' },
  { id: 'Rejected', en: 'Rejected', bn: 'প্রত্যাখ্যাত', color: 'var(--neg)', bg: 'rgba(220,38,38,0.16)' }
];

let BRAMS_Q = '';
let BRAMS_STATUS_FILT = 'active';
let BRAMS_TYPE_FILT = '';
let BRAMS_PAY_FILT = '';

function bramsRound(n) {
  return Math.round((+n || 0) * 100) / 100;
}

function bramsStatusInfo(id) {
  return BRAMS_STATUSES.find(s => s.id === id) || BRAMS_STATUSES[0];
}

function bramsNextSerial() {
  var list = Array.isArray(S.brams) ? S.brams : [];
  var yr = (typeof todayIso === 'function' ? todayIso() : '2026-12-10').slice(0, 4);
  var maxN = 0;
  list.forEach(a => {
    var m = String(a.serial || '').match(/(\d+)$/);
    if (m) maxN = Math.max(maxN, parseInt(m[1], 10) || 0);
  });
  return 'BR-' + yr + '-' + String(maxN + 1).padStart(4, '0');
}

function recalcBramsApp(app) {
  var govt = Math.max(0, bramsRound(app.govtFee));
  var svc = Math.max(0, bramsRound(app.serviceCharge));
  app.govtFee = govt;
  app.serviceCharge = svc;
  app.totalAmount = bramsRound(govt + svc);

  var payments = Array.isArray(app.payments) ? app.payments : [];
  var netPaid = 0;
  var totalIn = 0;
  var totalRefund = 0;
  payments.forEach(p => {
    var amt = Math.max(0, bramsRound(p.amount));
    if (p.kind === 'refund') {
      totalRefund = bramsRound(totalRefund + amt);
      netPaid = bramsRound(netPaid - amt);
    } else {
      totalIn = bramsRound(totalIn + amt);
      netPaid = bramsRound(netPaid + amt);
    }
  });

  app.paidAmount = Math.max(0, bramsRound(netPaid));
  app.dueAmount = Math.max(0, bramsRound(app.totalAmount - app.paidAmount));

  if (totalIn > 0 && app.paidAmount === 0 && totalRefund >= totalIn) {
    app.paymentStatus = 'Refunded';
  } else if (app.paidAmount <= 0 && app.totalAmount > 0) {
    app.paymentStatus = 'Unpaid';
  } else if (app.paidAmount > app.totalAmount && app.totalAmount > 0) {
    app.paymentStatus = 'Overpaid';
  } else if (app.paidAmount >= app.totalAmount && app.totalAmount >= 0 && (app.totalAmount === 0 ? totalIn >= 0 : true)) {
    app.paymentStatus = app.totalAmount === 0 && totalIn === 0 ? 'Unpaid' : 'Paid';
  } else {
    app.paymentStatus = 'Partial';
  }
  return app;
}

function addBramsPayment(app, opts) {
  if (!app) return { ok: false, error: 'Missing application' };
  if (!Array.isArray(app.payments)) app.payments = [];

  var opKey = String(opts.opKey || '').trim();
  if (opKey && app.payments.some(p => p.opKey === opKey)) {
    return { ok: false, duplicate: true, error: lb('Duplicate payment request ignored', 'ডুপ্লিকেট পেমেন্ট অনুরোধ বাতিল করা হয়েছে') };
  }

  var kind = opts.kind === 'refund' ? 'refund' : 'payment';
  var govtPart = Math.max(0, bramsRound(opts.govtPart));
  var servicePart = Math.max(0, bramsRound(opts.servicePart));
  var amount = bramsRound(govtPart + servicePart);

  if (amount <= 0) {
    return { ok: false, error: lb('Payment amount must be greater than zero', 'পেমেন্টের পরিমাণ শূন্যের বেশি হতে হবে') };
  }

  if (kind === 'refund' && amount > bramsRound(app.paidAmount)) {
    return { ok: false, error: lb('Refund cannot exceed paid amount', 'ফেরত পরিমাণ পরিশোধিত টাকার বেশি হতে পারবে না') };
  }

  var payRec = {
    id: 'bp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    opKey: opKey || ('op_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
    kind: kind,
    govtPart: govtPart,
    servicePart: servicePart,
    amount: amount,
    method: opts.method || 'Cash',
    date: opts.date || (typeof todayIso === 'function' ? todayIso() : '2026-12-10'),
    note: String(opts.note || '').trim(),
    by: U ? U.name : 'Staff',
    at: Date.now()
  };

  app.payments.push(payRec);
  recalcBramsApp(app);

  // Financial rule (Section 7.5): Government fee is NEVER posted as shop revenue.
  // Only servicePart may be posted to NCS Accounts Sale entries when explicitly approved by caller.
  if (opts.postServiceToAccounts && kind === 'payment' && servicePart > 0 && Array.isArray(S.entries)) {
    var alreadyPosted = S.entries.some(e => !e.removed && !e.void && e.bramsPayId === payRec.id);
    if (!alreadyPosted) {
      var now = new Date();
      var hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      S.entries.push({
        id: Date.now(),
        d: payRec.date,
        t: hhmm,
        type: 'Sale',
        desc: 'BRAMS Service Charge · ' + (app.serial || app.id) + ' (' + (app.applicantName || '') + ')',
        cat: 'Computer Service',
        pay: payRec.method === 'Cash' ? 'Cash' : 'Cash',
        amt: servicePart,
        bramsId: app.id,
        bramsPayId: payRec.id
      });
      payRec.postedToAccounts = true;
    }
  }

  app.u = Date.now();
  return { ok: true, payment: payRec };
}

function updateBramsStatus(app, nextStatus, note) {
  if (!app || !nextStatus) return false;
  var prev = app.status || 'New application';
  if (prev === nextStatus && !note) return false;
  if (!Array.isArray(app.statusHistory)) app.statusHistory = [];

  app.status = nextStatus;
  if (nextStatus === 'Delivered to customer' && !app.actualDate && typeof todayIso === 'function') {
    app.actualDate = todayIso();
  }
  app.statusHistory.push({
    id: 'bs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
    from: prev,
    to: nextStatus,
    note: String(note || '').trim(),
    by: U ? U.name : 'Staff',
    at: Date.now(),
    date: typeof todayIso === 'function' ? todayIso() : ''
  });
  app.u = Date.now();
  return true;
}

function getFilteredBrams() {
  if (!Array.isArray(S.brams)) S.brams = [];
  var list = S.brams.filter(a => !a.removed);

  if (BRAMS_STATUS_FILT === 'active') {
    list = list.filter(a => a.status !== 'Delivered to customer' && a.status !== 'Cancelled' && a.status !== 'Rejected');
  } else if (BRAMS_STATUS_FILT && BRAMS_STATUS_FILT !== 'all') {
    list = list.filter(a => a.status === BRAMS_STATUS_FILT);
  }

  if (BRAMS_TYPE_FILT) {
    list = list.filter(a => a.category === BRAMS_TYPE_FILT);
  }

  if (BRAMS_PAY_FILT) {
    list = list.filter(a => a.paymentStatus === BRAMS_PAY_FILT);
  }

  if (BRAMS_Q) {
    var q = BRAMS_Q.trim().toLowerCase();
    list = list.filter(a =>
      (a.serial || '').toLowerCase().includes(q) ||
      (a.applicantName || '').toLowerCase().includes(q) ||
      (a.mobile || '').toLowerCase().includes(q) ||
      (a.appNo || '').toLowerCase().includes(q) ||
      (a.subType || '').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => (b.u || 0) - (a.u || 0));
  return list;
}

function bramsUI() {
  if (!U) return;
  var v = $('vBrams');
  if (!v) return;
  if (!Array.isArray(S.brams)) S.brams = [];

  var all = S.brams.filter(a => !a.removed);
  all.forEach(recalcBramsApp);
  var filtered = getFilteredBrams();

  var readyCount = all.filter(a => a.status === 'Ready for delivery').length;
  var deliveredCount = all.filter(a => a.status === 'Delivered to customer').length;
  var totalDue = bramsRound(all.reduce((s, a) => s + (a.dueAmount || 0), 0));
  var totalSvc = bramsRound(all.reduce((s, a) => s + (a.serviceCharge || 0), 0));

  var html = '' +
    '<header class="task-hdr">' +
      '<div>' +
        '<div class="shop">' + lb('Birth Registration Application Management (BRAMS)', 'জন্ম নিবন্ধন আবেদন ব্যবস্থাপনা (BRAMS)') + '</div>' +
        '<h1>' + lb('Birth Registration', 'জন্ম নিবন্ধন') + '</h1>' +
      '</div>' +
      '<div class="nav" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
        '<button type="button" class="ghost" id="btnBramsReport" style="height:38px;padding:0 14px">📊 ' + lb('Reports', 'রিপোর্ট') + '</button>' +
        '<button type="button" class="go" id="btnNewBrams" style="height:38px;padding:0 16px">+ ' + lb('New Application', 'নতুন আবেদন') + '</button>' +
      '</div>' +
    '</header>' +

    '<section class="task-stats-strip">' +
      '<div class="stat"><small>' + lb('Total Applications', 'মোট আবেদন') + '</small><b>' + all.length + '</b><i>' + (all.length - deliveredCount) + ' ' + lb('open', 'চলমান') + '</i></div>' +
      '<div class="stat"><small style="color:var(--pos)">📦 ' + lb('Ready for Delivery', 'ডেলিভারির জন্য প্রস্তুত') + '</small><b style="color:var(--pos)">' + readyCount + '</b><i>' + lb('Awaiting pickup', 'গ্রাহকের অপেক্ষায়') + '</i></div>' +
      '<div class="stat"><small style="color:var(--acc)">✅ ' + lb('Delivered', 'হস্তান্তরিত') + '</small><b style="color:var(--acc)">' + deliveredCount + '</b><i>' + lb('Completed', 'সম্পন্ন') + '</i></div>' +
      '<div class="stat"><small style="color:var(--warn)">💰 ' + lb('Pending Due', 'বকেয়া') + '</small><b style="color:var(--warn)">৳' + totalDue.toLocaleString() + '</b><i>' + lb('Service Pool: ৳', 'সার্ভিস চার্জ: ৳') + totalSvc.toLocaleString() + '</i></div>' +
    '</section>' +

    '<section class="card task-filter-bar">' +
      '<div class="tf-search">' +
        '<input id="bramsQ" placeholder="' + lb('Search serial, name, mobile, app no...', 'সিরিয়াল, নাম, মোবাইল বা আবেদন নম্বর...') + '" value="' + esc(BRAMS_Q) + '" autocomplete="off">' +
      '</div>' +
      '<div class="tf-controls">' +
        '<select id="bramsStatusFilt">' +
          '<option value="active"' + (BRAMS_STATUS_FILT === 'active' ? ' selected' : '') + '>' + lb('Active Applications', 'চলমান আবেদনসমূহ') + '</option>' +
          '<option value="all"' + (BRAMS_STATUS_FILT === 'all' ? ' selected' : '') + '>' + lb('All Statuses', 'সব অবস্থা') + '</option>' +
          BRAMS_STATUSES.map(s => '<option value="' + s.id + '"' + (BRAMS_STATUS_FILT === s.id ? ' selected' : '') + '>' + (S.lang === 'bn' ? s.bn : s.en) + '</option>').join('') +
        '</select>' +
        '<select id="bramsTypeFilt">' +
          '<option value="">' + lb('All Types', 'সব ধরন') + '</option>' +
          Object.keys(BRAMS_TYPES).map(k => '<option value="' + k + '"' + (BRAMS_TYPE_FILT === k ? ' selected' : '') + '>' + (S.lang === 'bn' ? BRAMS_TYPES[k].bn : BRAMS_TYPES[k].en) + '</option>').join('') +
        '</select>' +
        '<select id="bramsPayFilt">' +
          '<option value="">' + lb('All Payments', 'সব পেমেন্ট') + '</option>' +
          ['Unpaid', 'Partial', 'Paid', 'Overpaid', 'Refunded'].map(p => '<option value="' + p + '"' + (BRAMS_PAY_FILT === p ? ' selected' : '') + '>' + p + '</option>').join('') +
        '</select>' +
      '</div>' +
    '</section>' +

    '<div id="bramsListWrap">' + renderBramsTable(filtered) + '</div>';

  v.innerHTML = html;
  bindBramsEvents();
}

function renderBramsTable(list) {
  if (!list.length) {
    return '<div class="card empty">' + lb('No birth registration applications found', 'কোনো জন্ম নিবন্ধন আবেদন পাওয়া যায়নি') + '</div>';
  }
  return '' +
    '<div class="card scroll task-list-card">' +
      '<table class="task-table">' +
        '<thead><tr>' +
          '<th>' + lb('Serial / App No', 'সিরিয়াল / আবেদন নং') + '</th>' +
          '<th>' + lb('Applicant', 'আবেদনকারী') + '</th>' +
          '<th>' + lb('Type', 'ধরন') + '</th>' +
          '<th>' + lb('Status', 'অবস্থা') + '</th>' +
          '<th>' + lb('Fee / Service', 'সরকারি ফি / চার্জ') + '</th>' +
          '<th>' + lb('Paid / Due', 'জমা / বকেয়া') + '</th>' +
          '<th>' + lb('Expected', 'সম্ভাব্য তারিখ') + '</th>' +
          '<th></th>' +
        '</tr></thead>' +
        '<tbody>' +
          list.map(a => {
            var st = bramsStatusInfo(a.status);
            var cat = BRAMS_TYPES[a.category] || BRAMS_TYPES.new;
            return '' +
              '<tr>' +
                '<td><b>' + esc(a.serial || '—') + '</b><br><small class="mut">' + esc(a.appNo || '—') + '</small></td>' +
                '<td><b>' + esc(a.applicantName) + '</b><br><small class="mut">' + esc(a.mobile || '—') + '</small></td>' +
                '<td>' + esc(S.lang === 'bn' ? cat.bn : cat.en) + '<br><small class="mut">' + esc(a.subType || '—') + '</small></td>' +
                '<td><span class="t-stage-chip" style="color:' + st.color + ';background:' + st.bg + '">' + esc(S.lang === 'bn' ? st.bn : st.en) + '</span></td>' +
                '<td><small>G: ৳' + (+a.govtFee || 0) + '<br>S: ৳' + (+a.serviceCharge || 0) + '</small></td>' +
                '<td><b>৳' + (+a.paidAmount || 0) + '</b> / <span class="' + (a.dueAmount > 0 ? 'bad' : 'mut') + '">৳' + (+a.dueAmount || 0) + '</span><br><small class="mut">' + esc(a.paymentStatus || 'Unpaid') + '</small></td>' +
                '<td>' + (a.expectedDate ? sd(a.expectedDate) : '—') + '</td>' +
                '<td style="text-align:right;white-space:nowrap">' +
                  '<button type="button" class="lnk" data-bact="open" data-bid="' + a.id + '">' + lb('Details', 'বিস্তারিত') + '</button>' +
                  '<button type="button" class="lnk" data-bact="pay" data-bid="' + a.id + '">' + lb('Pay', 'পেমেন্ট') + '</button>' +
                  '<button type="button" class="lnk" data-bact="edit" data-bid="' + a.id + '">' + lb('Edit', 'এডিট') + '</button>' +
                  '<button type="button" class="lnk" data-bact="receipt" data-bid="' + a.id + '">' + lb('Receipt', 'রসিদ') + '</button>' +
                  (isA() ? '<button type="button" class="lnk" data-bact="del" data-bid="' + a.id + '" style="color:var(--neg)">×</button>' : '') +
                '</td>' +
              '</tr>';
          }).join('') +
        '</tbody>' +
      '</table>' +
    '</div>';
}

function bindBramsEvents() {
  var btnNew = $('btnNewBrams');
  if (btnNew) btnNew.onclick = function () { openBramsForm(null); };

  var btnRep = $('btnBramsReport');
  if (btnRep) btnRep.onclick = function () { openBramsReports(); };

  var qInp = $('bramsQ');
  if (qInp) {
    qInp.oninput = function () {
      BRAMS_Q = qInp.value;
      var w = $('bramsListWrap');
      if (w) w.innerHTML = renderBramsTable(getFilteredBrams());
    };
  }

  var sf = $('bramsStatusFilt');
  if (sf) sf.onchange = function () { BRAMS_STATUS_FILT = sf.value; bramsUI(); };

  var tf = $('bramsTypeFilt');
  if (tf) tf.onchange = function () { BRAMS_TYPE_FILT = tf.value; bramsUI(); };

  var pf = $('bramsPayFilt');
  if (pf) pf.onchange = function () { BRAMS_PAY_FILT = pf.value; bramsUI(); };

  var wrap = $('bramsListWrap');
  if (wrap) {
    wrap.onclick = function (e) {
      var btn = e.target.closest('[data-bact]');
      if (!btn) return;
      var act = btn.dataset.bact;
      var app = (S.brams || []).find(x => x.id === btn.dataset.bid);
      if (!app) return;

      if (act === 'open') openBramsDetail(app);
      else if (act === 'edit') openBramsForm(app);
      else if (act === 'pay') openBramsPaymentModal(app);
      else if (act === 'receipt') openBramsReceipt(app);
      else if (act === 'del') deleteBramsApp(app);
    };
  }
}

function deleteBramsApp(app) {
  if (!isA()) {
    ltoast(lb('Only Admin can delete applications', 'শুধু অ্যাডমিন আবেদন মুছতে পারেন'));
    return;
  }
  if (confirm(lb('Delete application ', 'আবেদনটি মুছে ফেলবেন: ') + (app.serial || app.applicantName) + '?')) {
    app.removed = 1;
    app.u = Date.now();
    save();
    bramsUI();
    ltoast(lb('Application deleted', 'আবেদন মুছে ফেলা হয়েছে'));
  }
}

function openBramsForm(app) {
  var isNew = !app;
  var a = app || {
    id: 'br_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    serial: bramsNextSerial(),
    applicantName: '',
    mobile: '',
    appNo: '',
    category: 'new',
    subType: '0-45 days',
    onlineDate: typeof todayIso === 'function' ? todayIso() : '',
    officeDate: '',
    expectedDate: '',
    actualDate: '',
    status: 'New application',
    govtFee: 0,
    serviceCharge: 0,
    payments: [],
    statusHistory: [],
    notes: ''
  };

  var curCat = BRAMS_TYPES[a.category] ? a.category : 'new';
  var subOptions = (catKey, selSub) => {
    var cat = BRAMS_TYPES[catKey] || BRAMS_TYPES.new;
    return cat.subs.map(s => '<option value="' + esc(s.id) + '"' + (selSub === s.id ? ' selected' : '') + '>' + esc(S.lang === 'bn' ? s.bn : s.en) + '</option>').join('');
  };

  var body = '' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Serial Number', 'সিরিয়াল নম্বর') + '</label><input id="bfSerial" value="' + esc(a.serial) + '"></div>' +
      '<div class="f"><label>' + lb('Application Number', 'আবেদন নম্বর') + '</label><input id="bfAppNo" value="' + esc(a.appNo) + '" placeholder="e.g. 2026123456"></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Applicant Name *', 'আবেদনকারীর নাম *') + '</label><input id="bfName" value="' + esc(a.applicantName) + '" required></div>' +
      '<div class="f"><label>' + lb('Mobile Number', 'মোবাইল নম্বর') + '</label><input id="bfMobile" value="' + esc(a.mobile) + '" placeholder="01XXXXXXXXX"></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Application Type', 'আবেদনের ধরন') + '</label><select id="bfCat">' +
        Object.keys(BRAMS_TYPES).map(k => '<option value="' + k + '"' + (curCat === k ? ' selected' : '') + '>' + (S.lang === 'bn' ? BRAMS_TYPES[k].bn : BRAMS_TYPES[k].en) + '</option>').join('') +
      '</select></div>' +
      '<div class="f"><label>' + lb('Sub-Type', 'উপ-ধরন') + '</label><select id="bfSub">' + subOptions(curCat, a.subType) + '</select></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Online Date', 'অনলাইন তারিখ') + '</label><input id="bfOnlineDate" type="date" value="' + esc(a.onlineDate || '') + '"></div>' +
      '<div class="f"><label>' + lb('Office Submit', 'অফিসে জমা') + '</label><input id="bfOfficeDate" type="date" value="' + esc(a.officeDate || '') + '"></div>' +
      '<div class="f"><label>' + lb('Expected Delivery', 'সম্ভাব্য ডেলিভারি') + '</label><input id="bfExpectedDate" type="date" data-allow-future="1" value="' + esc(a.expectedDate || '') + '"></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Status', 'অবস্থা') + '</label><select id="bfStatus">' +
        BRAMS_STATUSES.map(s => '<option value="' + esc(s.id) + '"' + (a.status === s.id ? ' selected' : '') + '>' + esc(S.lang === 'bn' ? s.bn : s.en) + '</option>').join('') +
      '</select></div>' +
      '<div class="f"><label>' + lb('Govt Fee (৳)', 'সরকারি ফি (৳)') + '</label><input id="bfGovtFee" type="number" min="0" step="1" value="' + (+a.govtFee || 0) + '"></div>' +
      '<div class="f"><label>' + lb('Service Charge (৳)', 'সার্ভিস চার্জ (৳)') + '</label><input id="bfServiceCharge" type="number" min="0" step="1" value="' + (+a.serviceCharge || 0) + '"></div>' +
    '</div>' +
    '<div class="f"><label>' + lb('Notes', 'মন্তব্য') + '</label><textarea id="bfNotes" rows="2" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;background:var(--bg);color:var(--ink);box-sizing:border-box">' + esc(a.notes || '') + '</textarea></div>';

  ask(isNew ? lb('New Birth Registration Application', 'নতুন জন্ম নিবন্ধন আবেদন') : lb('Edit Application', 'আবেদন সম্পাদনা'), body, function () {
    var name = $('bfName') ? $('bfName').value.trim() : '';
    if (!name) {
      Sound.buzz();
      if ($('bfName')) $('bfName').style.borderColor = 'var(--neg)';
      return false;
    }

    var prevStatus = a.status;
    a.serial = $('bfSerial') ? $('bfSerial').value.trim() : a.serial;
    a.appNo = $('bfAppNo') ? $('bfAppNo').value.trim() : '';
    a.applicantName = name;
    a.mobile = $('bfMobile') ? $('bfMobile').value.trim() : '';
    a.category = $('bfCat') ? $('bfCat').value : 'new';
    a.subType = $('bfSub') ? $('bfSub').value : '';
    a.onlineDate = $('bfOnlineDate') ? $('bfOnlineDate').value : '';
    a.officeDate = $('bfOfficeDate') ? $('bfOfficeDate').value : '';
    a.expectedDate = $('bfExpectedDate') ? $('bfExpectedDate').value : '';
    a.govtFee = Math.max(0, +($('bfGovtFee') ? $('bfGovtFee').value : 0) || 0);
    a.serviceCharge = Math.max(0, +($('bfServiceCharge') ? $('bfServiceCharge').value : 0) || 0);
    a.notes = $('bfNotes') ? $('bfNotes').value.trim() : '';

    var nextStatus = $('bfStatus') ? $('bfStatus').value : 'New application';
    if (isNew) {
      a.status = nextStatus;
      a.statusHistory = [{
        id: 'bs_' + Date.now(),
        from: '',
        to: nextStatus,
        note: 'Application created',
        by: U ? U.name : 'Staff',
        at: Date.now(),
        date: typeof todayIso === 'function' ? todayIso() : ''
      }];
      a.created = typeof todayIso === 'function' ? todayIso() : '';
      a.createdBy = U ? U.name : 'Staff';
      recalcBramsApp(a);
      a.u = Date.now();
      if (!Array.isArray(S.brams)) S.brams = [];
      S.brams.push(a);
      lg('BRAMS created', (a.serial || a.id) + ' · ' + a.applicantName);
    } else {
      if (nextStatus !== prevStatus) {
        updateBramsStatus(a, nextStatus, 'Updated via edit form');
      }
      recalcBramsApp(a);
      a.u = Date.now();
      lg('BRAMS edited', (a.serial || a.id) + ' · ' + a.applicantName);
    }

    save();
    Sound.chaChing();
    bramsUI();
    ltoast(isNew ? lb('Application saved!', 'আবেদন সংরক্ষিত হয়েছে!') : lb('Application updated!', 'আবেদন হালনাগাদ হয়েছে!'));
    return true;
  }, isNew ? lb('Create', 'তৈরি করুন') : lb('Save Changes', 'সংরক্ষণ'), 1);

  var catSel = $('bfCat');
  if (catSel) {
    catSel.onchange = function () {
      var subSel = $('bfSub');
      if (subSel) subSel.innerHTML = subOptions(catSel.value, '');
    };
  }
}

function openBramsPaymentModal(app) {
  recalcBramsApp(app);
  var opKey = 'op_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  var payments = Array.isArray(app.payments) ? app.payments : [];

  var body = '' +
    '<div class="card" style="padding:10px 12px;margin-bottom:10px;background:var(--bg)">' +
      '<div><b>' + esc(app.serial) + '</b> · ' + esc(app.applicantName) + '</div>' +
      '<small class="mut">' + lb('Total', 'মোট') + ': ৳' + app.totalAmount + ' (' + lb('Govt', 'সরকারি') + ' ৳' + app.govtFee + ' + ' + lb('Service', 'সার্ভিস') + ' ৳' + app.serviceCharge + ') · ' + lb('Paid', 'জমা') + ': ৳' + app.paidAmount + ' · <b>' + lb('Due', 'বকেয়া') + ': ৳' + app.dueAmount + '</b></small>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Operation Type', 'ধরন') + '</label><select id="bpKind"><option value="payment">' + lb('Receive Payment', 'পেমেন্ট গ্রহণ') + '</option><option value="refund">' + lb('Refund / Reversal', 'ফেরত / রিভার্সাল') + '</option></select></div>' +
      '<div class="f"><label>' + lb('Method', 'মাধ্যম') + '</label><select id="bpMethod"><option value="Cash">Cash</option><option value="Bkash">Bkash</option><option value="Nagad">Nagad</option><option value="Bank">Bank</option></select></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Govt Fee Part (৳)', 'সরকারি ফি অংশ (৳)') + '</label><input id="bpGovt" type="number" min="0" step="1" value="0"></div>' +
      '<div class="f"><label>' + lb('Service Charge Part (৳)', 'সার্ভিস চার্জ অংশ (৳)') + '</label><input id="bpSvc" type="number" min="0" step="1" value="' + Math.max(0, app.dueAmount) + '"></div>' +
    '</div>' +
    '<div class="f"><label>' + lb('Note', 'মন্তব্য') + '</label><input id="bpNote" placeholder="' + lb('Receipt / reference note...', 'রসিদ বা মন্তব্য...') + '"></div>' +
    '<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;margin:6px 0 10px;cursor:pointer">' +
      '<input type="checkbox" id="bpPostAcc"> <span>' + lb('Post Service Charge only as Sale in NCS Accounts (Govt Fee stays separate)', 'শুধু সার্ভিস চার্জ NCS Accounts-এ বিক্রয় হিসেবে যোগ করুন (সরকারি ফি আলাদা থাকবে)') + '</span>' +
    '</label>' +
    (payments.length ? '<div style="max-height:140px;overflow-y:auto;border-top:1px solid var(--line);padding-top:8px"><small class="mut"><b>' + lb('Payment History', 'পেমেন্ট ইতিহাস') + '</b></small>' +
      payments.slice().reverse().map(p => '<div style="display:flex;justify-content:space-between;font-size:12px;padding:4px 0;border-bottom:1px dashed var(--line)"><span>' + (p.kind === 'refund' ? '↩️ Refund' : '💵 Payment') + ' (' + esc(p.method) + ') · G:৳' + p.govtPart + ' S:৳' + p.servicePart + '</span><b>' + (p.kind === 'refund' ? '-' : '+') + '৳' + p.amount + '</b></div>').join('') +
    '</div>' : '');

  ask(lb('BRAMS Payment & Refund', 'BRAMS পেমেন্ট ও ফেরত'), body, function () {
    var res = addBramsPayment(app, {
      opKey: opKey,
      kind: $('bpKind') ? $('bpKind').value : 'payment',
      method: $('bpMethod') ? $('bpMethod').value : 'Cash',
      govtPart: $('bpGovt') ? $('bpGovt').value : 0,
      servicePart: $('bpSvc') ? $('bpSvc').value : 0,
      note: $('bpNote') ? $('bpNote').value : '',
      postServiceToAccounts: !!($('bpPostAcc') && $('bpPostAcc').checked)
    });
    if (!res.ok) {
      Sound.buzz();
      ltoast(res.error || 'Payment failed');
      return false;
    }
    save();
    Sound.chaChing();
    bramsUI();
    ltoast(lb('Payment recorded!', 'পেমেন্ট সংরক্ষিত হয়েছে!'));
    return true;
  }, lb('Record', 'সংরক্ষণ'));
}

function openBramsDetail(app) {
  recalcBramsApp(app);
  var st = bramsStatusInfo(app.status);
  var hist = Array.isArray(app.statusHistory) ? app.statusHistory : [];
  var linkedTasks = (Array.isArray(S.tasks) ? S.tasks : []).filter(t => !t.removed && t.bramsId === app.id);

  var body = '' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">' +
      '<div><b>' + esc(app.serial) + '</b> · <span class="t-stage-chip" style="color:' + st.color + ';background:' + st.bg + '">' + esc(S.lang === 'bn' ? st.bn : st.en) + '</span></div>' +
      '<div style="display:flex;gap:6px">' +
        '<button type="button" class="ghost" id="bdBtnPay" style="height:28px;font-size:12px;padding:0 10px">💵 ' + lb('Pay', 'পেমেন্ট') + '</button>' +
        '<button type="button" class="ghost" id="bdBtnReceipt" style="height:28px;font-size:12px;padding:0 10px">🧾 ' + lb('Receipt', 'রসিদ') + '</button>' +
        '<button type="button" class="ghost" id="bdBtnEdit" style="height:28px;font-size:12px;padding:0 10px">✏️ ' + lb('Edit', 'এডিট') + '</button>' +
      '</div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12.5px;margin-bottom:10px">' +
      '<div class="card" style="padding:8px 10px;margin:0"><b>' + lb('Applicant', 'আবেদনকারী') + ':</b> ' + esc(app.applicantName) + '<br><small class="mut">' + esc(app.mobile || '—') + '</small></div>' +
      '<div class="card" style="padding:8px 10px;margin:0"><b>' + lb('App No', 'আবেদন নং') + ':</b> ' + esc(app.appNo || '—') + '<br><small class="mut">' + esc(app.subType || '—') + '</small></div>' +
      '<div class="card" style="padding:8px 10px;margin:0"><b>' + lb('Financials', 'হিসাব') + ':</b> ৳' + app.totalAmount + ' (G:৳' + app.govtFee + ' + S:৳' + app.serviceCharge + ')</div>' +
      '<div class="card" style="padding:8px 10px;margin:0"><b>' + lb('Paid / Due', 'জমা / বকেয়া') + ':</b> ৳' + app.paidAmount + ' / <b class="' + (app.dueAmount > 0 ? 'bad' : '') + '">৳' + app.dueAmount + '</b></div>' +
    '</div>' +
    '<div class="card" style="padding:10px;margin-bottom:10px;background:var(--bg)">' +
      '<div style="font-size:12px;font-weight:700;margin-bottom:6px">' + lb('Update Status', 'অবস্থা পরিবর্তন') + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<select id="bdNextStatus" style="flex:1;min-width:160px">' +
          BRAMS_STATUSES.map(s => '<option value="' + esc(s.id) + '"' + (app.status === s.id ? ' selected' : '') + '>' + esc(S.lang === 'bn' ? s.bn : s.en) + '</option>').join('') +
        '</select>' +
        '<input id="bdStatusNote" placeholder="' + lb('Status note...', 'মন্তব্য...') + '" style="flex:1;min-width:140px">' +
        '<button type="button" class="go" id="bdBtnStatus" style="height:36px;padding:0 12px">' + lb('Update', 'আপডেট') + '</button>' +
      '</div>' +
    '</div>' +
    '<div id="bdRelatedTasksWrap" style="margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
        '<b style="font-size:12.5px">' + lb('Related Tasks', 'সম্পর্কিত কাজসমূহ') + ' (' + linkedTasks.length + ')</b>' +
        '<button type="button" class="ghost" id="bdBtnNewTask" style="height:26px;font-size:11.5px;padding:0 8px">+ ' + lb('Add Task', 'কাজ যোগ') + '</button>' +
      '</div>' +
      (linkedTasks.length ? linkedTasks.map(t => '<div class="brams-linked-task" data-bact="open-task" data-tid="' + esc(t.id) + '" style="font-size:12px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;margin-bottom:4px;display:flex;justify-content:space-between;cursor:pointer"><span>📋 ' + esc(t.title) + '</span><span class="mut">' + esc(t.stage) + ' (' + (+t.progress || 0) + '%) ›</span></div>').join('') : '<div class="mut" style="font-size:12px">' + lb('No linked tasks yet.', 'এখনো কোনো কাজ যুক্ত নেই।') + '</div>') +
    '</div>' +
    '<div style="max-height:140px;overflow-y:auto">' +
      '<b style="font-size:12.5px">' + lb('Status History', 'অবস্থার ইতিহাস') + ' (' + hist.length + ')</b>' +
      (hist.length ? hist.slice().reverse().map(h => '<div style="font-size:11.5px;padding:4px 0;border-bottom:1px dashed var(--line)"><b>' + esc(h.to) + '</b> · ' + esc(h.by) + (h.note ? ' — ' + esc(h.note) : '') + '</div>').join('') : '<div class="mut" style="font-size:12px">—</div>') +
    '</div>';

  ask(lb('BRAMS Application Details', 'BRAMS আবেদনের বিস্তারিত'), body, function () { return true; }, lb('Close', 'বন্ধ করুন'), 1);

  $('ob').onclick = function (e) {
    if (e.target.closest('#bdBtnEdit')) { openBramsForm(app); return; }
    if (e.target.closest('#bdBtnPay')) { openBramsPaymentModal(app); return; }
    if (e.target.closest('#bdBtnReceipt')) { openBramsReceipt(app); return; }
    if (e.target.closest('#bdBtnStatus')) {
      var ns = $('bdNextStatus') ? $('bdNextStatus').value : app.status;
      var sn = $('bdStatusNote') ? $('bdStatusNote').value : '';
      if (updateBramsStatus(app, ns, sn)) {
        save();
        Sound.tick();
        bramsUI();
        openBramsDetail(app);
      }
      return;
    }
    var taskBtn = e.target.closest('[data-bact="open-task"]');
    if (taskBtn && typeof openTaskDetail === 'function' && Array.isArray(S.tasks)) {
      var lt = S.tasks.find(x => x.id === taskBtn.dataset.tid && !x.removed);
      if (lt) openTaskDetail(lt);
      return;
    }
    if (e.target.closest('#bdBtnNewTask') && typeof openBramsLinkedTaskForm === 'function') {
      openBramsLinkedTaskForm(app);
    }
  };
}

function openBramsLinkedTaskForm(app) {
  if (!app) return;
  var assignees = typeof getAllAssignees === 'function' ? getAllAssignees() : ['Admin'];
  var presets = ['Verify Documents', 'Submit to Office', 'Follow Up', 'Deliver to Customer'];
  var serial = app.serial || app.id;

  var body = '' +
    '<div class="card" style="padding:8px 10px;margin-bottom:10px;background:var(--bg);font-size:12.5px">' +
      '<b>' + lb('Linked BRAMS', 'যুক্ত BRAMS') + ':</b> ' + esc(serial) +
    '</div>' +
    '<div class="f"><label>' + lb('Task Preset', 'কাজের ধরন') + '</label><select id="bltPreset">' +
      presets.map(p => '<option value="' + esc(p) + '">' + esc(p) + '</option>').join('') +
      '<option value="__custom">' + lb('Custom...', 'নিজে লিখুন...') + '</option>' +
    '</select></div>' +
    '<div class="f"><label>' + lb('Task Title *', 'কাজের শিরোনাম *') + '</label><input id="bltTitle" value="' + esc(serial + ' · ' + presets[0]) + '" required maxlength="120"></div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="f"><label>' + lb('Priority', 'অগ্রাধিকার') + '</label><select id="bltPriority"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>' +
      '<div class="f"><label>' + lb('Assign To', 'দায়িত্বপ্রাপ্ত') + '</label><select id="bltAssignee">' +
        assignees.map(a => '<option value="' + esc(a) + '">' + esc(a) + '</option>').join('') +
      '</select></div>' +
    '</div>' +
    '<div class="f"><label>' + lb('Deadline', 'শেষ সময়সীমা') + '</label><input id="bltDeadline" type="date" data-allow-future="1" value="' + esc(app.expectedDate || '') + '"></div>' +
    '<div class="f"><label>' + lb('Internal Instructions (no personal info)', 'অভ্যন্তরীণ নির্দেশনা') + '</label><textarea id="bltDesc" rows="2" style="width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;background:var(--bg);color:var(--ink);box-sizing:border-box"></textarea></div>';

  ask(lb('Create Linked Task', 'যুক্ত কাজ তৈরি'), body, function () {
    var title = $('bltTitle') ? $('bltTitle').value.trim() : '';
    if (!title) {
      Sound.buzz();
      if ($('bltTitle')) $('bltTitle').style.borderColor = 'var(--neg)';
      return false;
    }
    if (!Array.isArray(S.tasks)) S.tasks = [];
    var task = {
      id: 'tsk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      title: title,
      desc: $('bltDesc') ? $('bltDesc').value.trim() : '',
      stage: 'pending',
      progress: 0,
      priority: $('bltPriority') ? $('bltPriority').value : 'medium',
      taking: typeof todayIso === 'function' ? todayIso() : '',
      deadline: $('bltDeadline') ? $('bltDeadline').value : '',
      completed: null,
      assignee: $('bltAssignee') ? $('bltAssignee').value : (U ? U.name : 'Admin'),
      tags: ['brams', serial],
      notes: [],
      bramsId: app.id,
      bramsSerial: serial,
      created: typeof todayIso === 'function' ? todayIso() : '',
      createdBy: U ? U.name : 'Admin',
      u: Date.now()
    };
    S.tasks.push(task);
    lg('BRAMS task created', serial + ' · ' + title);
    save();
    Sound.chaChing();
    if (typeof bramsUI === 'function') bramsUI();
    ltoast(lb('Linked task created!', 'যুক্ত কাজ তৈরি হয়েছে!'));
    return true;
  }, lb('Create Task', 'কাজ তৈরি'));

  var pSel = $('bltPreset');
  if (pSel) {
    pSel.onchange = function () {
      if (pSel.value !== '__custom' && $('bltTitle')) {
        $('bltTitle').value = serial + ' · ' + pSel.value;
      }
    };
  }
}

function openBramsReceipt(app) {
  recalcBramsApp(app);
  var body = '' +
    '<div class="card" style="padding:14px;background:#fff;color:#111;border:1px solid #ddd">' +
      '<div style="text-align:center;border-bottom:1px solid #ddd;padding-bottom:8px;margin-bottom:10px">' +
        '<h3 style="margin:0">NCS · BRAMS Receipt</h3>' +
        '<small>' + lb('Birth Registration Application Acknowledgement', 'জন্ম নিবন্ধন আবেদন রসিদ') + '</small>' +
      '</div>' +
      '<div style="font-size:13px;line-height:1.7">' +
        '<div><b>' + lb('Serial', 'সিরিয়াল') + ':</b> ' + esc(app.serial) + '</div>' +
        '<div><b>' + lb('Applicant', 'আবেদনকারী') + ':</b> ' + esc(app.applicantName) + ' (' + esc(app.mobile || '—') + ')</div>' +
        '<div><b>' + lb('App No', 'আবেদন নং') + ':</b> ' + esc(app.appNo || '—') + '</div>' +
        '<div><b>' + lb('Type', 'ধরন') + ':</b> ' + esc(app.category) + ' · ' + esc(app.subType) + '</div>' +
        '<div><b>' + lb('Status', 'অবস্থা') + ':</b> ' + esc(app.status) + '</div>' +
        '<hr style="border:0;border-top:1px dashed #ccc;margin:8px 0">' +
        '<div><b>' + lb('Government Fee', 'সরকারি ফি') + ':</b> ৳' + app.govtFee + '</div>' +
        '<div><b>' + lb('Service Charge', 'সার্ভিস চার্জ') + ':</b> ৳' + app.serviceCharge + '</div>' +
        '<div><b>' + lb('Total', 'মোট') + ':</b> ৳' + app.totalAmount + '</div>' +
        '<div><b>' + lb('Paid', 'পরিশোধিত') + ':</b> ৳' + app.paidAmount + '</div>' +
        '<div><b>' + lb('Due', 'বকেয়া') + ':</b> ৳' + app.dueAmount + ' (' + esc(app.paymentStatus) + ')</div>' +
      '</div>' +
    '</div>';

  ask(lb('Customer Receipt', 'গ্রাহক রসিদ'), body, function () {
    if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
    return true;
  }, lb('Print', 'প্রিন্ট'));
}

function openBramsReports() {
  var all = (Array.isArray(S.brams) ? S.brams : []).filter(a => !a.removed);
  all.forEach(recalcBramsApp);
  var totalGovt = bramsRound(all.reduce((s, a) => s + (a.govtFee || 0), 0));
  var totalSvc = bramsRound(all.reduce((s, a) => s + (a.serviceCharge || 0), 0));
  var totalPaid = bramsRound(all.reduce((s, a) => s + (a.paidAmount || 0), 0));
  var totalDue = bramsRound(all.reduce((s, a) => s + (a.dueAmount || 0), 0));

  var byStatus = {};
  all.forEach(a => { byStatus[a.status] = (byStatus[a.status] || 0) + 1; });

  var body = '' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">' +
      '<div class="card" style="padding:10px;margin:0"><small class="mut">' + lb('Total Applications', 'মোট আবেদন') + '</small><h3>' + all.length + '</h3></div>' +
      '<div class="card" style="padding:10px;margin:0"><small class="mut">' + lb('Govt Fee Pool', 'সরকারি ফি') + '</small><h3>৳' + totalGovt.toLocaleString() + '</h3></div>' +
      '<div class="card" style="padding:10px;margin:0"><small class="mut">' + lb('Service Charge', 'সার্ভিস চার্জ') + '</small><h3>৳' + totalSvc.toLocaleString() + '</h3></div>' +
      '<div class="card" style="padding:10px;margin:0"><small class="mut">' + lb('Paid / Due', 'জমা / বকেয়া') + '</small><h3>৳' + totalPaid.toLocaleString() + ' / ৳' + totalDue.toLocaleString() + '</h3></div>' +
    '</div>' +
    '<div class="card" style="padding:10px;margin:0">' +
      '<b style="font-size:13px">' + lb('Status Breakdown', 'অবস্থা অনুযায়ী হিসাব') + '</b>' +
      Object.keys(byStatus).map(k => '<div style="display:flex;justify-content:space-between;font-size:12.5px;padding:4px 0;border-bottom:1px dashed var(--line)"><span>' + esc(k) + '</span><b>' + byStatus[k] + '</b></div>').join('') +
    '</div>';

  ask(lb('BRAMS Reports', 'BRAMS রিপোর্ট'), body, function () { return true; }, lb('Close', 'বন্ধ করুন'), 1);
}
