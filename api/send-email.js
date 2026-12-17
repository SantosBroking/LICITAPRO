const RESEND_API = 'https://api.resend.com/emails';
const SUPA_URL = 'https://lzogvusabogzitwnlttb.supabase.co';
const SUPA_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx6b2d2dXNhYm9neml0d25sdHRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyNjY0NDEsImV4cCI6MjA5NTg0MjQ0MX0.IbX6NCBOOMdl9CAjn82GlOlIpRgolLZf_kLso35UK58';

module.exports = async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'production') {
    return res.status(503).json({ ok:false, error:'Deshabilitado fuera de producción' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const token=(req.headers['authorization']||'').replace(/^Bearer\s+/i,'');
  if(!token) return res.status(401).json({ok:false,error:'Falta sesión'});

  let authUser;
  try{
    const r=await fetch(`${SUPA_URL}/auth/v1/user`,{headers:{apikey:SUPA_ANON_KEY,Authorization:`Bearer ${token}`}});
    if(!r.ok) return res.status(401).json({ok:false,error:'Sesión inválida o expirada'});
    authUser=await r.json();
  }catch(e){
    return res.status(401).json({ok:false,error:'No se pudo verificar la sesión'});
  }

  let profile;
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/user_profiles?id=eq.${encodeURIComponent(authUser.id)}&select=active,role`,
      {headers:{apikey:SUPA_ANON_KEY,Authorization:`Bearer ${token}`}});
    if(!r.ok) return res.status(403).json({ok:false,error:'No se pudo verificar el perfil'});
    const rows=await r.json(); profile=rows&&rows[0];
  }catch(e){
    return res.status(403).json({ok:false,error:'No se pudo verificar el perfil'});
  }
  if(!profile) return res.status(403).json({ok:false,error:'No existe un perfil para este usuario'});
  if(!profile.active) return res.status(403).json({ok:false,error:'Cuenta inactiva'});
  if(profile.role!=='admin'&&profile.role!=='empleado') return res.status(403).json({ok:false,error:'Rol no reconocido'});

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(500).json({ ok: false, error: 'RESEND_API_KEY no encontrada en el servidor' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const { from, to, subject, html, attachments } = body || {};

  const dest = Array.isArray(to) ? to.filter(Boolean) : (to ? [to] : []);
  if (!dest.length)          return res.status(400).json({ ok: false, error: 'Falta destinatario' });
  if (!subject || !html)     return res.status(400).json({ ok: false, error: 'Falta asunto o contenido' });

  const payload = {
    from: from || 'LICITAPRO <santiago@brokingroup.com>',
    to: dest,
    subject,
    html,
  };
  // Adjuntos opcionales: [{ filename, content (base64) }]
  if (Array.isArray(attachments) && attachments.length) {
    payload.attachments = attachments.filter(a => a && a.filename && a.content);
  }

  const response = await fetch(RESEND_API, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return res.status(response.ok ? 200 : 500).json({ ok: response.ok, status: response.status, resend: data });
};
