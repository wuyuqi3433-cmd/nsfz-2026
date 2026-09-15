// ==================== 使用须知（独立 markdown 文件）====================
// 须知内容存放在站点根目录的 notice.md，前端实时 fetch 加载。
// 修改须知只需编辑 notice.md 并重新上传站点，无需改动代码。
// 保留一份内置 fallback，防止 notice.md 加载失败导致弹窗空白。

const NOTICE_MARKDOWN_FALLBACK = `# 欢迎使用南师附中2026届毕业生去向系统！

1. 本网站**仅供南师附中2026届毕业生纪念使用**，**严禁向外传播任何用户的隐私信息**。

2. 新版本新增使用须知、毕业生姓名和录取院校查询，欢迎大家体验。

3. 新增「**撤回**」按钮，用户录入信息后若发现信息有误，可点击个人卡片撤回。

4. **严禁未经他人允许私自录入他人虚假信息。**

5. 如需删除错误信息 / 建言献策，可添加制作者 **QQ：2087563845**
`;

async function loadNoticeMarkdown() {
  try {
    const res = await fetch('notice.md?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (!text.trim()) throw new Error('empty');
    return text;
  } catch (e) {
    console.warn('[NOTICE] 加载 notice.md 失败，使用内置 fallback：', e.message);
    return NOTICE_MARKDOWN_FALLBACK;
  }
}

async function showNotice() {
  const modal = document.getElementById('noticeModal');
  const content = document.getElementById('noticeContent');
  const md = await loadNoticeMarkdown();
  if (typeof marked !== 'undefined') {
    content.innerHTML = marked.parse(md);
  } else {
    content.textContent = md;
  }
  modal.style.display = 'flex';
}
