const nodemailer = require('nodemailer');
require('dotenv').config();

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

function createTransporter() {
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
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
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${headline}</title>
</head>
<body style="margin:0;padding:0;background-color:#070a10;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f1f5f9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#070a10;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;width:100%;background-color:#0e1420;border:1px solid #1e293b;border-radius:14px;overflow:hidden;">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#38bdf8,#6366f1,#f5c518);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Brand Header -->
          <tr>
            <td style="padding:28px 32px 18px 32px;border-bottom:1px solid #1e293b;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#38bdf8;margin-right:8px;vertical-align:middle;"></span>
                    <span style="font-size:18px;font-weight:700;letter-spacing:0.3px;color:#f8fafc;vertical-align:middle;">CinePulse Bollywood</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#151d2e;border:1px solid #26344d;color:#38bdf8;font-size:11px;font-weight:600;letter-spacing:0.6px;text-transform:uppercase;">Security OTP</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Body -->
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.2px;">${headline}</h1>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#94a3b8;">
                Hi <strong style="color:#e2e8f0;">${email}</strong>,<br/>
                ${subcopy}
              </p>

              <!-- OTP Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
                <tr>
                  <td align="center" style="background-color:#070a10;border:1px solid #38bdf8;border-radius:12px;padding:24px 16px;">
                    <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;margin-bottom:10px;font-weight:600;">One-Time Verification Code</div>
                    <div style="font-family:'Courier New',Courier,monospace;font-size:36px;font-weight:700;letter-spacing:10px;color:#38bdf8;padding-left:10px;">${otpCode}</div>
                    <div style="font-size:12px;color:#f5c518;margin-top:12px;font-weight:600;">Expires in 5 minutes</div>
                  </td>
                </tr>
              </table>

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#151d2e;border-left:3px solid #6366f1;border-radius:6px;">
                <tr>
                  <td style="padding:14px 16px;font-size:12.5px;line-height:1.6;color:#cbd5e1;">
                    <strong style="color:#ffffff;">Security Tip:</strong> Never share this code with anyone. CinePulse staff will never ask for your OTP over phone, SMS, or chat. If you did not request this code, you can safely ignore this email.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px;background-color:#090d16;border-top:1px solid #1e293b;text-align:center;font-size:12px;color:#64748b;">
              &copy; ${year} CinePulse Cinemas &bull; Real-Time Bollywood Booking &amp; Reviews<br/>
              This is an automated security email. Please do not reply.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendOtpEmail({ to, otpCode, purpose = 'REGISTER' }) {
  const transporter = createTransporter();
  const subject =
    purpose === 'PAYMENT'
      ? `${otpCode} is your CinePulse Payment Verification OTP`
      : `${otpCode} is your CinePulse Account Verification OTP`;

  await transporter.sendMail({
    from: process.env.MAIL_FROM || `CinePulse Cinemas <${process.env.SMTP_USER}>`,
    to,
    subject,
    text: `Your CinePulse verification OTP is ${otpCode}. It expires in 5 minutes. Never share this code with anyone.`,
    html: buildOtpEmailHtml({ otpCode, email: to, purpose })
  });
}

module.exports = { isSmtpConfigured, sendOtpEmail };
