// ============================================================================
// Supabase Edge Function: admin-create-users
// 用途：由「管理員」單筆或批量建立老師／學生／管理員帳號（支援關閉公開註冊後安全建帳）
// 部署方式：Supabase Dashboard -> Edge Functions -> Deploy a new function -> Via Editor
//          函式名稱填寫：admin-create-users
//          建議於 Settings 關閉 Verify JWT with legacy secret（本函式內部已透過 getUser + profiles.role 嚴格驗證）
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const VALID_ROLES = new Set(['admin', 'teacher', 'student']);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ ok: false, error: '伺服器環境變數未就緒' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ ok: false, error: '缺少登入憑證，請重新登入' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. 驗證呼叫者身分與資料庫中的 admin 角色
    const { data: callerAuth, error: authErr } = await adminClient.auth.getUser(token);
    if (authErr || !callerAuth?.user) {
      return jsonResponse({ ok: false, error: '登入憑證無效或已過期，請重新登入' }, 401);
    }

    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', callerAuth.user.id)
      .maybeSingle();

    if (profErr || !callerProfile || callerProfile.role !== 'admin' || callerProfile.is_active === false) {
      return jsonResponse({ ok: false, error: '權限不足：僅啟用中的管理員可建立帳號' }, 403);
    }

    // 2. 解析建立清單（單筆或批量，單次上限 150 筆）
    const payload = await req.json();
    const rawUsers = Array.isArray(payload?.users) ? payload.users : [];
    if (rawUsers.length === 0) {
      return jsonResponse({ ok: false, error: '請至少提供一筆帳號資料' }, 400);
    }
    if (rawUsers.length > 150) {
      return jsonResponse({ ok: false, error: '單次批量上限為 150 筆，請分批匯入' }, 400);
    }

    const created: Array<Record<string, string>> = [];
    const failed: Array<Record<string, string>> = [];

    for (const item of rawUsers) {
      const email = String(item?.email ?? '').trim().toLowerCase();
      const password = String(item?.password ?? '').trim();
      const displayName = String(item?.displayName ?? '').trim().slice(0, 32);
      const roleRaw = String(item?.role ?? 'student').trim().toLowerCase();
      const role = VALID_ROLES.has(roleRaw) ? roleRaw : 'student';
      const className = String(item?.className ?? '').trim().slice(0, 32);
      const studentNo = String(item?.studentNo ?? '').trim().slice(0, 16);

      if (!email || !email.includes('@')) {
        failed.push({ email: email || '(空白)', displayName, error: '電子信箱格式不正確' });
        continue;
      }
      if (password.length < 6) {
        failed.push({ email, displayName, error: '密碼至少需要 6 碼' });
        continue;
      }
      const finalName = displayName || email.split('@')[0];

      const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          display_name: finalName,
          class_name: className,
          student_no: studentNo,
        },
      });

      if (createErr || !createdAuth?.user) {
        failed.push({
          email,
          displayName: finalName,
          error: createErr?.message || '建立失敗（可能信箱已存在）',
        });
        continue;
      }

      // 強制寫入正確角色與班級座號（覆蓋 trigger 預設的 student）
      const { error: upsertErr } = await adminClient
        .from('profiles')
        .upsert(
          {
            id: createdAuth.user.id,
            email,
            display_name: finalName,
            role,
            class_name: className,
            student_no: studentNo,
            is_active: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );

      if (upsertErr) {
        failed.push({
          email,
          displayName: finalName,
          error: '帳號已建立但寫入角色失敗：' + upsertErr.message,
        });
        continue;
      }

      created.push({
        id: createdAuth.user.id,
        email,
        displayName: finalName,
        role,
        className,
        studentNo,
      });
    }

    return jsonResponse({
      ok: true,
      createdCount: created.length,
      failedCount: failed.length,
      created,
      failed,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '未知錯誤';
    return jsonResponse({ ok: false, error: msg }, 500);
  }
});
