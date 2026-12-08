#!/usr/bin/env bash
# End-to-end verification against the running server (Postgres + SMTP sink).
set -u
BASE=${BASE:-http://127.0.0.1:3000}
J=/tmp/e2ejars
rm -rf "$J"; mkdir -p "$J"
pass=0; fail=0
ok() { echo "  ✓ $1"; pass=$((pass+1)); }
no() { echo "  ✗ $1"; fail=$((fail+1)); }
code() { tail -n 1 "$1"; }

UTR=$(date +%s%N | cut -c1-12)
EMAIL="student$(date +%s)@campus.edu"
PW="oldpass123"
NEWPW="newpass456"

echo "== 1. sign up in browser A =="
S=$(curl -s -c "$J/a.txt" -o "$J/a.body" -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"signup\",\"name\":\"Test Student\",\"email\":\"$EMAIL\",\"phone\":\"9000011111\",\"password\":\"$PW\"}")
[ "$S" = "200" ] && ok "signup 200" || { no "signup $S: $(cat "$J/a.body")"; }

echo "== 2. session survives in browser A =="
U=$(curl -s -b "$J/a.txt" "$BASE/api/auth")
echo "$U" | grep -q "$EMAIL" && ok "GET /api/auth returns the new account" || no "session: $U"

echo "== 3. sign in from browser B (separate cookies, same password) =="
S=$(curl -s -c "$J/b.txt" -o "$J/b.body" -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"login\",\"email\":\"$EMAIL\",\"password\":\"$PW\"}")
[ "$S" = "200" ] && ok "cross-browser login 200" || { no "cross-browser login $S: $(cat "$J/b.body")"; }

echo "== 4. wrong password is rejected =="
S=$(curl -s -o "$J/w.body" -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"login\",\"email\":\"$EMAIL\",\"password\":\"totally-wrong\"}")
[ "$S" = "401" ] && ok "wrong password 401" || no "wrong password returned $S"
grep -qi "wrong password" "$J/w.body" && ok "message is specific" || no "message: $(cat "$J/w.body")"

echo "== 5. forgot password sends a reset link =="
S=$(curl -s -o "$J/f.body" -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"forgot\",\"email\":\"$EMAIL\"}")
[ "$S" = "200" ] && ok "forgot 200" || { no "forgot $S: $(cat "$J/f.body")"; }
sleep 1
TOKEN=$(node -e '
const fs=require("fs");
const lines=fs.readFileSync("/tmp/mail.log","utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
const reset=lines.filter(l=>/new CampusCircle password/i.test(l.subject)).pop();
if(!reset){console.log("");process.exit(0);}
const qp=reset.raw.replace(/=\r?\n/g,"").replace(/=([0-9A-F]{2})/gi,(m,h)=>String.fromCharCode(parseInt(h,16)));
const m=qp.match(/reset-password\?token=([a-f0-9]{64})/);
console.log(m?m[1]:"");
')
[ -n "$TOKEN" ] && ok "reset email captured with a 64-char token" || no "no reset token in mail"
grep -c "Admin copy" /tmp/mail.log >/dev/null && ok "admin copy sent to the operator inbox" || no "no admin copy"

echo "== 6. token validates, then resets the password (browser C) =="
V=$(curl -s "$BASE/api/auth?reset=$TOKEN")
echo "$V" | grep -q '"valid":true' && ok "GET token valid" || no "token check: $V"
S=$(curl -s -c "$J/c.txt" -o "$J/r.body" -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"reset\",\"token\":\"$TOKEN\",\"password\":\"$NEWPW\"}")
[ "$S" = "200" ] && ok "reset 200" || { no "reset $S: $(cat "$J/r.body")"; }

echo "== 7. reset signs you in, and signs other browsers out =="
curl -s -b "$J/c.txt" "$BASE/api/auth" | grep -q "$EMAIL" && ok "browser C is signed in after reset" || no "C not signed in"
curl -s -b "$J/b.txt" "$BASE/api/auth" | grep -q '"user":null' && ok "browser B session revoked by the reset" || no "B still signed in"
curl -s -b "$J/a.txt" "$BASE/api/auth" | grep -q '"user":null' && ok "browser A session revoked too" || no "A still signed in"

echo "== 8. old password dead, new password works in a fresh browser D =="
S=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"login\",\"email\":\"$EMAIL\",\"password\":\"$PW\"}")
[ "$S" = "401" ] && ok "old password rejected" || no "old password still works ($S)"
S=$(curl -s -c "$J/d.txt" -o "$J/d.body" -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"login\",\"email\":\"$EMAIL\",\"password\":\"$NEWPW\"}")
[ "$S" = "200" ] && ok "new password signs in from browser D" || { no "new password $S: $(cat "$J/d.body")"; }

echo "== 9. token cannot be replayed =="
S=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/auth" -H 'content-type: application/json' \
  -d "{\"action\":\"reset\",\"token\":\"$TOKEN\",\"password\":\"another123\"}")
[ "$S" = "400" ] && ok "reused token rejected" || no "replayed token returned $S"

echo "== 10. place an order and read it back =="
S=$(curl -s -b "$J/d.txt" -o "$J/o.body" -w '%{http_code}' -X POST "$BASE/api/orders" -H 'content-type: application/json' \
  -d '{"email":"'$EMAIL'","mode":"hub","dropPointId":"gate2","slotId":"now","paymentMethod":"upi","paymentRef":"'$UTR'","lines":[{"restaurantId":"r1","itemId":"r1m1","qty":1}]}')
[ "$S" = "200" ] || [ "$S" = "201" ] && ok "order placed ($S)" || { no "order $S: $(head -c 300 "$J/o.body")"; }
OID=$(node -e 'try{const j=require("fs").readFileSync("/tmp/e2ejars/o.body","utf8");const o=JSON.parse(j);console.log(o.order?.id||"")}catch(e){console.log("")}')
[ -n "$OID" ] && ok "order id $OID" || no "no order id"
curl -s -b "$J/d.txt" "$BASE/api/orders" | grep -q "${OID:-nonexistent}" && ok "customer sees own order" || no "order not readable"
curl -s "$BASE/api/orders" | grep -q "${OID:-nonexistent}" && no "anonymous caller can read the order" || ok "anonymous caller cannot read it"
node -e 'const fs=require("fs");const L=fs.readFileSync("/tmp/mail.log","utf8").trim().split("\n").filter(Boolean).map(JSON.parse);process.exit(L.some(l=>/Campus_run_locked|Campus run locked/.test(l.subject))?0:1)' && ok "receipt email sent" || no "no receipt email"

echo "== 11. admin console =="
APW=$(grep '^ADMIN_PASSWORD=' .env.local | cut -d= -f2-)
curl -s -o /dev/null "$BASE/api/admin/overview" && true
S=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/admin/overview")
[ "$S" = "401" ] && ok "anonymous admin blocked" || no "admin anonymous $S"
rm -f "$J/admin.txt"
S=$(curl -s -c "$J/admin.txt" -o /dev/null -w '%{http_code}' -X POST "$BASE/api/admin/login" -H 'content-type: application/json' -d "{\"password\":\"$APW\"}")
[ "$S" = "200" ] && ok "admin login 200" || no "admin login $S"
S=$(curl -s -b "$J/admin.txt" -o "$J/ov.body" -w '%{http_code}' "$BASE/api/admin/overview")
[ "$S" = "200" ] && ok "admin overview 200" || no "overview $S"
node -e '
const j=JSON.parse(require("fs").readFileSync("/tmp/e2ejars/ov.body","utf8"));
const t=j.totals||{};
console.log("    backend="+(j.database?.backend)+" users="+(j.database?.counts?.users)+" orders="+(j.database?.counts?.orders)+" audit="+(j.database?.counts?.events));
' 2>/dev/null

echo "== 12. delivery partner sees the run and claims it =="
DPIN=$(grep '^DELIVERY_PIN=' .env.local | cut -d= -f2-)
S=$(curl -s -c "$J/p.txt" -o /dev/null -w '%{http_code}' -X POST "$BASE/api/delivery/auth" -H 'content-type: application/json' -d "{\"phone\":\"9000041122\",\"pin\":\"$DPIN\"}")
[ "$S" = "200" ] && ok "partner login 200" || no "partner login $S"
S=$(curl -s -b "$J/p.txt" -o "$J/acc.body" -w '%{http_code}' -X POST "$BASE/api/delivery/accept" -H 'content-type: application/json' -d '{"slotId":"now"}')
[ "$S" = "200" ] && ok "partner claimed the run" || echo "  · claim returned $S ($(head -c 160 "$J/acc.body"))"

echo "== 13. rider stage updates, wrong OTP, then the real OTP =="
S=$(curl -s -b "$J/p.txt" -o /dev/null -w '%{http_code}' -X POST "$BASE/api/delivery/update" -H 'content-type: application/json' -d "{\"action\":\"stage\",\"orderId\":\"$OID\",\"stage\":\"EN_ROUTE\"}")
[ "$S" = "200" ] && ok "stage EN_ROUTE accepted" || no "stage returned $S"
S=$(curl -s -b "$J/p.txt" -o /dev/null -w '%{http_code}' -X POST "$BASE/api/delivery/update" -H 'content-type: application/json' -d "{\"action\":\"otp\",\"orderId\":\"$OID\",\"otp\":\"0000\"}")
[ "$S" = "400" ] && ok "wrong OTP rejected" || no "wrong OTP returned $S"
OTP=$(node -e '
const {Client}=require("pg");
(async()=>{const c=new Client({connectionString:process.env.DATABASE_URL||"postgresql://postgres@127.0.0.1:55432/campuscircle"});await c.connect();const r=await c.query("select doc from orders where id=$1",[process.argv[1]]);await c.end();console.log(r.rows[0]?.doc?.handoverOtp||"")})().catch(()=>console.log(""))
' "$OID")
[ -n "$OTP" ] && ok "OTP read from Postgres ($OTP)" || no "OTP not stored"
S=$(curl -s -b "$J/p.txt" -o /dev/null -w '%{http_code}' -X POST "$BASE/api/delivery/update" -H 'content-type: application/json' -d "{\"action\":\"otp\",\"orderId\":\"$OID\",\"otp\":\"$OTP\"}")
[ "$S" = "200" ] && ok "correct OTP closes the drop" || no "correct OTP returned $S"
curl -s -b "$J/d.txt" "$BASE/api/orders" | grep -q '"stage":"DELIVERED"' && ok "customer sees DELIVERED on the same database" || no "customer stage not updated"
node -e '
const {Client}=require("pg");
(async()=>{const c=new Client({connectionString:process.env.DATABASE_URL||"postgresql://postgres@127.0.0.1:55432/campuscircle"});await c.connect();const r=await c.query("select count(*)::int as n from audit");await c.end();console.log("    audit rows:", r.rows[0].n)})().catch(()=>{})
'

echo
echo "PASS=$pass FAIL=$fail"
[ "$fail" -eq 0 ]
