// 注意：本文件会随静态站点公开，禁止写入任何密码/密钥。
// 管理员密码通过 Supabase Edge Function 的 ADMIN_PASSWORD 环境变量在服务端校验。
const SUPABASE_CONFIG = {
  url: 'https://omfkqnnbcjghzczyfprd.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9tZmtxbm5iY2pnaHpjenlmcHJkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTA4NTUsImV4cCI6MjA5OTQ4Njg1NX0.EpwW9ycVzikKwSYgQUWi0Ybzzn8fjvxAHGBkdtf1G0k',
  // 统一后端入口（Edge Function），负责管理员鉴权、关卡校验、凭 token 撤回
  apiUrl: 'https://omfkqnnbcjghzczyfprd.supabase.co/functions/v1/nfsz-api'
};
