// ==================== 毕业祝福墙（匿名弹幕）====================
// 仅读取 content 字段，不收集任何身份信息；提交时不携带 submitter_id

let blessingCache = [];

// 数据表尚未建立 / 暂无数据时，用于预览弹幕样式的示例内容
const BLESSING_SAMPLE = [
  '愿我们此去前程似锦，再相逢依旧如故。',
  '无论去往何方，附中永远是我们的家。',
  '祝同窗们大学生活精彩纷呈，所愿皆成。',
  '嚼得菜根，做得大事，永远的附中人。',
  '愿山河远阔，人间烟火，皆如你所愿。',
  '毕业快乐，后会有期！',
  '愿你在远方也成为别人的光。',
  '山水万程，皆要好运。'
];

function bindBlessingEvents() {
  const send = document.getElementById('blessingSend');
  const input = document.getElementById('blessingInput');
  if (!send || !input) return;
  send.addEventListener('click', submitBlessing);
  input.addEventListener('keydown', function(e) { if (e.key === 'Enter') submitBlessing(); });
}

async function loadBlessings() {
  const container = document.getElementById('danmakuContainer');
  if (!container) return;
  try {
    const data = await SB.get('/rest/v1/blessings?select=content,created_at&order=created_at.desc&limit=200');
    blessingCache = (data || []).map(r => (r.content || '').trim()).filter(Boolean);
    if (!blessingCache.length) throw new Error('empty');
    renderDanmaku(blessingCache, false);
  } catch (e) {
    // 降级：方便正式建表前也能预览弹幕样式
    renderDanmaku(BLESSING_SAMPLE, true);
  }
}

function renderDanmaku(list, isSample) {
  const container = document.getElementById('danmakuContainer');
  if (!container) return;
  container.innerHTML = '';
  container.classList.toggle('is-sample', !!isSample);

  if (!list.length) {
    container.innerHTML = '<div class="danmaku-empty">还没有祝福，来发第一条吧 💬</div>';
    return;
  }

  // 3 条轨道，错开垂直位置、滚动速度与起始相位
  const trackCount = 3;
  const tops = [10, 56, 102];
  const durations = [38, 46, 54];
  const delays = [0, -16, -32];

  for (let t = 0; t < trackCount; t++) {
    const items = list.filter((_, i) => i % trackCount === t);
    if (!items.length) continue;
    const text = items.join('　　◆　　');

    const track = document.createElement('div');
    track.className = 'danmaku-track';
    track.style.top = tops[t] + 'px';

    const inner = document.createElement('div');
    inner.className = 'danmaku-track-inner';
    // 复制两份内容，配合 translateX(-50%) 实现无缝循环
    inner.innerHTML = '<span class="danmaku-item">' + escHtml(text) + '</span>'
                    + '<span class="danmaku-item">' + escHtml(text) + '</span>';
    inner.style.animationDuration = durations[t] + 's';
    inner.style.animationDelay = delays[t] + 's';

    track.appendChild(inner);
    container.appendChild(track);
  }
}

function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

async function submitBlessing() {
  const input = document.getElementById('blessingInput');
  const content = (input.value || '').trim();
  if (!content) { showBlessMsg('写点什么再发送吧~', true); return; }
  if (content.length > 100) { showBlessMsg('祝福最多 100 字哦', true); return; }

  // 防刷：同一设备 30 秒内只能发送一条
  const last = Number(localStorage.getItem('nfsz_bless_last') || 0);
  const now = Date.now();
  if (now - last < 30000) {
    const left = Math.ceil((30000 - (now - last)) / 1000);
    showBlessMsg('发送太频繁，请 ' + left + ' 秒后再试', true);
    return;
  }

  const btn = document.getElementById('blessingSend');
  btn.disabled = true; btn.textContent = '发送中...';
  try {
    await SB.post('/rest/v1/blessings', { content });
    localStorage.setItem('nfsz_bless_last', String(Date.now()));
    input.value = '';
    showBlessMsg('祝福已送达 💚', false);
    await loadBlessings();
  } catch (e) {
    showBlessMsg('发送失败：' + (e.message || '网络错误'), true);
  } finally {
    btn.disabled = false; btn.textContent = '发送';
    setTimeout(function() {
      const m = document.getElementById('blessingMsg');
      if (m) m.style.display = 'none';
    }, 2600);
  }
}

function showBlessMsg(msg, isErr) {
  let m = document.getElementById('blessingMsg');
  if (!m) {
    m = document.createElement('div');
    m.id = 'blessingMsg';
    const sec = document.getElementById('blessingSection');
    if (sec) sec.appendChild(m);
  }
  m.textContent = msg;
  m.className = 'blessing-msg ' + (isErr ? 'error' : 'success');
  m.style.display = 'block';
}
