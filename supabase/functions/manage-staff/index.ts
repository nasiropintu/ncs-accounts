import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!url || !serviceKey || !token) return reply({ error: 'Server or sign-in configuration missing' }, 500);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const actor = userData?.user;
  if (userError || !actor) return reply({ error: 'Sign in again' }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: 'Invalid request' }, 400); }

  if (body.action === 'clear_password_flag') {
    const { error } = await admin.from('profiles').update({ needs_password_change: false }).eq('id', actor.id);
    if (error) return reply({ error: 'Could not finish password setup' }, 500);
    return reply({ ok: true });
  }

  const { data: profile, error: profileError } = await admin.from('profiles')
    .select('role,active').eq('id', actor.id).maybeSingle();
  if (profileError || !profile?.active || profile.role !== 'admin') {
    return reply({ error: 'Only an active admin can add staff' }, 403);
  }
  if (body.action !== 'create') return reply({ error: 'Unknown action' }, 400);
  const username = String(body.username || '').trim();
  const full_name = String(body.full_name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || '');
  if (!/^[a-zA-Z0-9._-]{2,32}$/.test(username)) return reply({ error: 'Staff ID must be 2–32 letters, numbers, dots, underscores or hyphens' }, 400);
  if (!full_name || full_name.length > 80) return reply({ error: 'Enter a name of 1–80 characters' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply({ error: 'Enter a valid email' }, 400);
  if (!['cashier', 'keeper', 'accountant'].includes(role)) return reply({ error: 'Choose a valid staff role' }, 400);

  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const temporaryPassword = 'Ncs-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('') + '!';
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email, password: temporaryPassword, email_confirm: true,
    user_metadata: { username, full_name },
  });
  if (createError || !created.user) return reply({ error: createError?.message || 'Could not create account' }, 400);
  const { error: insertError } = await admin.from('profiles').insert({
    id: created.user.id, username, email, full_name, role, active: true, needs_password_change: true,
  });
  if (insertError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return reply({ error: insertError.code === '23505' ? 'That staff ID or email is already in use' : 'Could not create staff profile' }, 400);
  }
  return reply({ user: { id: created.user.id, username, email, full_name, role }, temporaryPassword }, 201);
});
