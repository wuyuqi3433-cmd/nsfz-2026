# 意见反馈 · 数据库建表说明

「意见反馈」需要一张独立的数据表，用来存放用户提交的建议和联系方式。

请在 **Supabase 控制台 → SQL Editor → New query** 中粘贴以下 SQL 并执行（Run）：

```sql
-- 南师附中2026届 · 意见反馈数据表
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  content text not null,
  contact text,
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;

-- 任何人可提交反馈（限制 1-500 字）
create policy "公开插入反馈" on public.feedback
  for insert with check (
    char_length(content) between 1 and 500
  );

-- 注意：不要创建 select/delete 策略！反馈含联系方式，
-- 读取和删除一律由 nfsz-api Edge Function 在服务端鉴权后执行。
```

## 说明

- 表名：`feedback`，字段 `id` / `content` / `contact` / `created_at`。
- 反馈内容限制 1-500 字，联系方式选填。
- 管理员可在 `admin.html` →「反馈管理」查看与删除。
- 执行完 SQL 后，刷新网站首页即可正常提交反馈。
