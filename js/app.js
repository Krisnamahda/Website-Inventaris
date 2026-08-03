/* ==========================================================================
   SIMASET SEMBALUN — app.js
   Logika dashboard, kategori aset, filter, chart, form tambah/edit/hapus.

   CATATAN PENTING (baca README.md untuk detail):
   - Data awal diambil dari js/data.js (SEED_DATA), hasil import Excel.
   - Perubahan (tambah/edit/hapus) disimpan ke localStorage, jadi persist
     di browser yang sama tapi TIDAK otomatis sinkron ke perangkat lain.
     Untuk versi produksi, sambungkan ke Google Sheets/database — lihat
     fungsi loadFromRemoteSource() di bawah sebagai titik awal.
   ========================================================================== */

const STORAGE_KEY = 'simaset_sembalun_assets_v1';
const REQUEST_KEY = 'simaset_sembalun_requests_v1';
const ADMIN_USERNAME = 'admin'; // TODO: ganti sebelum dipakai beneran
const ADMIN_PASSWORD = 'sembalun2026'; // TODO: ganti sebelum dipakai beneran
const KADES_USERNAME = 'kepaladesa'; // TODO: ganti sebelum dipakai beneran
const KADES_PASSWORD = 'sembalun2026kades'; // TODO: ganti sebelum dipakai beneran

let assets = [];
let requests = [];          // pengajuan penghapusan
let currentRole = 'user';
let currentKib = null;      // kategori KIB yang sedang dibuka di Daftar Aset
let pendingDeleteAsset = null; // aset yang sedang diisi form pengajuan hapusnya
let editingAssetNo = null;

const KIB_META = {
  'KIB A': { name:'Tanah', desc:'Lahan & tanah milik desa', cls:'cat-a',
    icon:'<path d="M3 20h18M6 20V9l6-5 6 5v11"/><path d="M10 20v-6h4v6"/>' },
  'KIB B': { name:'Peralatan & Mesin', desc:'Elektronik, furnitur, alat kerja', cls:'cat-b',
    icon:'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>' },
  'KIB C': { name:'Gedung & Bangunan', desc:'Kantor, gedung, bangunan desa', cls:'cat-c',
    icon:'<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6M4 21h16"/>' },
  'KIB D': { name:'Jalan, Irigasi & Jaringan', desc:'Jalan, saluran air, pipa, jaringan', cls:'cat-d',
    icon:'<path d="M5 21L10 3h4l5 18"/><path d="M8 15h8M9.5 9h5"/>' },
  'KIB E': { name:'Aset Tetap Lainnya', desc:'Papan, struktur, atribut desa, dll', cls:'cat-e',
    icon:'<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>' }
};

/* ---------------- DATA LOADING ---------------- */

function initData(){
  const storedAssets = localStorage.getItem(STORAGE_KEY);
  assets = storedAssets ? safeParse(storedAssets, SEED_DATA) : SEED_DATA.slice();
  if(!storedAssets) persistAssets();

  const storedReq = localStorage.getItem(REQUEST_KEY);
  requests = storedReq ? safeParse(storedReq, []) : [];

  renderAll();
}

function safeParse(str, fallback){
  try{ return JSON.parse(str); } catch(e){ return fallback.slice ? fallback.slice() : fallback; }
}

function persistAssets(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(assets)); }
function persistRequests(){ localStorage.setItem(REQUEST_KEY, JSON.stringify(requests)); }

// Titik sambungan untuk versi produksi (Google Sheets / database).
// Ganti isi fungsi ini agar mengambil data dari API kamu, lalu panggil
// renderAll() setelah `assets` terisi. Lihat README.md bagian "Opsi A".
async function loadFromRemoteSource(){
  // const res = await fetch('https://script.google.com/macros/s/XXXX/exec');
  // assets = await res.json();
  // renderAll();
}

/* ---------------- HELPERS ---------------- */

function fmtRupiah(n){ return 'Rp' + Math.round(n || 0).toLocaleString('id-ID'); }
function kibLabel(k){ return KIB_META[k] ? 'KIB ' + k.split(' ')[1] + ' — ' + KIB_META[k].name : k; }

// Kode Barang diinput sebagai 5 segmen 2-digit (mis. 02.05.07.06.03).
// prefix = 'in' (form Tambah Aset) atau 'ed' (modal Edit Aset).
function joinKode(prefix){
  const parts = [1,2,3,4,5].map(n => (document.getElementById(prefix + 'Kode' + n).value || '').trim());
  if(parts.every(p => p === '')) return '-';
  return parts.map(p => p || '00').join('.');
}
function splitKode(prefix, kode){
  const parts = (kode && kode !== '-') ? String(kode).split('.') : [];
  for(let i=0;i<5;i++){
    document.getElementById(prefix + 'Kode' + (i+1)).value = parts[i] || '';
  }
}
function autoTabKode(el, nextId){
  el.value = el.value.replace(/[^0-9]/g, '').slice(0,2);
  if(el.value.length >= 2 && nextId) document.getElementById(nextId).focus();
}

function showToast(msg, isErr){
  const t = document.getElementById('toast');
  t.textContent = (isErr ? '⚠ ' : '✓ ') + msg;
  t.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(()=>{ t.className = 'toast'; }, 2800);
}

/* ---------------- NAV / ROLE ---------------- */

function switchView(view){
  document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.classList.toggle('active', b.dataset.view===view));
  document.querySelectorAll('#view-dashboard, #view-daftar, #view-tambah, #view-peta, #view-hapus').forEach(s=>s.classList.remove('active'));
  document.getElementById('view-' + view).classList.add('active');
  if(view === 'daftar') showCategoryGrid();
  if(view === 'hapus') showHapusList(); // direct nav click -> always land on the request list
  if(view === 'peta'){ populateMapFilters(); setTimeout(initMap, 50); }
}

// Like switchView, but only handles which section is visible — used when we need
// to land on a specific sub-view (e.g. the deletion form) without triggering
// switchView's default "reset to list" behavior for the Pengajuan Hapus menu.
function activateView(view){
  document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.classList.toggle('active', b.dataset.view===view));
  document.querySelectorAll('#view-dashboard, #view-daftar, #view-tambah, #view-peta, #view-hapus').forEach(s=>s.classList.remove('active'));
  document.getElementById('view-' + view).classList.add('active');
}

function openLoginModal(){
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
  document.getElementById('loginModalErr').textContent = '';
  document.getElementById('loginModal').classList.add('show');
  setTimeout(()=> document.getElementById('loginUser').focus(), 50);
}

function closeLoginModal(){
  document.getElementById('loginModal').classList.remove('show');
}

function submitLogin(){
  const u = document.getElementById('loginUser').value.trim();
  const p = document.getElementById('loginPass').value;
  if(u === ADMIN_USERNAME && p === ADMIN_PASSWORD){
    sessionStorage.setItem('simaset_role','admin');
    closeLoginModal();
    enterAdminMode('admin');
    showToast('Berhasil masuk sebagai Admin');
  } else if(u === KADES_USERNAME && p === KADES_PASSWORD){
    sessionStorage.setItem('simaset_role','kades');
    closeLoginModal();
    enterAdminMode('kades');
    showToast('Berhasil masuk sebagai Kepala Desa');
  } else {
    document.getElementById('loginModalErr').textContent = 'Username atau kata sandi salah.';
  }
}

function enterAdminMode(role){
  currentRole = role; // 'admin' atau 'kades'
  document.body.classList.add('admin-mode');
  document.getElementById('adminNavGroup').style.display = 'block';
  document.getElementById('publicLoginBox').style.display = 'none';
  document.getElementById('adminStatusBox').style.display = 'block';
  document.getElementById('adminBanner').style.display = 'flex';

  const roleName = role === 'kades' ? 'Kepala Desa' : 'Admin';
  document.getElementById('adminStatusLabel').textContent = 'Mode ' + roleName + ' Aktif';
  document.getElementById('adminBannerRole').textContent = roleName;
  document.body.classList.toggle('kades-mode', role === 'kades');

  renderTable();
  renderHapusTable();
  renderHapusBadge();
}

function logoutAdmin(){
  currentRole = 'user';
  sessionStorage.removeItem('simaset_role');
  document.body.classList.remove('admin-mode', 'kades-mode');
  document.getElementById('adminNavGroup').style.display = 'none';
  document.getElementById('publicLoginBox').style.display = 'block';
  document.getElementById('adminStatusBox').style.display = 'none';
  document.getElementById('adminBanner').style.display = 'none';

  const adminOnlyViews = ['tambah','hapus'];
  const isOnAdminView = adminOnlyViews.some(v => document.getElementById('view-' + v).classList.contains('active'));
  if(isOnAdminView) switchView('dashboard');

  renderTable();
  renderHapusTable();
  renderHapusBadge();
  showToast('Berhasil logout');
}

/* ---------------- KATEGORI (DAFTAR ASET) ---------------- */

function renderCategoryCards(){
  const grid = document.getElementById('catGrid');
  const order = ['KIB A','KIB B','KIB C','KIB D','KIB E'];
  grid.innerHTML = order.map(kib => {
    const meta = KIB_META[kib];
    const items = assets.filter(a => a.kib === kib);
    const nilai = items.reduce((s,a)=> s + ((a.harga||0)*(a.jumlah||1)), 0);
    return `
      <button class="cat-card ${meta.cls}" onclick="openCategory('${kib}')">
        <div class="cat-icon"><svg class="ic" style="width:24px;height:24px;" viewBox="0 0 24 24">${meta.icon}</svg></div>
        <div class="cat-name">${meta.name}</div>
        <div class="cat-count">${items.length} aset · ${fmtRupiah(nilai)}</div>
        <span class="cat-arrow">→</span>
      </button>`;
  }).join('');
}

function showCategoryGrid(){
  currentKib = null;
  document.getElementById('daftarKategoriView').style.display = 'block';
  document.getElementById('daftarTabelView').style.display = 'none';
  renderCategoryCards();
}

function openCategory(kib){
  currentKib = kib;
  const meta = KIB_META[kib];
  document.getElementById('daftarKategoriView').style.display = 'none';
  document.getElementById('daftarTabelView').style.display = 'block';
  document.getElementById('breadcrumbCat').textContent = kibLabel(kib);
  document.getElementById('tabelKatTitle').textContent = kibLabel(kib);
  document.getElementById('tabelKatDesc').textContent = meta.desc;
  resetFilter();
  populateFilters();
  renderTable();
}

/* ---------------- FILTERS (dalam 1 kategori) ---------------- */

function populateFilters(){
  const inCat = assets.filter(a => a.kib === currentKib);
  const tahuns = [...new Set(inCat.map(a=>a.tahun))].filter(Boolean).sort((a,b)=>b-a);
  const caras = [...new Set(inCat.map(a=>a.caraPerolehan))].filter(Boolean);

  document.getElementById('fTahun').innerHTML =
    '<option value="">Semua</option>' + tahuns.map(t=>`<option value="${t}">${t}</option>`).join('');
  document.getElementById('fCara').innerHTML =
    '<option value="">Semua</option>' + caras.map(c=>`<option value="${c}">${c}</option>`).join('');
}

function getFiltered(){
  const search = document.getElementById('fSearch').value.toLowerCase();
  const tahun = document.getElementById('fTahun').value;
  const cara = document.getElementById('fCara').value;
  const kondisi = document.getElementById('fKondisi').value;
  return assets.filter(a=>{
    if(a.kib !== currentKib) return false;
    if(search && !(a.nama.toLowerCase().includes(search) || String(a.kodeBarang||'').toLowerCase().includes(search))) return false;
    if(tahun && String(a.tahun)!==tahun) return false;
    if(cara && a.caraPerolehan!==cara) return false;
    if(kondisi && a.keadaan!==kondisi) return false;
    return true;
  });
}

function resetFilter(){
  document.getElementById('fSearch').value = '';
  document.getElementById('fTahun').value = '';
  document.getElementById('fCara').value = '';
  document.getElementById('fKondisi').value = '';
}

/* ---------------- RENDER: STATS ---------------- */

function renderStats(){
  const total = assets.length;
  const totalNilai = assets.reduce((s,a)=> s + ((a.harga||0) * (a.jumlah||1)), 0);
  const baik = assets.filter(a=>a.keadaan==='Baik').length;
  const rusak = total - baik;
  const baikPct = total ? Math.round(baik/total*100) : 0;
  const rusakPct = total ? Math.round(rusak/total*100) : 0;

  document.getElementById('statTotalAset').textContent = total;
  document.getElementById('statTotalUnit').textContent = total + ' aset tercatat';
  document.getElementById('statTotalNilai').textContent = fmtRupiah(totalNilai);
  document.getElementById('statBaik').textContent = baik;
  document.getElementById('statBaikPct').textContent = baikPct + '% dari total aset';
  document.getElementById('statRusak').textContent = rusak;
  document.getElementById('statRusakPct').textContent = rusakPct + '% perlu tindak lanjut';
  const barBaik = document.getElementById('barBaik');
  const barRusak = document.getElementById('barRusak');
  if(barBaik) barBaik.style.width = baikPct + '%';
  if(barRusak) barRusak.style.width = rusakPct + '%';
}

/* ---------------- RENDER: CHARTS ---------------- */

let chartKondisi, chartKategori, chartTahun, chartPerolehan;
const BASE_CHART_OPTS = { responsive:true, maintainAspectRatio:false, animation:{ duration:400 } };

function renderCharts(){
  if(typeof Chart === 'undefined'){
    console.error('Chart.js gagal dimuat — cek koneksi internet, atau buka lewat Live Server (bukan double-click file).');
    document.querySelectorAll('.chart-box').forEach(box => {
      box.innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11.5px;color:var(--bad);padding:0 10px;">Chart.js gagal dimuat.<br>Cek koneksi internet, atau buka lewat Live Server / http-server.</div>';
    });
    return;
  }

  const baik = assets.filter(a=>a.keadaan==='Baik').length;
  const rusak = assets.length - baik;
  if(chartKondisi) chartKondisi.destroy();
  chartKondisi = new Chart(document.getElementById('chartKondisi'), {
    type:'doughnut',
    data:{ labels:['Baik','Kurang Baik'], datasets:[{ data:[baik,rusak], backgroundColor:['#2f8f5b','#c94a3a'], borderWidth:0 }]},
    options:{ ...BASE_CHART_OPTS, cutout:'62%', plugins:{ legend:{ position:'bottom', labels:{ font:{size:11}, boxWidth:10, usePointStyle:true } } } }
  });

  const kibCount = {};
  assets.forEach(a=>{ if(a.kib) kibCount[a.kib] = (kibCount[a.kib]||0) + 1; });
  const kibKeys = Object.keys(kibCount).sort();
  if(chartKategori) chartKategori.destroy();
  chartKategori = new Chart(document.getElementById('chartKategori'), {
    type:'pie',
    data:{ labels:kibKeys, datasets:[{ data:kibKeys.map(k=>kibCount[k]), backgroundColor:['#14361B','#7F9EEA','#EB5841','#c99a3d','#8a6fb0'], borderWidth:0 }]},
    options:{ ...BASE_CHART_OPTS, plugins:{ legend:{ position:'bottom', labels:{ font:{size:10.5}, boxWidth:10, usePointStyle:true } } } }
  });

  const tahunCount = {};
  assets.forEach(a=>{ if(a.tahun) tahunCount[a.tahun] = (tahunCount[a.tahun]||0) + 1; });
  const tahunKeys = Object.keys(tahunCount).sort();
  if(chartTahun) chartTahun.destroy();
  chartTahun = new Chart(document.getElementById('chartTahun'), {
    type:'bar',
    data:{ labels:tahunKeys, datasets:[{ data:tahunKeys.map(t=>tahunCount[t]), backgroundColor:'#7F9EEA', borderRadius:5, maxBarThickness:26 }]},
    options:{ ...BASE_CHART_OPTS, plugins:{ legend:{ display:false } }, scales:{ y:{ beginAtZero:true, ticks:{ precision:0, font:{size:10} } }, x:{ ticks:{ font:{size:10} } } } }
  });

  const cara = {};
  assets.forEach(a=>{ const k=a.caraPerolehan||'Lainnya'; cara[k] = (cara[k]||0) + ((a.harga||0)*(a.jumlah||1)); });
  const caraKeys = Object.keys(cara);
  if(chartPerolehan) chartPerolehan.destroy();
  chartPerolehan = new Chart(document.getElementById('chartPerolehan'), {
    type:'bar',
    data:{ labels:caraKeys, datasets:[{ data:caraKeys.map(c=>cara[c]), backgroundColor:['#14361B','#EB5841','#7F9EEA'], borderRadius:6, maxBarThickness:50 }]},
    options:{ ...BASE_CHART_OPTS, indexAxis:'y', plugins:{ legend:{ display:false }, tooltip:{ callbacks:{ label:(c)=>fmtRupiah(c.raw) } } }, scales:{ x:{ ticks:{ callback:(v)=>fmtRupiah(v), font:{size:10} } }, y:{ ticks:{ font:{size:11} } } } }
  });
}

/* ---------------- RENDER: TABLE ---------------- */

function renderTable(){
  if(!currentKib) return;
  const filtered = getFiltered();
  const tbody = document.getElementById('tableBody');
  document.getElementById('tableCount').textContent = filtered.length + ' aset ditemukan';

  if(filtered.length === 0){
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="big">Tidak ada aset ditemukan</div>Coba ubah atau reset filter di atas.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(a => `
    <tr>
      <td>${a.kodeBarang || '-'}</td>
      <td><b>${a.nama}</b>${a.merk && a.merk!=='-' ? '<br><span style="color:var(--ink-soft);font-size:11px;">'+a.merk+'</span>' : ''}</td>
      <td>${a.caraPerolehan||'-'}</td>
      <td>${a.tahun || '-'}</td>
      <td>${a.jumlah} ${a.satuan!=='-' ? a.satuan : ''}</td>
      <td>${fmtRupiah((a.harga||0)*(a.jumlah||1))}</td>
      <td><span class="cond-tag ${a.keadaan==='Baik' ? 'cond-baik' : 'cond-kurang'}">${a.keadaan}</span></td>
      <td style="max-width:150px;color:var(--ink-soft);">${a.keterangan==='-' ? '' : (a.keterangan||'')}</td>
      <td>${(currentRole==='admin' || currentRole==='kades') ? `
        <div class="row-actions">
          <button class="action-icon" title="Edit" onclick="openEditModal('${a.no}')">
            <svg class="ic" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
          </button>
          <button class="action-icon danger" title="Ajukan Penghapusan" onclick="openHapusForm('${a.no}')">
            <svg class="ic" viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/></svg>
          </button>
        </div>` : ''}
      </td>
    </tr>
  `).join('');
}

function downloadCSV(){
  const filtered = getFiltered();
  const header = ['Kode Barang','Nama','Kategori','Cara Perolehan','Tahun','Jumlah','Satuan','Nilai','Kondisi','Keterangan'];
  const rows = filtered.map(a => [a.kodeBarang, a.nama, a.kib, a.caraPerolehan, a.tahun, a.jumlah, a.satuan, a.harga, a.keadaan, a.keterangan]);
  const csv = header.join(';') + '\n' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(';')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'aset_' + currentKib.toLowerCase().replace(' ','_') + '.csv'; a.click();
  URL.revokeObjectURL(url);
}

/* ---------------- ADMIN: TAMBAH ASET ---------------- */

function addAsset(){
  const nama = document.getElementById('inNama').value.trim();
  if(!nama){ showToast('Nama barang wajib diisi', true); return; }

  const newItem = {
    no: 'new-' + Date.now(),
    kodeBarang: joinKode('in'),
    register: '-',
    nama,
    kib: document.getElementById('inKib').value,
    merk: document.getElementById('inMerk').value || '-',
    caraPerolehan: document.getElementById('inCara').value,
    tahun: parseInt(document.getElementById('inTahun').value) || new Date().getFullYear(),
    ukuran: document.getElementById('inUkuran').value || '-',
    satuan: document.getElementById('inSatuan').value || '-',
    keadaan: document.getElementById('inKondisi').value,
    jumlah: parseFloat(document.getElementById('inJumlah').value) || 1,
    harga: parseFloat(document.getElementById('inHarga').value) || 0,
    keterangan: document.getElementById('inKet').value || '-',
    lat: document.getElementById('inLat').value ? parseFloat(document.getElementById('inLat').value) : null,
    lng: document.getElementById('inLng').value ? parseFloat(document.getElementById('inLng').value) : null
  };

  assets.push(newItem);
  persistAssets();
  renderAll();
  clearForm();
  showToast('Aset "' + nama + '" berhasil ditambahkan');
}

function clearForm(){
  ['inNama','inMerk','inTahun','inUkuran','inSatuan','inHarga','inKet','inLat','inLng'].forEach(id => document.getElementById(id).value = '');
  [1,2,3,4,5].forEach(n => document.getElementById('inKode'+n).value = '');
  document.getElementById('inJumlah').value = 1;
  document.getElementById('inKib').value = 'KIB B';
  document.getElementById('inCara').value = 'Pembelian';
  document.getElementById('inKondisi').value = 'Baik';
}

/* ---------------- ADMIN: EDIT ASET (MODAL) ---------------- */

function openEditModal(no){
  const a = assets.find(x => String(x.no) === String(no));
  if(!a) return;
  editingAssetNo = no;
  document.getElementById('editModalCode').textContent = (a.kodeBarang||'-') + ' · ' + kibLabel(a.kib);
  splitKode('ed', a.kodeBarang);
  document.getElementById('edNama').value = a.nama || '';
  document.getElementById('edKib').value = a.kib || 'KIB B';
  document.getElementById('edMerk').value = a.merk==='-' ? '' : (a.merk||'');
  document.getElementById('edCara').value = a.caraPerolehan || 'Pembelian';
  document.getElementById('edTahun').value = a.tahun || '';
  document.getElementById('edUkuran').value = a.ukuran==='-' ? '' : (a.ukuran||'');
  document.getElementById('edSatuan').value = a.satuan==='-' ? '' : (a.satuan||'');
  document.getElementById('edJumlah').value = a.jumlah || 1;
  document.getElementById('edHarga').value = a.harga || 0;
  document.getElementById('edKondisi').value = a.keadaan || 'Baik';
  document.getElementById('edKet').value = a.keterangan==='-' ? '' : (a.keterangan||'');
  document.getElementById('edLat').value = a.lat != null ? a.lat : '';
  document.getElementById('edLng').value = a.lng != null ? a.lng : '';
  document.getElementById('editModal').classList.add('show');
}

function closeEditModal(){
  document.getElementById('editModal').classList.remove('show');
  editingAssetNo = null;
}

function saveEdit(){
  const a = assets.find(x => String(x.no) === String(editingAssetNo));
  if(!a) return;
  const nama = document.getElementById('edNama').value.trim();
  if(!nama){ showToast('Nama barang wajib diisi', true); return; }

  a.kodeBarang = joinKode('ed');
  a.nama = nama;
  a.kib = document.getElementById('edKib').value;
  a.merk = document.getElementById('edMerk').value || '-';
  a.caraPerolehan = document.getElementById('edCara').value;
  a.tahun = parseInt(document.getElementById('edTahun').value) || a.tahun;
  a.ukuran = document.getElementById('edUkuran').value || '-';
  a.satuan = document.getElementById('edSatuan').value || '-';
  a.jumlah = parseFloat(document.getElementById('edJumlah').value) || 1;
  a.harga = parseFloat(document.getElementById('edHarga').value) || 0;
  a.keadaan = document.getElementById('edKondisi').value;
  a.keterangan = document.getElementById('edKet').value || '-';
  const edLat = document.getElementById('edLat').value;
  const edLng = document.getElementById('edLng').value;
  a.lat = edLat ? parseFloat(edLat) : null;
  a.lng = edLng ? parseFloat(edLng) : null;

  persistAssets();
  closeEditModal();
  renderAll();
  if(currentKib) renderTable();
  showToast('Perubahan pada "' + nama + '" disimpan');
}

/* ---------------- ADMIN: PENGAJUAN PENGHAPUSAN ---------------- */

function openHapusForm(no){
  const a = assets.find(x => String(x.no) === String(no));
  if(!a) return;
  pendingDeleteAsset = a;
  activateView('hapus');
  document.getElementById('listHapusView').style.display = 'none';
  document.getElementById('formHapusView').style.display = 'block';
  document.getElementById('hpKode').value = a.kodeBarang || '-';
  document.getElementById('hpNama').value = a.nama;
  document.getElementById('hpKib').value = kibLabel(a.kib);
  document.getElementById('hpKondisi').value = a.keadaan;
  document.getElementById('hpAlasan').value = 'Rusak Berat';
  document.getElementById('hpTanggal').value = new Date().toISOString().slice(0,10);
  document.getElementById('hpCatatan').value = '';
}

function showHapusList(){
  document.getElementById('formHapusView').style.display = 'none';
  document.getElementById('listHapusView').style.display = 'block';
  pendingDeleteAsset = null;
  renderHapusTable();
}

function submitHapus(){
  if(!pendingDeleteAsset) return;
  requests.push({
    id: 'req-' + Date.now(),
    assetNo: pendingDeleteAsset.no,
    kodeBarang: pendingDeleteAsset.kodeBarang,
    nama: pendingDeleteAsset.nama,
    kib: pendingDeleteAsset.kib,
    alasan: document.getElementById('hpAlasan').value,
    tanggal: document.getElementById('hpTanggal').value,
    catatan: document.getElementById('hpCatatan').value || '-',
    status: 'Menunggu Persetujuan'
  });
  persistRequests();
  showToast('Pengajuan penghapusan "' + pendingDeleteAsset.nama + '" berhasil dikirim');
  showHapusList();
  renderHapusBadge();
}

function renderHapusBadge(){
  const pending = requests.filter(r => r.status === 'Menunggu Persetujuan').length;
  const badge = document.getElementById('navHapusBadge');
  if((currentRole === 'admin' || currentRole === 'kades') && pending > 0){
    badge.style.display = 'inline-block';
    badge.textContent = pending;
  } else {
    badge.style.display = 'none';
  }
}

function renderHapusTable(){
  const tbody = document.getElementById('hapusTableBody');
  document.getElementById('hapusCount').textContent = requests.length + ' pengajuan';
  if(requests.length === 0){
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="big">Belum ada pengajuan</div>Ajukan penghapusan lewat ikon 🗑 di tabel Daftar Aset.</div></td></tr>';
    return;
  }
  tbody.innerHTML = requests.slice().reverse().map(r => {
    const statusCls = r.status==='Disetujui' ? 'status-disetujui' : (r.status==='Ditolak' ? 'status-ditolak' : 'status-menunggu');
    let actions;
    if(r.status !== 'Menunggu Persetujuan'){
      actions = '<span style="color:var(--ink-soft);font-size:11.5px;">Selesai</span>';
    } else if(currentRole === 'kades'){
      actions = `
      <div class="row-actions">
        <button class="btn btn-forest" style="padding:5px 10px;font-size:11px;" onclick="decideHapus('${r.id}', 'Disetujui')">Setujui</button>
        <button class="btn btn-outline-bad" style="padding:5px 10px;font-size:11px;" onclick="decideHapus('${r.id}', 'Ditolak')">Tolak</button>
      </div>`;
    } else {
      actions = '<span style="color:var(--ink-soft);font-size:11.5px;">Menunggu Kepala Desa</span>';
    }
    return `
      <tr>
        <td>${r.kodeBarang || '-'}</td>
        <td><b>${r.nama}</b></td>
        <td>${r.alasan}</td>
        <td>${r.tanggal || '-'}</td>
        <td><span class="status-tag ${statusCls}">${r.status}</span></td>
        <td>${actions}</td>
      </tr>`;
  }).join('');
}

function decideHapus(id, decision){
  if(currentRole !== 'kades'){ showToast('Hanya Kepala Desa yang bisa menyetujui/menolak', true); return; }
  const req = requests.find(r => r.id === id);
  if(!req) return;
  req.status = decision;
  if(decision === 'Disetujui'){
    assets = assets.filter(a => String(a.no) !== String(req.assetNo));
    persistAssets();
  }
  persistRequests();
  renderHapusTable();
  renderHapusBadge();
  renderAll();
  showToast(decision === 'Disetujui' ? ('Aset "' + req.nama + '" telah dihapus') : ('Pengajuan "' + req.nama + '" ditolak'), decision==='Ditolak');
}

/* ---------------- PETA SEBARAN ASET ---------------- */

let leafletMap = null;
let mapMarkersLayer = null;
let pickLeafletMap = null;
let pickMarker = null;
let pickTargetPrefix = null; // 'in' atau 'ed' — form tujuan hasil pilih koordinat

function populateMapFilters(){
  const sel = document.getElementById('fPetaKib');
  const order = ['KIB A','KIB B','KIB C','KIB D','KIB E'];
  sel.innerHTML = '<option value="">Semua Kategori</option>' + order.map(k=>`<option value="${k}">${kibLabel(k)}</option>`).join('');
}

function initMap(){
  if(typeof L === 'undefined'){
    document.getElementById('mapContainer').innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center;color:var(--bad);font-size:12.5px;text-align:center;padding:0 20px;">Peta (Leaflet.js) gagal dimuat.<br>Cek koneksi internet, atau buka lewat Live Server / http-server.</div>';
    return;
  }
  if(!leafletMap){
    leafletMap = L.map('mapContainer').setView([-8.3517, 116.5324], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(leafletMap);
    mapMarkersLayer = L.layerGroup().addTo(leafletMap);
  } else {
    leafletMap.invalidateSize();
  }
  renderMapMarkers();
}

function makeDot(color){
  return L.divIcon({
    className: '',
    html: `<div style="width:16px;height:16px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);"></div>`,
    iconSize: [16,16], iconAnchor: [8,8]
  });
}

function renderMapMarkers(){
  if(!leafletMap || !mapMarkersLayer) return;
  mapMarkersLayer.clearLayers();

  const kib = document.getElementById('fPetaKib').value;
  const kondisi = document.getElementById('fPetaKondisi').value;
  const withCoord = assets.filter(a => a.lat != null && a.lng != null);
  const filtered = withCoord.filter(a=>{
    if(kib && a.kib !== kib) return false;
    if(kondisi && a.keadaan !== kondisi) return false;
    return true;
  });

  filtered.forEach(a => {
    const color = a.keadaan === 'Baik' ? '#2f8f5b' : '#c94a3a';
    const marker = L.marker([a.lat, a.lng], { icon: makeDot(color) });
    marker.bindPopup(`
      <div style="font-family:Inter,sans-serif;font-size:12.5px;min-width:160px;">
        <b>${a.nama}</b><br>
        <span style="color:#666;">${kibLabel(a.kib)}</span><br>
        Kondisi: <b style="color:${color};">${a.keadaan}</b><br>
        ${a.tahun ? 'Tahun: ' + a.tahun + '<br>' : ''}
        ${fmtRupiah((a.harga||0)*(a.jumlah||1))}
      </div>
    `);
    mapMarkersLayer.addLayer(marker);
  });

  document.getElementById('mapAssetCount').textContent = filtered.length;
  document.getElementById('mapTotalCount').textContent = assets.length;
}

/* ---------------- PICKER: AMBIL KOORDINAT DARI PETA ---------------- */

function pickOnMap(prefix){
  pickTargetPrefix = prefix; // 'in' (tambah) atau 'ed' (edit)
  document.getElementById('pickModal').classList.add('show');
  const existingLat = document.getElementById(prefix + 'Lat').value;
  const existingLng = document.getElementById(prefix + 'Lng').value;

  setTimeout(() => {
    if(typeof L === 'undefined'){
      document.getElementById('pickMapContainer').innerHTML = '<div style="height:100%;display:flex;align-items:center;justify-content:center;color:var(--bad);font-size:12px;text-align:center;padding:0 16px;">Peta gagal dimuat — cek koneksi internet.</div>';
      return;
    }
    const startLat = existingLat ? parseFloat(existingLat) : -8.3517;
    const startLng = existingLng ? parseFloat(existingLng) : 116.5324;

    if(!pickLeafletMap){
      pickLeafletMap = L.map('pickMapContainer').setView([startLat, startLng], 14);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
      }).addTo(pickLeafletMap);
      pickLeafletMap.on('click', (e) => setPickMarker(e.latlng.lat, e.latlng.lng));
    } else {
      pickLeafletMap.invalidateSize();
      pickLeafletMap.setView([startLat, startLng], 14);
    }
    if(existingLat && existingLng){
      setPickMarker(startLat, startLng);
    } else if(pickMarker){
      pickLeafletMap.removeLayer(pickMarker);
      pickMarker = null;
      document.getElementById('pickCoordLabel').textContent = 'Belum ada titik dipilih.';
    }
  }, 80);
}

function setPickMarker(lat, lng){
  if(pickMarker) pickLeafletMap.removeLayer(pickMarker);
  pickMarker = L.marker([lat, lng]).addTo(pickLeafletMap);
  document.getElementById('pickCoordLabel').innerHTML = 'Titik dipilih: <b>' + lat.toFixed(6) + ', ' + lng.toFixed(6) + '</b>';
  pickMarker._chosenLat = lat;
  pickMarker._chosenLng = lng;
}

function closePickModal(){
  document.getElementById('pickModal').classList.remove('show');
}

function confirmPick(){
  if(!pickMarker){ showToast('Klik dulu titik lokasinya di peta', true); return; }
  document.getElementById(pickTargetPrefix + 'Lat').value = pickMarker._chosenLat.toFixed(6);
  document.getElementById(pickTargetPrefix + 'Lng').value = pickMarker._chosenLng.toFixed(6);
  closePickModal();
  showToast('Koordinat berhasil diambil dari peta');
}

/* ---------------- INIT ---------------- */

function renderAll(){
  renderStats();
  renderCharts();
  renderCategoryCards();
  if(currentKib) renderTable();
  renderHapusBadge();
}

document.addEventListener('DOMContentLoaded', () => {
  initData();
  const savedRole = sessionStorage.getItem('simaset_role');
  if(savedRole === 'admin' || savedRole === 'kades'){
    enterAdminMode(savedRole);
  }
  document.getElementById('editModal').addEventListener('click', (e) => {
    if(e.target.id === 'editModal') closeEditModal();
  });
  document.getElementById('loginModal').addEventListener('click', (e) => {
    if(e.target.id === 'loginModal') closeLoginModal();
  });
  document.getElementById('pickModal').addEventListener('click', (e) => {
    if(e.target.id === 'pickModal') closePickModal();
  });
});
