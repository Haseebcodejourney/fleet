import time
import sqlite3
import urllib.request
import json

# 1) create a unique email like smoke_<timestamp>@example.com
timestamp = int(time.time())
email = f"smoke_{timestamp}@example.com"
password = "StrongPassword123!"
full_name = "Smoke Test User"

print(f"Unique Email: {email}")

# 2) POST to http://127.0.0.1:8000/auth/register with strong password and individual account_type
register_url = "http://127.0.0.1:8000/auth/register"
register_data = {
    "email": email,
    "full_name": full_name,
    "password": password,
    "account_type": "individual",
    "company_name": None
}

req_data = json.dumps(register_data).encode('utf-8')
req = urllib.request.Request(
    register_url, 
    data=req_data, 
    headers={'Content-Type': 'application/json'}
)

print("Registering...")
try:
    with urllib.request.urlopen(req) as resp:
        reg_status = resp.status
        reg_body = json.loads(resp.read().decode('utf-8'))
        print(f"Register Status Code: {reg_status}")
        print(f"Register Response: {reg_body}")
except Exception as e:
    print(f"Register failed: {e}")
    exit(1)

# 3) open sqlite database truck_app.db and read users.email_verification_token for that email
print("Connecting to DB...")
try:
    conn = sqlite3.connect('truck_app.db')
    cursor = conn.cursor()
    cursor.execute("SELECT email_verification_token FROM users WHERE email = ?;", (email,))
    row = cursor.fetchone()
    if not row:
        print("User not found in database!")
        conn.close()
        exit(1)
    token = row[0]
    print(f"Verification token from DB: {token}")
    conn.close()
except Exception as e:
    print(f"DB Read failed: {e}")
    exit(1)

# 4) verify by code when delivery is configured; otherwise confirm immediate login.
if token:
    verify_url = "http://127.0.0.1:8000/auth/verify-registration-code"
    verify_data = {"email": email, "code": token}
    verify_req = urllib.request.Request(
        verify_url,
        data=json.dumps(verify_data).encode('utf-8'),
        headers={'Content-Type': 'application/json'}
    )
    print("Verifying registration...")
    try:
        with urllib.request.urlopen(verify_req) as resp:
            print(f"Verify Status Code: {resp.status}")
            print(f"Verify Response: {json.loads(resp.read().decode('utf-8'))}")
    except Exception as e:
        print(f"Verify failed: {e}")
        exit(1)
elif not reg_body.get("is_active"):
    print("Registration is inactive but has no verification token.")
    exit(1)
else:
    print("No email delivery channel is configured; registration is active without verification.")

login_url = "http://127.0.0.1:8000/auth/login"
login_req = urllib.request.Request(
    login_url,
    data=json.dumps({"email": email, "password": password}).encode('utf-8'),
    headers={'Content-Type': 'application/json'}
)
try:
    with urllib.request.urlopen(login_req) as resp:
        print(f"Login Status Code: {resp.status}")
        print("Flow passed successfully!")
except Exception as e:
    print(f"Login failed: {e}")
    exit(1)
