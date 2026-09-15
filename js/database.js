let deviceId = null;

const SB = {
  headers(extra) {
    const h = {'apikey': SUPABASE_CONFIG.anonKey, 'Content-Type': 'application/json', 'Prefer': 'return=representation'};
    return {...h, ...(extra||{})};
  },
  async get(path) {
    const r = await fetch(SUPABASE_CONFIG.url + path, {headers: this.headers()});
    if (!r.ok) throw new Error('Supabase查询失败: ' + r.status + ' ' + r.statusText);
    return r.json();
  },
  async post(path, body) {
    const r = await fetch(SUPABASE_CONFIG.url + path, {method:'POST', headers:this.headers(), body:JSON.stringify(body)});
    const d = await r.json();
    if (!r.ok) throw new Error(d.message || 'Supabase写入失败: ' + r.status);
    return d;
  }
};

// 统一后端入口（Edge Function）：管理员鉴权 / 关卡校验 / 凭 token 撤回
async function apiCall(payload) {
  const r = await fetch(SUPABASE_CONFIG.apiUrl, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'apikey': SUPABASE_CONFIG.anonKey},
    body: JSON.stringify(payload)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || ('请求失败: ' + r.status));
  return d;
}

async function initSupabase() {
  deviceId = localStorage.getItem('nfsz_device_id');
  if (!deviceId) {
    deviceId = (crypto.randomUUID ? crypto.randomUUID() : 'dev_' + Date.now() + '_' + Math.random().toString(36).slice(2));
    localStorage.setItem('nfsz_device_id', deviceId);
  }
  return true;
}

function getSubmitterId() { return deviceId; }

async function submitRecord(data) {
  const uid = getSubmitterId();
  const existing = await SB.get('/rest/v1/graduates?submitter_id=eq.' + uid + '&select=id');
  if (existing && existing.length > 0) throw new Error('你已经提交过记录了，每个同学仅限提交一次。如需修改请联系管理员。');
  // 撤回凭证：只保存在提交者本机浏览器和数据库中（数据库列对匿名不可见），
  // 之后只有这台设备能撤回这条记录。
  const deleteToken = (crypto.randomUUID ? crypto.randomUUID() : 'tok_' + Date.now() + '_' + Math.random().toString(36).slice(2));
  const result = await SB.post('/rest/v1/graduates', {
    name: data.name.trim(),
    class: Number(data.class),
    category: data.category,
    university: data.university.trim(),
    country: data.country || '',
    province: data.province || '',
    contacts: JSON.stringify(data.contacts || {}),
    privacy_consent: true,
    submitter_id: uid,
    delete_token: deleteToken
  });
  localStorage.setItem('nfsz_delete_token', deleteToken);
  return result;
}

// 匿名查询：显式列出不敏感字段，delete_token 永不返回给浏览器
async function getAllRecords() {
  return await SB.get('/rest/v1/graduates?select=id,name,class,category,university,country,province,contacts,submitter_id,created_at&order=created_at.desc');
}

// 撤回：改走服务端校验 delete_token，匿名直连数据库已无删除权限
async function deleteRecord(recordId) {
  const token = localStorage.getItem('nfsz_delete_token');
  if (!token) throw new Error('本设备上没有撤回凭证（该记录可能是在其他设备提交的），请联系管理员删除');
  await apiCall({action: 'self-delete', recordId: recordId, token: token});
  return true;
}

const initCloudBase = initSupabase;
const anonymousLogin = () => Promise.resolve(true);
