# Privy Integration Guide for SonneTix Backend

This guide explains how to set up and use Privy authentication in the SonneTix backend.

## What is Privy?

Privy is a Web3 authentication service that provides:
- Wallet connection (MetaMask, Coinbase Wallet, WalletConnect, etc.)
- Email-based embedded wallets (for users without crypto wallets)
- Social logins (Google, Twitter, Discord, etc.)
- Token-based authentication for your backend

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Privy React SDK (@privy-io/react-auth)              │   │
│  │  - User clicks "Login"                               │   │
│  │  - Privy UI appears                                  │   │
│  │  - User connects wallet or logs in with email        │   │
│  │  - Privy returns access token                        │   │
│  └──────────────────────────────────────────────────────┘   │
│                          │                                   │
│                          ▼                                   │
│              Send access token to backend                    │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                      Backend (This API)                      │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Privy Server SDK (@privy-io/server-auth)            │   │
│  │  1. Verify access token                              │   │
│  │  2. Extract user ID and wallet address               │   │
│  │  3. Find/create user in database                     │   │
│  │  4. Return user profile                              │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Setup Instructions

### 1. Get Privy Credentials

1. Go to [Privy Dashboard](https://dashboard.privy.io/)
2. Create a new app or select existing app
3. Copy your:
   - **App ID** (looks like: `clabcd1234567890`)
   - **App Secret** (from Settings → API Keys)

### 2. Configure Environment Variables

Add to your `.env` file:

```bash
PRIVY_APP_ID=your_privy_app_id_from_dashboard
PRIVY_APP_SECRET=your_privy_app_secret_from_dashboard
```

### 3. Run Database Migration

The Prisma schema has been updated to include:
- `privyUserId` field (unique identifier from Privy)
- `email` is now optional (not all users have email)
- New KYC status: `NOT_SUBMITTED`

Run migration:

```bash
cd /home/fabian/Code/web3/SonneTix/SonneTix-Backend
npm run prisma:migrate
```

### 4. Start the Server

```bash
npm run dev
```

The auth routes will be available at: `http://localhost:3000/api/v1/auth`

## API Endpoints

### POST /api/v1/auth/login

Authenticate user with Privy access token.

**Request:**
```json
{
  "accessToken": "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "walletAddress": "0x1234...",
      "email": "user@example.com",
      "role": "FAN",
      "kycStatus": "NOT_SUBMITTED",
      "isActive": true,
      "createdAt": "2025-10-21T...",
      "organizer": null
    },
    "privyUser": {
      "userId": "did:privy:clabcd...",
      "wallets": [
        {
          "address": "0x1234...",
          "chainType": "ethereum",
          "walletClient": "metamask",
          "verifiedAt": "2025-10-21T..."
        }
      ],
      "emails": [
        {
          "email": "user@example.com",
          "verifiedAt": "2025-10-21T..."
        }
      ]
    }
  }
}
```

### GET /api/v1/auth/me

Get current user profile (requires authentication).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "walletAddress": "0x1234...",
    "email": "user@example.com",
    "role": "FAN",
    "kycStatus": "NOT_SUBMITTED",
    "isActive": true,
    "createdAt": "2025-10-21T...",
    "organizer": null,
    "investments": [],
    "tickets": []
  }
}
```

### PUT /api/v1/auth/profile

Update user profile (requires authentication).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Request:**
```json
{
  "email": "newemail@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "walletAddress": "0x1234...",
    "email": "newemail@example.com",
    "role": "FAN",
    "kycStatus": "NOT_SUBMITTED"
  }
}
```

### POST /api/v1/auth/become-organizer

Request to become an organizer (requires authentication).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Request:**
```json
{
  "companyName": "My Event Company"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "walletAddress": "0x1234...",
    "role": "ORGANIZER",
    "organizer": {
      "id": "uuid",
      "companyName": "My Event Company",
      "reputationScore": 0,
      "totalEvents": 0,
      "isVerified": false
    }
  }
}
```

### POST /api/v1/auth/logout

Logout (client-side should clear Privy session).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response:**
```json
{
  "success": true,
  "message": "Logged out successfully. Clear your Privy session on the client."
}
```

## Using Authentication Middleware

### Protect Routes with Authentication

```typescript
import { authenticate } from '../middleware/auth.middleware';

router.get('/protected', authenticate, (req, res) => {
  // req.user is available here
  console.log(req.user.walletAddress);
  res.json({ message: 'You are authenticated!' });
});
```

### Require Specific Roles

```typescript
import { authenticate, requireRole } from '../middleware/auth.middleware';

// Only organizers can access
router.post('/create-event',
  authenticate,
  requireRole('ORGANIZER'),
  (req, res) => {
    // Only ORGANIZER role can access this
  }
);

// Multiple roles allowed
router.get('/admin-or-organizer',
  authenticate,
  requireRole('ADMIN', 'ORGANIZER'),
  (req, res) => {
    // ADMIN or ORGANIZER can access
  }
);
```

### Require KYC Verification

```typescript
import { authenticate, requireKYC } from '../middleware/auth.middleware';

router.post('/invest',
  authenticate,
  requireKYC,
  (req, res) => {
    // Only KYC-approved users can invest
  }
);
```

### Optional Authentication

```typescript
import { optionalAuth } from '../middleware/auth.middleware';

// Public endpoint that can optionally use auth data
router.get('/events', optionalAuth, (req, res) => {
  if (req.user) {
    // User is logged in, show personalized data
  } else {
    // User is not logged in, show public data
  }
});
```

## Frontend Integration (Coming Soon)

When you create your frontend, install Privy:

```bash
npm install @privy-io/react-auth
```

Example React integration:

```tsx
import { PrivyProvider, usePrivy } from '@privy-io/react-auth';

// Wrap your app
function App() {
  return (
    <PrivyProvider appId="your_privy_app_id">
      <YourApp />
    </PrivyProvider>
  );
}

// Login component
function LoginButton() {
  const { login, authenticated, getAccessToken } = usePrivy();

  const handleLogin = async () => {
    await login();

    // Get access token to send to backend
    const accessToken = await getAccessToken();

    // Send to your backend
    const response = await fetch('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken })
    });

    const data = await response.json();
    console.log('User:', data.user);
  };

  return <button onClick={handleLogin}>Login with Privy</button>;
}
```

## Testing

### Using cURL

1. Get a Privy access token from your frontend (or use Privy Dashboard → Testing)

2. Test login:
```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"accessToken": "YOUR_PRIVY_ACCESS_TOKEN"}'
```

3. Test authenticated endpoint:
```bash
curl -X GET http://localhost:3000/api/v1/auth/me \
  -H "Authorization: Bearer YOUR_PRIVY_ACCESS_TOKEN"
```

## Files Created

- `src/services/privy.service.ts` - Privy authentication service
- `src/middleware/auth.middleware.ts` - Authentication middleware
- `src/controllers/auth.controller.ts` - Auth endpoints controller
- `src/routes/auth.routes.ts` - Auth routes definition
- `src/config/index.ts` - Updated with Privy config
- `prisma/schema.prisma` - Updated User model

## User Flow

1. **User visits frontend** → Clicks "Login"
2. **Privy UI appears** → User connects wallet (MetaMask, etc.) or logs in with email
3. **Frontend gets access token** → Calls `/api/v1/auth/login` with token
4. **Backend verifies token** → Creates/updates user in database
5. **Backend returns user profile** → Frontend stores token for future requests
6. **Authenticated requests** → Include `Authorization: Bearer <token>` header
7. **Backend middleware** → Verifies token on each request, attaches `req.user`

## Security Notes

- Access tokens are short-lived (configurable in Privy dashboard)
- Tokens are verified using Privy's servers (not just decoded)
- User wallet addresses are stored in lowercase for consistency
- KYC status is checked for sensitive operations
- Role-based access control is enforced at the route level

## Next Steps

1. Create the frontend application
2. Install Privy React SDK
3. Implement wallet connection UI
4. Test end-to-end authentication flow
5. Build remaining API endpoints (events, vaults, tickets)
6. Add KYC verification flow
7. Implement transaction signing with user wallets

## Support

- [Privy Documentation](https://docs.privy.io/)
- [Privy Discord](https://discord.gg/privy)
- [SonneTix Backend Issues](https://github.com/your-repo/issues)
