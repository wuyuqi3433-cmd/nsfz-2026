# 毕业祝福墙 · 数据库建表说明

「匿名祝福墙」需要一张独立的数据表，用来存放同学们匿名发送的祝福。

请在 **Supabase 控制台 → SQL Editor → New query** 中粘贴以下 SQL 并执行（Run）：

```sql
-- 南师附中2026届 · 毕业祝福墙数据表
create table if not exists public.blessings (
  id bigint generated always as identity primary key,
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.blessings enable row level security;

-- 任何人可读
create policy "公开读取祝福" on public.blessings
  for select using (true);

-- 任何人可匿名插入（限制 1-100 字，防止超长内容）
create policy "公开插入匿名祝福" on public.blessings
  for insert with check (
    char_length(content) between 1 and 100
  );

-- 注意：不要创建 delete 策略！删除一律由 nfsz-api Edge Function
-- 在服务端校验管理员密码后执行，anon key 直连无法删除。
```

## 说明

- 表名：`blessings`，字段 `id` / `content` / `created_at`。
- 所有祝福**完全匿名**，不记录姓名、设备号等任何身份信息。
- 写入受长度约束（1–100 字）保护，前端另设 30 秒发送间隔做软限流。
- 不当内容由管理员在后台（`admin.html` → 祝福管理）删除。
- 执行完 SQL 后，刷新网站首页即可看到底部弹幕并开始发送。
