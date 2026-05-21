# Simple Payment Wallet API

A Node.js + Express + MongoDB backend with Razorpay payment integration.

## Tech Stack
- Node.js + Express.js
- MongoDB + Mongoose
- Razorpay (payment gateway)
- JWT (authentication)
- bcryptjs (password hashing)

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
```
Edit `.env` and fill in your values:
```
PORT=5000
MONGO_URI=mongodb://localhost:27017/walletdb
JWT_SECRET=any_long_random_string
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxx
RAZORPAY_KEY_SECRET=your_secret_here
```

### 3. Start the server
```bash
# Development (with auto-reload)
npm run dev

# Production
npm start
```

---

## API Endpoints

### Auth
| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/api/auth/signup` | Register new user | ❌ |
| POST | `/api/auth/login` | Login and get token | ❌ |

### Wallet
| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | `/api/wallet/balance` | Get wallet balance | ✅ |
| GET | `/api/wallet/transactions` | Get transaction history | ✅ |

### Payments
| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/api/payment/order` | Create Razorpay order | ✅ |
| POST | `/api/payment/verify` | Verify payment & credit wallet | ✅ |
| POST | `/api/payment/refund` | Refund a payment (Bonus) | ✅ |
| POST | `/api/payment/webhook` | Razorpay webhook handler (Bonus) | ❌ |

---

## Request Examples

### Signup
```json
POST /api/auth/signup
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "123456"
}
```

### Login
```json
POST /api/auth/login
{
  "email": "john@example.com",
  "password": "123456"
}
```

### Create Order
```json
POST /api/payment/order
Authorization: Bearer <token>
{
  "amount": 500
}
```

### Verify Payment
```json
POST /api/payment/verify
Authorization: Bearer <token>
{
  "razorpay_order_id": "order_xxx",
  "razorpay_payment_id": "pay_xxx",
  "razorpay_signature": "signature_string"
}
```

### Refund (Bonus)
```json
POST /api/payment/refund
Authorization: Bearer <token>
{
  "paymentId": "pay_xxx",
  "amount": 200
}
```

---

## Get Razorpay Test Keys
1. Go to [razorpay.com](https://razorpay.com) and create a free account
2. Dashboard → Settings → API Keys → Generate Test Keys
3. Copy Key ID and Key Secret into your `.env`
