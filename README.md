# 南师附中2026届毕业生去向

纯静态 Web 应用，展示本届毕业生姓名、班级、录取院校、国家/城市，支持按地区分类筛选。

## 🏗 技术栈

| 层 | 技术 |
|---|------|
| 前端 | HTML + CSS + JS（纯静态，零依赖） |
| 数据 | Supabase PostgreSQL（免费套餐 500MB） |
| 认证 | 设备 ID 机制（localStorage，无需登录） |
| 管理 | Supabase Edge Function（可选） |
| 部署 | Vercel / Cloudflare Pages / 任何静态托管 |

## 📂 项目结构

```
njsfz-2026/
├── index.html              # 主页面（数据展示+提交）
├── admin.html              # 管理后台
├── logo.png                # 南师附中校徽
├── favicon.png             # 标签页图标
├── css/
│   └── style.css           # 白色主题 + 附中绿高亮
├── js/
│   ├── config.js           # Supabase 配置（需修改）
│   ├── provinces.js        # 省份/城市数据
│   ├── universities.js     # 全国2984所高校数据库（按省份分类）
│   ├── database.js         # Supabase REST API 操作封装
│   └── app.js              # 主页面逻辑
├── supabase/functions/
│   └── admin-delete/
│       └── index.ts        # Edge Function（管理员删除）
└── README.md
```

## 🚀 部署步骤

### 1. 创建 Supabase 项目

1. 登录 [supabase.com](https://supabase.com) → 点击 **New project**
2. 填写项目名称（如 `nfsz-2026`），设置数据库密码
3. 选择离你最近的区域（可选 Singapore / Tokyo）
4. 创建完成后，进入项目 Dashboard

### 2. 获取 API 密钥

1. Supabase 项目 → **Project Settings** → **API**
2. 复制以下两项：
   - **Project URL**（格式：`https://xxx.supabase.co`）
   - **anon public key**（以 `eyJ` 开头的长字符串）

### 3. 配置项目

编辑 `js/config.js`：

```js
const SUPABASE_CONFIG = {
  url: 'https://你的项目ID.supabase.co',
  anonKey: 'eyJ...你的anon密钥...'
  // 注意：不要在这里放管理员密码！密码通过 Edge Function 环境变量在服务端校验
};
```

### 4. 创建数据库表

在 Supabase Dashboard → **SQL Editor** 中执行：

```sql
-- 创建毕业生去向表
CREATE TABLE graduates (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  class INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('domestic', 'international')),
  university TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  province TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  contacts JSONB DEFAULT '{}'::jsonb,
  privacy_consent BOOLEAN NOT NULL DEFAULT false,
  submitter_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 开启行级安全
ALTER TABLE graduates ENABLE ROW LEVEL SECURITY;

-- 任何人可读取
CREATE POLICY "公开读取" ON graduates
  FOR SELECT USING (true);

-- 匿名用户可插入
CREATE POLICY "匿名写入" ON graduates
  FOR INSERT WITH CHECK (
    submitter_id IS NOT NULL
  );
```

### 5. 部署静态文件

推荐 **Vercel**（最简单，国内访问速度快）：

```bash
# 安装 Vercel CLI
npm i -g vercel

# 登录
vercel login

# 部署
cd njsfz-2026
vercel --prod
```

或者 **Cloudflare Pages**（免费，全球 CDN）或 **GitHub Pages**。

### 6. 部署 Edge Function（必需：管理后台、身份关卡、撤回功能都依赖它）

```bash
# 安装 Supabase CLI
npm i -g supabase

# 登录
supabase login

# 链接项目
supabase link --project-ref 你的项目ID

# 设置管理员密码环境变量（换成你自己的密码，只存在于服务端）
supabase secrets set ADMIN_PASSWORD=你的管理员密码
supabase secrets set GATE_ANSWER=年级主任姓名

# 部署函数
cd njsfz-2026
supabase functions deploy nfsz-api --no-verify-jwt
```

然后在 Supabase Dashboard → **SQL Editor** 执行 `supabase/setup-security.sql` 收紧数据库权限。

> 旧的 `admin-delete` 函数已被 `nfsz-api` 取代，可执行
> `supabase functions delete admin-delete` 移除。

### 7. 验证

1. 打开部署好的首页，确认数据能正常加载
2. 点击右下角 + 按钮提交测试数据
3. 访问 `/admin.html`，输入密码查看数据

## 📖 功能介绍

### 数据浏览（首页）
- **统计栏**：总人数、国内人数、国外人数
- **筛选**：按国内/国外、地区（省份/国家）、班级
- **卡片展示**：姓名、班级、录取院校、地区

### 数据提交
- 点击右下角浮动 **+** 按钮
- **国内**：选省份 → 搜索选择院校（2984所过滤）
- **国外**：填写国家 + 院校名称（自由输入）
- 每设备限提交一次
- 必须勾选「允许公开信息」才能提交

### 管理后台
- 密码登录（密码只保存在 Supabase 服务端环境变量 `ADMIN_PASSWORD` 中，前端无任何副本）
- 查看/删除记录
- 导出 CSV

## 🎨 设计

| 元素 | 样式 |
|------|------|
| 主题色 | 附中绿 `#1a8a4a` |
| 底色 | 纯白 |
| 校徽 | 页面左上角 + 标签页图标 |
| 校训 | 「嚼得菜根，做得大事」 |

## ⚙️ 核心功能

- ✅ 国内2984所高校数据库搜索 + 省份级联
- ✅ 每设备限提交一次
- ✅ 隐私同意确认
- ✅ 管理后台 + CSV 导出
- ✅ 按国内/国外、地区、班级筛选

## 📝 数据来源

国内高校名单来自教育部官网 2026 年发布的《全国高等学校名单》，含港澳台高校。城市→省份映射自动处理。

---

*由 2026 届毕业生维护 · 嚼得菜根，做得大事*
