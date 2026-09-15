// Supabase Edge Function: nfsz-api
// 站点统一后端入口。所有敏感操作的服务端鉴权都在这里完成，
// 浏览器端不再持有任何密码或 service_role 密钥。
//
// 部署方式：
// 1. supabase functions deploy nfsz-api --no-verify-jwt
// 2. 设置密钥：
//    supabase secrets set ADMIN_PASSWORD=你的管理员密码
//    supabase secrets set GATE_ANSWER=年级主任姓名
//
// action 一览：
//   公开（无需密码）：
//     gate          { answer }                        -> { pass: boolean }
//     self-delete   { recordId, token }               -> 凭提交时生成的 delete_token 撤回
//   管理员（需 password）：
//     verify        { password }                      -> 登录校验
//     list-graduates{ password }                      -> 全量记录（含联系方式）
//     list-feedback { password }                      -> 反馈列表
//     delete        { password, table, id }           -> 删除 graduates/blessings/feedback

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: '仅支持 POST' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: '请求格式错误' }, 400)
  }
  const action = body.action

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  // ==================== 公开动作 ====================

  // 身份验证关卡：答案只存在于服务端环境变量中
  if (action === 'gate') {
    const answer = Deno.env.get('GATE_ANSWER')
    if (!answer) return json({ error: '服务端未配置 GATE_ANSWER，请联系管理员' }, 500)
    const pass = String(body.answer ?? '').trim() === answer
    return json({ pass })
  }

  // 撤回我的信息：凭提交时生成并仅存于提交者浏览器的 delete_token
  if (action === 'self-delete') {
    const { recordId, token } = body as { recordId?: string; token?: string }
    if (!recordId || !token) return json({ error: '参数缺失' }, 400)

    const { data: rec, error } = await supabase
      .from('graduates')
      .select('delete_token')
      .eq('id', recordId)
      .single()
    if (error || !rec) return json({ error: '记录不存在' }, 404)
    if (!rec.delete_token || rec.delete_token !== token) {
      return json({ error: '撤回凭证不匹配，只能在提交时使用的设备/浏览器上撤回' }, 403)
    }

    const { error: delErr } = await supabase.from('graduates').delete().eq('id', recordId)
    if (delErr) return json({ error: delErr.message }, 500)
    return json({ success: true })
  }

  // ==================== 管理员动作（以下全部需要密码） ====================

  const adminPwd = Deno.env.get('ADMIN_PASSWORD')
  if (!adminPwd || body.password !== adminPwd) {
    return json({ error: '密码错误' }, 401)
  }

  switch (action) {
    case 'verify':
      return json({ success: true })

    case 'list-graduates': {
      const { data, error } = await supabase
        .from('graduates')
        .select('id,name,class,category,university,country,province,contacts,created_at')
        .order('created_at', { ascending: false })
      if (error) return json({ error: error.message }, 500)
      return json({ records: data })
    }

    case 'list-feedback': {
      const { data, error } = await supabase
        .from('feedback')
        .select('id,content,contact,created_at')
        .order('created_at', { ascending: false })
      if (error) return json({ error: error.message }, 500)
      return json({ records: data })
    }

    case 'delete': {
      const { table, id } = body as { table?: string; id?: string }
      // 表白名单，防止任意表删除
      if (!table || !['graduates', 'blessings', 'feedback'].includes(table)) {
        return json({ error: '非法表名' }, 400)
      }
      if (!id) return json({ error: '缺少 id' }, 400)
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) return json({ error: error.message }, 500)
      return json({ success: true })
    }

    default:
      return json({ error: '未知 action' }, 400)
  }
})
