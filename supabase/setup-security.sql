-- ============================================================
-- 安全收紧脚本：在 Supabase 控制台 SQL Editor 中整体执行一次
-- 作用：
--   1. graduates 增加 delete_token 列（撤回凭证），并对匿名角色隐藏
--   2. 匿名（anon）只能 查询/插入，禁止 修改/删除 任何记录
--   3. feedback 匿名只能插入，不能读取（反馈只给管理员看）
--   4. 管理员的读/删全部改走 nfsz-api Edge Function（service_role 不受 RLS 限制）
-- ============================================================

-- 1. 新增撤回凭证列
alter table graduates add column if not exists delete_token text;

-- 2. graduates：隐藏 delete_token 列（列级权限）
revoke select on graduates from anon;
grant select (id, name, class, category, university, country, province,
              contacts, privacy_consent, submitter_id, created_at)
  on graduates to anon;

-- 3. graduates：行级策略 —— 匿名可查、可插，禁止改/删
drop policy if exists "公开删除" on graduates;
drop policy if exists "公开查询" on graduates;
drop policy if exists "公开插入" on graduates;
drop policy if exists "公开读取" on graduates;
drop policy if exists "匿名写入" on graduates;
create policy "公开查询" on graduates for select to anon using (true);
create policy "公开插入" on graduates for insert to anon with check (true);
-- 注意：不创建任何 update/delete 策略 = 匿名角色无法修改或删除

-- 4. blessings：匿名可查、可插，禁止删（删除走管理后台 Edge Function）
drop policy if exists "公开删除" on blessings;
drop policy if exists "公开查询" on blessings;
drop policy if exists "公开插入" on blessings;
drop policy if exists "公开读取祝福" on blessings;
drop policy if exists "公开插入匿名祝福" on blessings;
drop policy if exists "管理员删除祝福" on blessings;
create policy "公开查询" on blessings for select to anon using (true);
create policy "公开插入" on blessings for insert to anon with check (true);

-- 5. feedback：匿名只能插入，不能读取/删除（联系方式不外泄）
drop policy if exists "公开查询" on feedback;
drop policy if exists "公开插入" on feedback;
drop policy if exists "公开删除" on feedback;
drop policy if exists "公开插入反馈" on feedback;
drop policy if exists "管理员读取反馈" on feedback;
drop policy if exists "管理员删除反馈" on feedback;
create policy "公开插入" on feedback for insert to anon with check (true);

-- 确认三张表都开启了 RLS
alter table graduates enable row level security;
alter table blessings enable row level security;
alter table feedback enable row level security;
