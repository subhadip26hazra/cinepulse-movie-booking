const BASE_URL = 'http://localhost:3000';

async function registerAndGetToken(name, email) {
  const res = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'password123' })
  });
  const data = await res.json();
  if (data.token) return data.token;
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123' })
  });
  return (await loginRes.json()).token;
}

async function bookSeat(token, showtime_id, seat_number) {
  const res = await fetch(`${BASE_URL}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ showtime_id, seat_number, payment_method: 'UPI' })
  });
  return { status: res.status, body: await res.json() };
}

async function run() {
  const stamp = Date.now();
  const showtimeId = 1;
  console.log('--- Test 1: 5 users racing for seat A1 ---');
  const tokens = await Promise.all([1, 2, 3, 4, 5].map((i) => registerAndGetToken(`User ${i}`, `racer${i}_${stamp}@example.com`)));
  const sameSeat = await Promise.all(tokens.map((t) => bookSeat(t, showtimeId, 'A1')));
  sameSeat.forEach((r, i) => console.log(`User ${i + 1}: HTTP ${r.status} ->`, r.body.message || r.body.error));

  console.log('\n--- Test 2: 1 user trying to book 2 seats (B1 & B2) ---');
  const t = await registerAndGetToken('Double Booker', `double_${stamp}@example.com`);
  const dbl = await Promise.all([bookSeat(t, showtimeId, 'B1'), bookSeat(t, showtimeId, 'B2')]);
  dbl.forEach((r, i) => console.log(`Attempt ${i + 1}: HTTP ${r.status} ->`, r.body.message || r.body.error));
}

run().catch(console.error);
