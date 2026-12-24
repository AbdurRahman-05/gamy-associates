// The enquiry form on Vercel: emails the studio through Resend (send.php does this on a PHP host).
// Vercel > Project > Settings > Environment Variables:
//   RESEND_API_KEY  required
//   MAIL_FROM       optional, once gamyassociates.com is verified in Resend, e.g. "Gamy Associates <website@gamyassociates.com>"
const TO = 'gamydesigns@gmail.com';
const reply = (status, ok) => Response.json({ ok }, { status });

export async function POST(request) {
  let form;
  try { form = await request.formData(); } catch { return reply(400, false); }
  if (form.get('website')) return reply(200, true); // hidden field: only bots fill it in

  const field = (k, max) => { const v = form.get(k); return typeof v === 'string' ? v.slice(0, max).trim() : ''; };
  const line = (k, max) => field(k, max).replace(/[\r\n\t]+/g, ' ');
  const name = line('name', 80), lastName = line('last_name', 80), fullName = [name, lastName].filter(Boolean).join(' '), phone = line('phone', 20), email = line('email', 120), type = line('type', 40), message = field('message', 3000);
  if (!name || !/^[0-9+()\-\s]{6,20}$/.test(phone)) return reply(422, false);
  if (email && !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) return reply(422, false);

  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error('RESEND_API_KEY is not set'); return reply(500, false); }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'Gamy Associates website <onboarding@resend.dev>',
        to: [TO],
        subject: `Website enquiry: ${type}, ${fullName}`,
        text: `Name: ${fullName}\nPhone: ${phone}\nEmail: ${email || 'not given'}\nNeed: ${type}\n\n${message}\n`,
        ...(email && { reply_to: email }),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error('Resend refused the email:', r.status, await r.text());
    return reply(r.ok ? 200 : 502, r.ok);
  } catch (e) { console.error('Resend could not be reached:', e.message); return reply(502, false); }
}
