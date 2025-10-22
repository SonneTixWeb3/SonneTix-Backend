import dotenv from 'dotenv';

dotenv.config();

export const config = {
  // Server
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  apiVersion: process.env.API_VERSION || 'v1',

  // Database
  databaseUrl: process.env.DATABASE_URL || '',

  // JWT
  jwtSecret: process.env.JWT_SECRET || 'your-secret-key',
  jwtExpiration: process.env.JWT_EXPIRATION || '7d',

  // Privy
  privy: {
    appId: process.env.PRIVY_APP_ID || '',
    appSecret: process.env.PRIVY_APP_SECRET || '',
  },

  // Blockchain
  baseSepoliaRpc: process.env.BASE_SEPOLIA_RPC_URL || 'https://sepolia.base.org',
  chainId: parseInt(process.env.CHAIN_ID || '84532', 10),

  // Smart Contracts
  contracts: {
    mockUSDC: process.env.MOCK_USDC_ADDRESS || '',
    ticketNFT: process.env.TICKET_NFT_ADDRESS || '',
    attendanceNFT: process.env.ATTENDANCE_NFT_ADDRESS || '',
    escrow: process.env.ESCROW_ADDRESS || '',
    gateScanner: process.env.GATE_SCANNER_ADDRESS || '',
    ticketVault: process.env.TICKET_VAULT_ADDRESS || '',
  },

  // Platform Wallet
  platformPrivateKey: process.env.PLATFORM_PRIVATE_KEY || '',
  platformWalletAddress: process.env.PLATFORM_WALLET_ADDRESS || '',

  // IDRX
  idrx: {
    apiUrl: process.env.IDRX_API_URL || 'https://api.idrx.com',
    apiKey: process.env.IDRX_API_KEY || '',
    merchantId: process.env.IDRX_MERCHANT_ID || '',
  },

  // IPFS
  ipfs: {
    apiUrl: process.env.IPFS_API_URL || 'https://api.pinata.cloud',
    apiKey: process.env.IPFS_API_KEY || '',
    apiSecret: process.env.IPFS_API_SECRET || '',
  },

  // Redis
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || '',
  },

  // Email
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.EMAIL_FROM || 'noreply@gatepay.com',
  },

  // AI Service
  ai: {
    serviceUrl: process.env.AI_SERVICE_URL || '',
    apiKey: process.env.AI_SERVICE_API_KEY || '',
  },

  // Platform Settings
  platformFeePercentage: parseFloat(process.env.PLATFORM_FEE_PERCENTAGE || '3'),
  defaultYieldRate: parseFloat(process.env.DEFAULT_YIELD_RATE || '10'),
  maxVaultFundingDays: parseInt(process.env.MAX_VAULT_FUNDING_DAYS || '30', 10),
};

export default config;
