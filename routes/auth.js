const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../config/db');
const { authenticateToken } = require('../middleware/auth');
const { isSmtpConfigured, sendOtpEmail } = require('../utils/mailer');

const router = express.Router();

// POST /api/auth/send-otp - Generate 6-digit OTP (valid 5 mins)
router.post('/send-otp', async (req, res) => {
  const { email, purpose = 'REGISTER' } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address first.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const validPurpose = purpose === 'PAYMENT' ? 'PAYMENT' : 'REGISTER';

  try {
    if (validPurpose === 'REGISTER') {
      const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'This email is already registered. Please log in.' });
      }
    }

    const otpCode = String(crypto.randomInt(100000, 999999));

    // Invalidate older unused OTPs for this email & purpose
    await pool.query(
      'UPDATE otp_verifications SET is_used = 1 WHERE email = ? AND purpose = ? AND is_used = 0',
      [normalizedEmail, validPurpose]
    );

    await pool.query(
      'INSERT INTO otp_verifications (email, otp_code, purpose, expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))',
      [normalizedEmail, otpCode, validPurpose]
    );

    if (isSmtpConfigured()) {
      await sendOtpEmail({ to: normalizedEmail, otpCode, purpose: validPurpose });
      console.log(`[MAIL OTP SENT] To: ${normalizedEmail} (${validPurpose})`);
      return res.json({
        message: `Verification OTP sent to ${normalizedEmail}. Please check your Inbox (or Spam folder).`,
        delivery: 'email'
      });
    }

    // Fallback preview if user has not added SMTP_USER & SMTP_PASS in .env yet
    console.log(`[OTP PREVIEW - Configure SMTP in .env for real email] ${normalizedEmail} -> ${otpCode}`);
    res.json({
      message: `SMTP not configured in .env yet — preview OTP generated for ${normalizedEmail}. Add Gmail App Password in .env to send real emails.`,
      delivery: 'preview',
      demo_otp: otpCode
    });
  } catch (err) {
    console.error('Send OTP error:', err);
    res.status(500).json({ error: 'Failed to generate OTP.' });
  }
});

// POST /api/auth/register - Requires valid 6-digit OTP
router.post('/register', async (req, res) => {
  const { name, email, phone = '', password, otp } = req.body;

  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({
      error: 'Name, valid email, and password (min 6 characters) are required.'
    });
  }

  if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
    return res.status(400).json({ error: 'Please click "Send OTP" and enter the 6-digit OTP code.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp).trim();

  try {
    // Verify OTP
    const [otpRows] = await pool.query(
      `SELECT id FROM otp_verifications
       WHERE email = ? AND otp_code = ? AND purpose = 'REGISTER' AND is_used = 0 AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [normalizedEmail, cleanOtp]
    );

    if (otpRows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired OTP. Please request a new OTP.' });
    }

    await pool.query('UPDATE otp_verifications SET is_used = 1 WHERE id = ?', [otpRows[0].id]);

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      "INSERT INTO users (name, email, phone, password_hash, role, status, is_verified) VALUES (?, ?, ?, ?, 'user', 'ACTIVE', 1)",
      [name.trim(), normalizedEmail, phone.trim(), passwordHash]
    );

    const user = {
      id: result.insertId,
      name: name.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      role: 'user',
      status: 'ACTIVE',
      is_verified: 1
    };

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'dev_secret_key',
      { expiresIn: '24h' }
    );

    res.status(201).json({ message: 'OTP verified! Registration successful.', token, user });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    console.error('Register error:', err);
    res.status(500).json({ error: 'Failed to register user.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, name, email, phone, password_hash, role, status, is_verified FROM users WHERE email = ?',
      [email.trim().toLowerCase()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const dbUser = rows[0];
    if (dbUser.status === 'BLOCKED') {
      return res.status(403).json({ error: 'Your account is BLOCKED. Contact admin.' });
    }

    const match = await bcrypt.compare(password, dbUser.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      phone: dbUser.phone,
      role: dbUser.role,
      status: dbUser.status,
      is_verified: dbUser.is_verified
    };

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'dev_secret_key',
      { expiresIn: '24h' }
    );

    res.json({ message: 'Login successful.', token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Failed to log in.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const [[stats]] = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM bookings WHERE user_id = ? AND booking_status = 'CONFIRMED') AS active_bookings,
        (SELECT COUNT(*) FROM reviews WHERE user_id = ?) AS total_reviews`,
      [req.user.id, req.user.id]
    );
    res.json({ user: req.user, stats });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

module.exports = router;
