// Supabase Edge Function: admin-delete
// 用于管理后台删除记录（需要 service_role 密钥，不可暴露在浏览器端）
// 
// 部署方式：
// 1. 安装 Supabase CLI: npm install -g supabase
// 2. 登录: supabase login
// 3. 链接项目: supabase link --project-ref 你的项目ID
// 4. 部署: supabase functions deploy admin-delete --no-verify-jwt
// 5. 在 Supabase 控制台设置 ADMIN_PASSWORD 环境变量

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  // CORS 头
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }

  // OPTIONS 预检请求
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: '仅支持 POST' }), {
      status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }

  try {
    const body = await req.json()
    const { password, recordId } = body

    // 验证管理员密码
    const adminPwd = Deno.env.get('ADMIN_PASSWORD')
    if (!adminPwd || password !== adminPwd) {
      return new Response(JSON.stringify({ error: '密码错误' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    if (!recordId) {
      return new Response(JSON.stringify({ error: '缺少 recordId' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // 使用 service_role 密钥（拥有完整权限）
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { error } = await supabase
      .from('graduates')
      .delete()
      .eq('id', recordId)

    if (error) throw error

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
