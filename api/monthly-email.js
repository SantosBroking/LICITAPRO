const RESEND_API = 'https://api.resend.com/emails';
const RECIPIENTS = ['mauricio@brokingroup.com'];

function mesActual() {
  const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                 'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const now = new Date();
  return `${meses[now.getMonth()]} ${now.getFullYear()}`;
}

module.exports = async function handler(req, res) {
  if (process.env.VERCEL_ENV !== 'production') {
    return res.status(503).json({ ok:false, error:'Deshabilitado fuera de producción' });
  }
  if (req.method !== 'GET') return res.status(405).json({ok:false,error:'Método no permitido'});
  const secret=process.env.CRON_SECRET;
  if (!secret || req.headers?.authorization!=='Bearer '+secret)
    return res.status(401).json({ok:false,error:'Programador no autenticado'});
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(500).json({ ok: false, error: 'RESEND_API_KEY no encontrada' });

  const mes = mesActual();
  const html = `
    <p>Estimado equipo de Broking and Brands,</p>
    <p>Para integrarlos como proveedor en un proceso de licitación pública, necesitamos la siguiente documentación:</p>
    <ul>
      <li>Constancia de Situación Fiscal (RFC vigente)</li>
      <li>Acta Constitutiva y poder notarial del representante legal</li>
      <li>Identificación oficial del representante legal</li>
      <li>Comprobante de domicilio fiscal (máx. 3 meses)</li>
      <li>Estados de cuenta bancarios (últimos 3 meses)</li>
      <li>Opinión de cumplimiento SAT (positiva y vigente)</li>
      <li>Alta en el IMSS y última determinación de cuotas</li>
      <li>Catálogo de productos/servicios con precios unitarios</li>
    </ul>
    <p>Favor de enviar a la brevedad, tenemos fechas límite del proceso.</p>
    <p>Quedamos al pendiente.</p>
    <p>Santiago Mansur<br>santiago@brokingroup.com</p>
  `;

  const response = await fetch(RESEND_API, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Santiago Mansur <santiago@brokingroup.com>',
      to: RECIPIENTS,
      subject: `Solicitud de documentación para licitación — ${mes}`,
      html,
    }),
  });

  return res.status(response.ok ? 200 : 502).json({ok:response.ok});
};
