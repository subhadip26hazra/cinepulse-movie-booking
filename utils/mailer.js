const nodemailer = require('nodemailer');
require('dotenv').config();

function isBrevoConfigured() {
  return Boolean((process.env.BREVO_API_KEY || '').trim());
}

function isSmtpConfigured() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return (
    user.length > 0 &&
    pass.length > 0 &&
    !user.includes('your_gmail') &&
    !pass.includes('your_16_char')
  );
}

function isMailConfigured() {
  return isBrevoConfigured() || isSmtpConfigured();
}

function buildOtpEmailHtml({ otpCode, email, purpose = 'REGISTER' }) {
  const isPayment = purpose === 'PAYMENT';
  const headline = isPayment
    ? 'Confirm Your Ticket Payment'
    : 'Verify Your CinePulse Account';
  const subcopy = isPayment
    ? 'Use the one-time verification code below to complete your cinema ticket booking.'
    : 'Welcome to CinePulse Bollywood! Enter the 6-digit verification code below to activate your account and start booking seats live.';
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#070a10;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#f1f5f9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#070a10;padding:36px 16px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;width:100%;background-color:#0e1420;border:1px solid #1e293b;border-radius:14px;overflow:hidden;">
        <tr><td style="height:4px;background:linear-gradient(90deg,#f84464,#f5c518,#38bdf8);font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:26px 32px 18px;border-bottom:1px solid #1e293b;">
          <strong style="font-size:18px;color:#ffffff;">CinePulse Bollywood</strong>
          <span style="float:right;padding:4px 10px;border-radius:999px;background:#151d2e;color:#f5c518;font-size:11px;font-weight:700;">SECURITY OTP</span>
        </td></tr>
        <tr><td style="padding:32px;">
          <h1 style="margin:0 0 12px;font-size:22px;color:#ffffff;">${headline}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#94a3b8;">Hi <strong style="color:#e2e8f0;">${email}</strong>,<br/>${subcopy}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px;">
            <tr><td align="center" style="background-color:#070a10;border:1px solid #f84464;border-radius:12px;padding:24px 16px;">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;margin-bottom:10px;">One-Time Verification Code</div>
              <div style="font-family:'Courier New',monospace;font-size:36px;font-weight:700;letter-spacing:10px;color:#f5c518;padding-left:10px;">${otpCode}</div>
              <div style="font-size:12px;color:#38bdf8;margin-top:12px;font-weight:600;">Expires in 5 minutes</div>
            </td></tr>
          </table>
          <p style="margin:0;font-size:12.5px;color:#94a3b8;">Never share this OTP with anyone. If you did not request this code, ignore this email.</p>
        </td></tr>
        <tr><td style="padding:16px 32px;background:#090d16;border-top:1px solid #1e293b;text-align:center;font-size:12px;color:#64748b;">&copy; ${year} CinePulse Cinemas</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

async function sendOtpEmail({ to, otpCode, purpose = 'REGISTER' }) {
  const subject =
    purpose === 'PAYMENT'
      ? `${otpCode} is your CinePulse Payment Verification OTP`
      : `${otpCode} is your CinePulse Account Verification OTP`;
  const text = `Your CinePulse verification OTP is ${otpCode}. It expires in 5 minutes.`;
  const html = buildOtpEmailHtml({ otpCode, email: to, purpose });

  // 1. Prefer Brevo HTTPS API (works 100% on Render Free Tier)
  if (isBrevoConfigured()) {
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER || '').trim();
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY.trim(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'CinePulse Cinemas', email: senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text
      })
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Brevo API ${res.status}: ${errBody}`);
    }
    return;
  }

  // 2. Fallback to SMTP (localhost) with 8-second timeout
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || `CinePulse Cinemas <${process.env.SMTP_USER}>`,
    to,
    subject,
    text,
    html
  });
}

module.exports = { isSmtpConfigured: isMailConfigured, sendOtpEmail };