# GatePay Vault - Backend API

Express.js + TypeScript backend for the GatePay Vault system on Base Sepolia.

## 📦 Tech Stack

- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: PostgreSQL with Prisma ORM
- **Blockchain**: ethers.js v6
- **Network**: Base Sepolia Testnet
- **Authentication**: JWT
- **Cache**: Redis (optional)

## 🗂️ Project Structure

```
src/
├── config/          # Configuration files (env, database)
├── controllers/     # Request handlers
├── services/        # Business logic & blockchain interactions
├── routes/          # API route definitions
├── middleware/      # Express middleware (auth, validation)
├── models/          # Data models & types
├── utils/           # Helper functions
├── app.ts           # Express app setup
└── server.ts        # Server entry point
```

## 🛠️ Setup

### Prerequisites

- Node.js (v18+)
- PostgreSQL
- pnpm/npm/yarn

### Installation

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Update .env with your configuration
nano .env
```

### Database Setup

```bash
# Generate Prisma Client
npm run prisma:generate

# Run database migrations
npm run prisma:migrate

# Open Prisma Studio (optional)
npm run prisma:studio
```

## 🚀 Running the Server

### Development Mode

```bash
npm run dev
```

Server will start on `http://localhost:3000` with hot reload.

### Production Mode

```bash
# Build TypeScript
npm run build

# Start production server
npm start
```

## 📡 API Endpoints

### Health Check

```
GET /health
```

### Authentication (TODO)

```
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/verify-wallet
```

### Events (TODO)

```
GET    /api/v1/events
GET    /api/v1/events/:id
POST   /api/v1/events
PUT    /api/v1/events/:id
DELETE /api/v1/events/:id
```

### Vaults (TODO)

```
GET  /api/v1/vaults
GET  /api/v1/vaults/:id
POST /api/v1/vaults/create
POST /api/v1/vaults/:id/fund
GET  /api/v1/vaults/:id/details
```

### Tickets (TODO)

```
GET  /api/v1/tickets/:eventId
POST /api/v1/tickets/mint
POST /api/v1/tickets/purchase
GET  /api/v1/tickets/:tokenId/details
```

### Investments (TODO)

```
GET  /api/v1/investments/my-investments
POST /api/v1/investments/invest
GET  /api/v1/investments/:id
```

### Scanner (TODO)

```
POST /api/v1/scan/verify
POST /api/v1/scan/ticket
GET  /api/v1/scan/event/:eventId/stats
```

## 🔧 Environment Variables

See `.env.example` for all available configuration options.

Key variables:
- `DATABASE_URL` - PostgreSQL connection string
- `BASE_SEPOLIA_RPC_URL` - Base Sepolia RPC endpoint
- `TICKET_NFT_ADDRESS` - Deployed TicketNFT contract address
- `TICKET_VAULT_ADDRESS` - Deployed TicketVault contract address
- `PLATFORM_PRIVATE_KEY` - Platform wallet private key
- `JWT_SECRET` - JWT signing secret

## 🧪 Testing

```bash
npm test
```

## 📊 Database Schema

The database schema is defined in `prisma/schema.prisma` and includes:

- **Users**: User accounts (organizers, investors, fans)
- **Events**: Event details
- **Vaults**: Vault metadata and tracking
- **Investments**: Investment records
- **TicketNFTs**: Ticket NFT metadata
- **TicketSales**: Ticket purchase records
- **TicketScans**: Gate scan records
- **AttendanceNFTs**: Attendance proof metadata

## 🔐 Security

- Helmet.js for security headers
- CORS configuration
- JWT authentication
- Input validation with express-validator
- Environment-based secrets

## 📝 Services

### Blockchain Service

Handles all smart contract interactions:
- Minting tickets
- Creating vaults
- Funding vaults
- Scanning tickets
- USDC transfers

Located in: `src/services/blockchain.service.ts`

### Event Service (TODO)

Manages event creation and lifecycle.

### Vault Service (TODO)

Handles vault operations and tracking.

### Payment Service (TODO)

IDRX integration for fiat on/off-ramp.

## 🐳 Docker (TODO)

```bash
# Build image
docker build -t gatepay-backend .

# Run container
docker run -p 3000:3000 --env-file .env gatepay-backend
```

## 📖 API Documentation

Coming soon: Swagger/OpenAPI documentation.

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Make changes
4. Write tests
5. Submit pull request

## 📄 License

MIT License
