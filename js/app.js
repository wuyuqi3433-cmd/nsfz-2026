let allRecords = [], currentCat = 'all', currentRegion = '', currentClass = '', currentNameSearch = '', currentUniSearch = '';
let map = null, mapMarkers = [], geoCache = {};

async function init() {
  try {
    bindEvents();
    // 身份验证关卡：未通过则显示关卡，不继续加载
    if (!isGatePassed()) {
      showGate();
      document.getElementById('loading').style.display = 'none';
      return;
    }
    await runMainFlow();
  } catch(e) { console.error('初始化错误:', e); alert('初始化失败: ' + e.message); }
}

async function runMainFlow() {
  try {
    document.getElementById('loading').style.display = 'block';
    document.getElementById('gateModal').style.display = 'none';
    // 使用须知（每次进入都弹，需点按钮关闭）
    await showNotice();
    const ok = await initCloudBase();
    if (!ok) { alert('云数据库初始化失败，请检查config.js配置'); return; }
    await anonymousLogin();
    await loadRecords();
    loadBlessings();
    initMap();
  } catch(e) { console.error('主流程错误:', e); alert('初始化失败: ' + e.message); }
  finally {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('content').style.display = 'block';
  }
}

// ==================== 身份验证关卡 ====================
function isGatePassed() {
  return localStorage.getItem('nfsz_gate') === 'passed';
}

function showGate() {
  var modal = document.getElementById('gateModal');
  var input = document.getElementById('gateInput');
  if (modal) modal.style.display = 'flex';
  if (input) { input.value = ''; input.focus(); }
}

function bindGate() {
  var submit = document.getElementById('gateSubmit');
  var input = document.getElementById('gateInput');
  if (!submit || !input) return;
  submit.addEventListener('click', checkGateAnswer);
  input.addEventListener('keydown', function(e) { if (e.key === 'Enter') checkGateAnswer(); });
}

async function checkGateAnswer() {
  var input = document.getElementById('gateInput');
  var err = document.getElementById('gateError');
  var val = (input.value || '').trim();
  // 答案只在服务端校验，前端不再持有
  try {
    const res = await apiCall({action: 'gate', answer: val});
    if (res.pass) {
      localStorage.setItem('nfsz_gate', 'passed');
      err.style.display = 'none';
      runMainFlow();
      return;
    }
  } catch (e) {
    err.textContent = '验证服务异常，请稍后重试';
    err.style.display = 'block';
    return;
  }
  err.textContent = '答案不正确，请重试';
  err.style.display = 'block';
  input.value = '';
  input.focus();
}

function bindEvents() {
  // 筛选按钮
  document.querySelectorAll('.btn-pill').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.btn-pill').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); currentCat = b.dataset.cat; currentRegion = '';
    updateRegionDropdown(); applyFilters(); updateMapMarkers();
  }));
  document.getElementById('regionFilter').addEventListener('change', function(e) {
    currentRegion = e.target.value;
    applyFilters();
    updateMapMarkers();
    // 选中具体地区时，地图聚焦到该城市
    if (currentRegion) focusLocation(currentRegion);
  });
  document.getElementById('classFilter').addEventListener('change', function(e) {
    currentClass = e.target.value;
    applyFilters(); updateMapMarkers();
  });
  // 名单区域姓名搜索框
  document.getElementById('nameSearchInput').addEventListener('input', function(e) {
    currentNameSearch = e.target.value.trim();
    applyFilters();
    updateMapMarkers();
  });
  // 名单区域院校搜索框
  document.getElementById('uniSearchInput').addEventListener('input', function(e) {
    currentUniSearch = e.target.value.trim();
    applyFilters();
    updateMapMarkers();
  });
  // 提交表单
  document.getElementById('fabBtn').addEventListener('click', openModal);
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('submitModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
  document.getElementById('detailModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeDetail(); });
  // 使用须知：只能点按钮关闭
  document.getElementById('noticeEnterBtn').addEventListener('click', function() {
    document.getElementById('noticeModal').style.display = 'none';
  });
  document.getElementById('submitForm').addEventListener('submit', handleSubmit);
  document.querySelectorAll('input[name="category"]').forEach(r => r.addEventListener('change', toggleCategory));
  document.getElementById('inputProvince').addEventListener('change', onProvinceChange);
  document.getElementById('inputUniSearch').addEventListener('input', onUniSearch);
  document.addEventListener('click', e => { if (!e.target.closest('.form-group')) document.getElementById('uniDropdown').style.display = 'none'; });
  // 卡片点击 → 打开详情页
  document.getElementById('cardGrid').addEventListener('click', function(e) {
    var card = e.target.closest('.card');
    if (!card) return;
    var id = card.dataset.id;
    if (id) openDetail(id);
  });
  initProvinces();
  bindBlessingEvents();
  bindThemeToggle();
  bindGate();
  bindFeedback();
}

function bindThemeToggle() {
  var btn = document.getElementById('themeToggle');
  if (!btn) return;
  var html = document.documentElement;
  btn.textContent = html.getAttribute('data-theme') === 'dark' ? '\uD83C\uDF15' : '\uD83C\uDF19';
  btn.addEventListener('click', function(e) {
    var isDark = html.getAttribute('data-theme') === 'dark';
    var newTheme = isDark ? 'light' : 'dark';
    animateThemeSwitch(function() {
      html.setAttribute('data-theme', newTheme);
      localStorage.setItem('nfsz_theme', newTheme);
      btn.textContent = isDark ? '\uD83C\uDF19' : '\uD83C\uDF15';
      setMapStyle(newTheme === 'dark');
    }, e);
  });
}

// 用 View Transition API 做主题切换过渡：新主题从点击位置以圆形展开
function animateThemeSwitch(apply, evt) {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) {
    apply();
    return;
  }
  var x = '50%', y = '50%';
  if (evt && evt.clientX != null && evt.clientY != null) {
    x = evt.clientX + 'px'; y = evt.clientY + 'px';
  }
  document.documentElement.style.setProperty('--theme-x', x);
  document.documentElement.style.setProperty('--theme-y', y);
  document.startViewTransition(apply);
}

function setMapStyle(isDark) {
  if (map && map.setMapStyle) {
    map.setMapStyle(isDark ? 'amap://styles/dark' : 'amap://styles/light');
  }
}

async function loadRecords() {
  allRecords = await getAllRecords();
  updateStats(); populateFilters(); applyFilters(); updateMapMarkers();
}

let statsAnimated = false;

function animateNumber(el, target, duration) {
  duration = duration || 800;
  const start = Number(el.textContent || 0) || 0;
  if (start === target) return;
  const startTime = performance.now();
  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(start + (target - start) * eased);
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

function updateStats() {
  const t = allRecords.length, d = allRecords.filter(r => r.category === 'domestic').length, i = allRecords.filter(r => r.category === 'international').length;
  if (!statsAnimated) {
    animateNumber(document.getElementById('statTotal'), t);
    animateNumber(document.getElementById('statDomestic'), d);
    animateNumber(document.getElementById('statIntl'), i);
    statsAnimated = true;
  } else {
    document.getElementById('statTotal').textContent = t;
    document.getElementById('statDomestic').textContent = d;
    document.getElementById('statIntl').textContent = i;
  }
}

function populateFilters() {
  const dRegions = [...new Set(allRecords.filter(r => r.category === 'domestic').map(r => r.province).filter(Boolean))].sort();
  const iRegions = [...new Set(allRecords.filter(r => r.category === 'international').map(r => r.country).filter(Boolean))].sort();
  window._dRegions = dRegions; window._iRegions = iRegions;
  updateRegionDropdown();
  const classes = [...new Set(allRecords.map(r => r.class))].sort((a, b) => a - b);
  const sel = document.getElementById('classFilter');
  sel.innerHTML = '<option value="">全部班级</option>';
  classes.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c + '班'; sel.appendChild(o); });
}

function updateRegionDropdown() {
  const sel = document.getElementById('regionFilter'); const cur = sel.value;
  sel.innerHTML = '<option value="">全部地区</option>';
  let regions = [];
  if (currentCat === 'domestic') regions = window._dRegions || [];
  else if (currentCat === 'international') regions = window._iRegions || [];
  else regions = [...new Set([...(window._dRegions||[]), ...(window._iRegions||[])])];
  regions.forEach(r => { const o = document.createElement('option'); o.value = r; o.textContent = r; sel.appendChild(o); });
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
  else { sel.value = ''; currentRegion = ''; }
}

function applyFilters() {
  let f = [...allRecords];
  if (currentCat !== 'all') f = f.filter(r => r.category === currentCat);
  if (currentRegion) {
    if (currentCat === 'domestic') f = f.filter(r => r.province === currentRegion);
    else if (currentCat === 'international') f = f.filter(r => r.country === currentRegion);
    else f = f.filter(r => r.province === currentRegion || r.country === currentRegion);
  }
  if (currentClass) f = f.filter(r => r.class === Number(currentClass));
  // 姓名搜索（模糊匹配）
  if (currentNameSearch) f = f.filter(function(r) {
    return r.name && r.name.indexOf(currentNameSearch) !== -1;
  });
  // 院校搜索（模糊匹配）
  if (currentUniSearch) f = f.filter(function(r) {
    return r.university && r.university.indexOf(currentUniSearch) !== -1;
  });
  // 按班级升序排列
  f.sort(function(a, b) { return (a.class || 0) - (b.class || 0); });
  render(f);
}

function maskName(name) {
  if (!name) return '';
  const len = name.length;
  if (len <= 1) return name;
  if (len === 2) return name[0] + '＊';
  if (len === 3) return name[0] + '＊' + name[2];
  return name[0] + '＊＊' + name[len - 1];
}

function render(records) {
  const grid = document.getElementById('cardGrid'); const empty = document.getElementById('emptyState');
  document.getElementById('resultCount').textContent = records.length ? '共 ' + records.length + ' 条记录' : '';
  if (!records.length) { grid.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  grid.innerHTML = records.map(r => {
    const badge = r.category === 'domestic' ? '<span class="badge badge-domestic">&#x1F1E8;&#x1F1F3; 国内</span>' : '<span class="badge badge-intl">&#x1F30D; 国外</span>';
    const loc = r.category === 'domestic' ? r.province : r.country;
    return '<div class="card" data-id="' + (r.id || '') + '" data-loc="' + esc(loc) + '" data-fullname="' + esc(r.name) + '"><div class="card-name">' + esc(maskName(r.name)) + '</div><span class="card-class">' + r.class + '班</span><div class="card-uni">' + esc(r.university) + '</div><div class="card-location">' + esc(loc) + '</div>' + badge + '</div>';
  }).join('');
}

function esc(s) { if (!s) return ''; const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

// 全部院校集合（用于"仅限名单内"校验，惰性构建以规避脚本加载顺序问题）
let _allUniversitiesCache = null;
function getAllUniversities() {
  if (_allUniversitiesCache) return _allUniversitiesCache;
  const set = new Set();
  for (const prov in UNIVERSITIES_BY_PROVINCE) {
    (UNIVERSITIES_BY_PROVINCE[prov] || []).forEach(u => set.add(u));
  }
  _allUniversitiesCache = set;
  return set;
}

function getUniversitiesByProvince(prov) {
  return UNIVERSITIES_BY_PROVINCE[prov] || [];
}

function isUniversityInList(name) {
  return getAllUniversities().has(name);
}

// ==================== 表单模块 ====================

function initProvinces() {
  const sel = document.getElementById('inputProvince');
  sel.innerHTML = '<option value="">请选择省份</option>';
  getAllProvinces().forEach(p => { const o = document.createElement('option'); o.value = p; o.textContent = p; sel.appendChild(o); });
}

function onProvinceChange() {
  document.getElementById('inputUniSearch').value = ''; document.getElementById('inputUniversity').value = ''; document.getElementById('uniDropdown').style.display = 'none';
}

function onUniSearch() {
  const q = this.value.trim(); const prov = document.getElementById('inputProvince').value; const dd = document.getElementById('uniDropdown');
  if (!q) { dd.style.display = 'none'; return; }
  let unis;
  if (prov) {
    unis = getUniversitiesByProvince(prov).filter(u => u.includes(q));
  } else {
    // 未选省份时跨省份搜索名单内全部院校
    unis = [];
    for (const p in UNIVERSITIES_BY_PROVINCE) {
      UNIVERSITIES_BY_PROVINCE[p].forEach(u => { if (u.includes(q)) unis.push(u); });
    }
  }
  unis = Array.from(new Set(unis)).slice(0, 30);
  if (!unis.length) {
    dd.innerHTML = '<div class="uni-dropdown-empty">未找到匹配院校，只能填写名单内的院校</div>';
    dd.style.display = 'block';
    return;
  }
  dd.innerHTML = unis.map(u => '<div class="uni-dropdown-item" data-uni="' + esc(u) + '">' + esc(u) + '</div>').join('');
  dd.style.display = 'block';
  dd.querySelectorAll('.uni-dropdown-item').forEach(el => el.addEventListener('click', function() {
    document.getElementById('inputUniSearch').value = this.dataset.uni; document.getElementById('inputUniversity').value = this.dataset.uni; dd.style.display = 'none';
  }));
}

function toggleCategory() {
  const cat = document.querySelector('input[name="category"]:checked').value;
  document.getElementById('domesticFields').style.display = cat === 'domestic' ? 'block' : 'none';
  document.getElementById('intlFields').style.display = cat === 'international' ? 'block' : 'none';
}

function openModal() {
  document.getElementById('submitForm').reset();
  const fm = document.getElementById('formMsg'); fm.className = 'form-msg'; fm.textContent = '';
  document.getElementById('uniDropdown').style.display = 'none';
  document.getElementById('domesticFields').style.display = 'block'; document.getElementById('intlFields').style.display = 'none';
  document.querySelector('input[name="category"][value="domestic"]').checked = true;
  document.getElementById('submitModal').style.display = 'flex';
}

function closeModal() { document.getElementById('submitModal').style.display = 'none'; }

// ==================== 详情页模块 ====================

function openDetail(id) {
  var r = allRecords.find(function(x) { return String(x.id) === String(id); });
  if (!r) return;
  var contacts = typeof r.contacts === 'string' ? (function() {
    try { return JSON.parse(r.contacts || '{}'); } catch(e) { return {}; }
  })() : (r.contacts || {});
  var loc = r.category === 'domestic' ? (r.province || '') : (r.country || '');
  var badge = r.category === 'domestic'
    ? '<span class="badge badge-domestic">&#x1F1E8;&#x1F1F3; 国内</span>'
    : '<span class="badge badge-intl">&#x1F30D; 国外</span>';

  var rows = '';
  rows += detailRow('班级', r.class + '班');
  rows += detailRow('录取院校', r.university);
  rows += detailRow('去向类别', badge, true);
  rows += detailRow('所在地区', loc);
  if (contacts.wechat) rows += detailRow('微信', contacts.wechat);
  if (contacts.qq) rows += detailRow('QQ', contacts.qq);
  if (contacts.phone) rows += detailRow('手机', contacts.phone);
  if (r.created_at) rows += detailRow('提交时间', new Date(r.created_at).toLocaleString());

  // 判断是否为本人提交的记录
  var isOwner = !!r.submitter_id && !!getSubmitterId() && String(r.submitter_id) === String(getSubmitterId());

  var html =
    '<div class="detail-card">' +
      '<button class="detail-close" id="detailClose">&times;</button>' +
      '<div class="detail-name">' + esc(r.name) + '</div>' +
      '<div class="detail-body">' + rows + '</div>' +
      (isOwner ? '<button class="btn-submit detail-revoke-btn" data-id="' + esc(r.id) + '">撤回我的信息</button>' : '') +
      '<button class="btn-submit detail-map-btn" data-loc="' + esc(loc) + '">📍 在地图中查看</button>' +
    '</div>';

  var modal = document.getElementById('detailModal');
  modal.innerHTML = html;
  modal.style.display = 'flex';

  document.getElementById('detailClose').addEventListener('click', closeDetail);
  modal.querySelector('.detail-map-btn').addEventListener('click', function() {
    var l = this.dataset.loc;
    closeDetail();
    if (l) focusLocation(l);
    // 滚动到地图
    var mapSec = document.getElementById('mapSection');
    if (mapSec) mapSec.scrollIntoView({ behavior: 'smooth' });
  });
  // 撤回按钮（仅本人可见）
  var revokeBtn = modal.querySelector('.detail-revoke-btn');
  if (revokeBtn) {
    revokeBtn.addEventListener('click', function() {
      if (!confirm('确定撤回你的提交吗？撤回后该记录将从网站中删除，且不可恢复。')) return;
      var rid = this.dataset.id;
      this.textContent = '撤回中...';
      this.disabled = true;
      deleteRecord(rid).then(function() {
        closeDetail();
        loadRecords();
        alert('已成功撤回你的提交。');
      }).catch(function(err) {
        alert('撤回失败：' + err.message);
        revokeBtn.textContent = '撤回我的信息';
        revokeBtn.disabled = false;
      });
    });
  }
}

function detailRow(label, value, isHtml) {
  return '<div class="detail-row"><span class="detail-label">' + label + '</span>' +
    '<span class="detail-value">' + (isHtml ? value : esc(value)) + '</span></div>';
}

function closeDetail() {
  var modal = document.getElementById('detailModal');
  modal.style.display = 'none';
  modal.innerHTML = '';
}

// ==================== 意见反馈 ====================
function bindFeedback() {
  var btn = document.getElementById('feedbackSend');
  if (!btn) return;
  btn.addEventListener('click', submitFeedback);
  document.getElementById('feedbackContent').addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submitFeedback();
  });
}

async function submitFeedback() {
  var content = (document.getElementById('feedbackContent').value || '').trim();
  var contact = (document.getElementById('feedbackContact').value || '').trim();
  var msg = document.getElementById('feedbackMsg');
  if (!content) {
    msg.textContent = '请填写反馈内容';
    msg.className = 'feedback-msg error';
    msg.style.display = 'block';
    return;
  }
  if (content.length > 500) {
    msg.textContent = '反馈内容最多 500 字';
    msg.className = 'feedback-msg error';
    msg.style.display = 'block';
    return;
  }
  var btn = document.getElementById('feedbackSend');
  btn.disabled = true; btn.textContent = '提交中...';
  try {
    await SB.post('/rest/v1/feedback', { content: content, contact: contact });
    document.getElementById('feedbackContent').value = '';
    document.getElementById('feedbackContact').value = '';
    msg.textContent = '反馈已提交，感谢你的建议！';
    msg.className = 'feedback-msg success';
    msg.style.display = 'block';
  } catch (e) {
    msg.textContent = '提交失败：' + (e.message || '网络错误');
    msg.className = 'feedback-msg error';
    msg.style.display = 'block';
  } finally {
    btn.disabled = false; btn.textContent = '提交反馈';
    setTimeout(function() { msg.style.display = 'none'; }, 3000);
  }
}

async function handleSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('inputName').value.trim();
  const cls = document.getElementById('inputClass').value;
  const cat = document.querySelector('input[name="category"]:checked').value;
  const province = document.getElementById('inputProvince').value;
  const uni = cat === 'domestic' ? document.getElementById('inputUniversity').value.trim() : document.getElementById('inputIntlUni').value.trim();
  const country = cat === 'domestic' ? '' : document.getElementById('inputCountry').value.trim();
  const wechat = document.getElementById('inputWechat').value.trim();
  const qq = document.getElementById('inputQQ').value.trim();
  const phone = document.getElementById('inputPhone').value.trim();
  const consent = document.getElementById('inputConsent').checked;

  if (!name || !cls || !uni) { showFormMsg('请填写姓名、班级和录取院校', true); return; }
  if (cat === 'domestic' && !province) { showFormMsg('请选择省份', true); return; }
  if (cat === 'international' && !country) { showFormMsg('请输入国家/地区', true); return; }
  if (!consent) { showFormMsg('请先同意公开信息', true); return; }
  // 国内院校仅限名单内，名单外的不允许填写
  if (cat === 'domestic' && !isUniversityInList(uni)) {
    showFormMsg('只能填写名单内的院校，请从下拉列表中选择', true);
    return;
  }

  document.getElementById('formSubmitBtn').disabled = true; document.getElementById('formSubmitBtn').textContent = '提交中...';
  try {
    await submitRecord({name, class: Number(cls), category: cat, university: uni, country, province, contacts: {wechat, qq, phone}});
    closeModal();
    const toast = document.getElementById('successToast');
    toast.style.display = 'block'; setTimeout(() => { toast.style.display = 'none'; }, 3000);
    await loadRecords();
  } catch (err) {
    console.error('提交失败:', err);
    showFormMsg(err.message || '提交失败，请检查网络连接', true);
  } finally {
    document.getElementById('formSubmitBtn').disabled = false; document.getElementById('formSubmitBtn').textContent = '提交';
  }
}

function showFormMsg(msg, isError) {
  const el = document.getElementById('formMsg');
  el.textContent = msg; el.className = 'form-msg' + (isError ? ' error' : ' success');
}

// ==================== 地图模块（高德 JS API 2.0）====================

function initMap() {
  var mapEl = document.getElementById('mapContainer');
  if (!mapEl) return;

  var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  map = new AMap.Map('mapContainer', {
    zoom: 3,
    center: [108, 35],
    mapStyle: isDark ? 'amap://styles/dark' : 'amap://styles/light',
    resizeEnable: true,
    touchZoom: true,
    dragEnable: true,
    zoomEnable: true,
    scrollWheel: true,
    doubleClickZoom: true
  });

  updateMapMarkers();
}

// 高德地图坐标（中国境内用 GCJ-02，海外用 WGS-84 近似）
const LOCATION_COORDS = {
  '北京市':[116.4,39.9], '天津市':[117.2,39.1], '上海市':[121.5,31.2], '重庆市':[106.5,29.6],
  '江苏省':[118.8,32.1], '浙江省':[120.2,30.3], '广东省':[113.3,23.1], '福建省':[119.3,26.1],
  '湖北省':[114.3,30.6], '湖南省':[113.0,28.2], '山东省':[117.0,36.7], '河南省':[113.7,34.8],
  '安徽省':[117.3,31.9], '四川省':[104.1,30.7], '陕西省':[108.9,34.3], '辽宁省':[123.4,41.8],
  '江西省':[115.9,28.7], '河北省':[114.5,38.0], '山西省':[112.6,37.9], '吉林省':[125.3,43.9],
  '黑龙江省':[126.5,45.8], '广西壮族自治区':[108.4,22.8], '云南省':[102.7,25.0],
  '贵州省':[106.7,26.6], '甘肃省':[103.8,36.1], '内蒙古自治区':[111.8,40.8],
  '新疆维吾尔自治区':[87.6,43.8], '海南省':[110.3,20.0], '西藏自治区':[91.1,29.7],
  '宁夏回族自治区':[106.3,38.5], '青海省':[101.8,36.6],
  '香港特别行政区':[114.2,22.3], '澳门特别行政区':[113.5,22.2], '台湾地区':[121.5,25.0],
  '美国':[-98.5,39.8], '英国':[-3.2,54.7], '加拿大':[-106.3,56.1], '澳大利亚':[133.8,-25.3],
  '日本':[138.3,36.2], '韩国':[127.8,35.9], '新加坡':[103.8,1.35], '法国':[2.2,46.6],
  '德国':[10.5,51.2], '意大利':[12.6,41.9], '荷兰':[5.3,52.1], '瑞士':[8.2,46.8],
  '瑞典':[18.6,60.1], '新西兰':[174.9,-40.9], '马来西亚':[101.9,4.2], '泰国':[100.9,15.9],
  '俄罗斯':[105.3,61.5], '西班牙':[-3.7,40.5], '挪威':[8.5,60.5], '丹麦':[9.5,56.3],
  '芬兰':[25.7,61.9], '比利时':[4.5,50.5], '奥地利':[14.6,47.5], '爱尔兰':[-8.2,53.1],
  '阿联酋':[54.4,24.5], '印度':[79.0,20.6], '巴西':[-51.9,-14.2], '阿根廷':[-63.6,-38.4],
  '墨西哥':[-102.5,23.6], '智利':[-71.5,-35.7], '南非':[22.9,-30.6], '埃及':[30.8,26.8],
  '沙特阿拉伯':[45.1,23.9], '卡塔尔':[51.2,25.4], '以色列':[34.9,31.0], '土耳其':[35.2,38.9],
  '波兰':[19.1,51.9], '捷克':[15.5,49.8], '匈牙利':[19.5,47.2], '葡萄牙':[-8.2,39.4],
  '希腊':[21.8,39.1], '越南':[108.3,14.1], '印度尼西亚':[113.9,-0.8], '菲律宾':[121.8,12.9],
  '纽约':[-74.0,40.7], '洛杉矶':[-118.2,34.1], '旧金山':[-122.4,37.8], '波士顿':[-71.1,42.4],
  '芝加哥':[-87.6,41.9], '伦敦':[-0.1,51.5], '多伦多':[-79.4,43.7], '温哥华':[-123.1,49.3],
  '悉尼':[151.2,-33.9], '墨尔本':[145.0,-37.8], '东京':[139.7,35.7], '首尔':[127.0,37.6],
  '巴黎':[2.3,48.9], '柏林':[13.4,52.5], '慕尼黑':[11.6,48.1], '苏黎世':[8.5,47.4],
  '香港':[114.2,22.3], '新加坡市':[103.8,1.35]
};

function getCoordsForLocation(loc) {
  if (!loc) return null;
  // 直接匹配
  if (LOCATION_COORDS[loc]) return LOCATION_COORDS[loc];
  // 模糊匹配
  for (var key in LOCATION_COORDS) {
    if (loc.indexOf(key) !== -1 || key.indexOf(loc) !== -1) return LOCATION_COORDS[key];
  }
  return null;
}

function groupRecordsByLocation(records) {
  var groups = {};
  records.forEach(function(r) {
    var loc = r.category === 'domestic' ? (r.province || '未知') : (r.country || '未知');
    if (!groups[loc]) groups[loc] = [];
    groups[loc].push(r);
  });
  return groups;
}

function updateMapMarkers() {
  if (!map) return;

  // 清除旧标记
  if (mapMarkers.length) {
    map.remove(mapMarkers);
    mapMarkers = [];
  }

  var filtered = getFilteredRecords();
  var groups = groupRecordsByLocation(filtered);
  var allMarkers = [];
  var infoWindows = [];

  Object.keys(groups).forEach(function(loc) {
    var records = groups[loc];
    var coords = getCoordsForLocation(loc);
    if (!coords) return;

    var count = records.length;
    // 圆大小：8~24px
    var radius = Math.min(8 + count * 2, 24);

    // 构建信息窗口内容
    var listHtml = records.map(function(r) {
      var uni = esc(r.university);
      var badge = r.category === 'domestic'
        ? '<span style="color:#1e40af;font-size:11px">国内</span>'
        : '<span style="color:#9d174d;font-size:11px">国外</span>';
      return '<div style="padding:5px 0;border-bottom:1px solid #f0f0f0;font-size:13px">'
        + '<strong>' + esc(r.name) + '</strong> · ' + r.class + '班 · ' + uni
        + ' · ' + badge + '</div>';
    }).join('');

    var content = '<div style="min-width:200px;max-width:340px;max-height:280px;overflow-y:auto;padding:4px 0">'
      + '<h3 style="margin:0 0 10px;color:#1a8a4a;font-size:15px">' + esc(loc) + '（' + count + '人）</h3>'
      + listHtml
      + '</div>';

    // 创建标记（用圆形 DOM 模拟）
    var markerEl = document.createElement('div');
    markerEl.className = 'amap-marker-custom';
    markerEl.style.cssText = 'width:' + (radius * 2) + 'px;height:' + (radius * 2) + 'px;'
      + 'border-radius:50%;background:rgba(26,138,74,0.85);border:2px solid #fff;'
      + 'box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer;'
      + 'display:flex;align-items:center;justify-content:center;'
      + 'color:#fff;font-size:' + Math.max(10, radius - 2) + 'px;font-weight:700;';

    if (radius >= 14) {
      markerEl.textContent = count;
    }

    var marker = new AMap.Marker({
      position: new AMap.LngLat(coords[0], coords[1]),
      content: markerEl,
      offset: new AMap.Pixel(-radius, -radius),
      zIndex: 100 + count
    });

    var infoWindow = new AMap.InfoWindow({
      content: content,
      offset: new AMap.Pixel(0, -radius - 8),
      closeWhenClickMap: true
    });

    marker.on('click', function() {
      infoWindows.forEach(function(iw) { iw.close(); });
      infoWindow.open(map, marker.getPosition());
    });

    // 移动端触摸优化
    marker.on('touchstart', function(e) {
      infoWindows.forEach(function(iw) { iw.close(); });
      infoWindow.open(map, marker.getPosition());
    });

    map.add(marker);
    allMarkers.push(marker);
    infoWindows.push(infoWindow);
  });

  mapMarkers = allMarkers;

  // 自适应视野
  if (allMarkers.length > 0) {
    map.setFitView(allMarkers, false, [60, 60, 60, 60]);
  }
}

function getFilteredRecords() {
  let f = [...allRecords];
  if (currentCat !== 'all') f = f.filter(r => r.category === currentCat);
  if (currentRegion) {
    if (currentCat === 'domestic') f = f.filter(r => r.province === currentRegion);
    else if (currentCat === 'international') f = f.filter(r => r.country === currentRegion);
    else f = f.filter(r => r.province === currentRegion || r.country === currentRegion);
  }
  if (currentClass) f = f.filter(r => r.class === Number(currentClass));
  return f;
}

// 点击卡片 → 聚焦城市
function focusLocation(loc) {
  if (!map) return;
  var coords = getCoordsForLocation(loc);
  if (!coords) return;

  // 平滑动画飞到目标城市（zoom=9 城市级）
  map.setZoomAndCenter(9, [coords[0], coords[1]], false, 600);

  // 找到对应标记并弹出信息窗口
  setTimeout(function() {
    var found = false;
    for (var i = 0; i < mapMarkers.length; i++) {
      var pos = mapMarkers[i].getPosition();
      // 用坐标匹配（容差 0.01°）
      if (Math.abs(pos.lng - coords[0]) < 0.01 && Math.abs(pos.lat - coords[1]) < 0.01) {
        mapMarkers[i].emit('click');
        found = true;
        break;
      }
    }
    if (!found) {
      // 如果没找到匹配标记，至少滚动到地图位置
      console.log('[MAP] 未找到 ' + loc + ' 的标记，已定位到城市坐标');
    }
  }, 700);
}

document.addEventListener('DOMContentLoaded', init);
