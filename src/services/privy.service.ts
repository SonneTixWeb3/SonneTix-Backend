import { PrivyClient } from '@privy-io/server-auth';
import { config } from '../config';

export class PrivyService {
  private static client: PrivyClient;

  static initialize() {
    if (!config.privy.appId || !config.privy.appSecret) {
      throw new Error('Privy configuration is missing. Please set PRIVY_APP_ID and PRIVY_APP_SECRET in your .env file');
    }

    this.client = new PrivyClient(config.privy.appId, config.privy.appSecret);
    console.log('Privy authentication service initialized');
  }

  static getClient(): PrivyClient {
    if (!this.client) {
      this.initialize();
    }
    return this.client;
  }

  /**
   * Verify a Privy access token
   * @param accessToken - The access token from the frontend
   * @returns The verified user claims including wallet address and user ID
   */
  static async verifyToken(accessToken: string) {
    try {
      const client = this.getClient();
      const verifiedClaims = await client.verifyAuthToken(accessToken);

      return {
        userId: verifiedClaims.userId,
        appId: verifiedClaims.appId,
        issuedAt: verifiedClaims.issuedAt,
        expiration: verifiedClaims.expiration,
      };
    } catch (error) {
      console.error('Token verification failed:', error);
      throw new Error('Invalid or expired token');
    }
  }

  /**
   * Get user data from Privy
   * @param userId - The Privy user ID
   * @returns User data including linked accounts and wallet addresses
   */
  static async getUser(userId: string) {
    try {
      const client = this.getClient();
      const user = await client.getUser(userId);

      // Extract wallet addresses
      const walletAddresses = user.linkedAccounts
        .filter((account) => account.type === 'wallet')
        .map((account) => ({
          address: account.address,
          chainType: account.chainType || 'ethereum',
          walletClientType: account.walletClientType,
          verifiedAt: account.verifiedAt,
        }));

      // Extract email if available
      const emailAccounts = user.linkedAccounts
        .filter((account) => account.type === 'email')
        .map((account) => ({
          email: account.address,
          verifiedAt: account.verifiedAt,
        }));

      return {
        privyUserId: user.id,
        createdAt: user.createdAt,
        wallets: walletAddresses,
        emails: emailAccounts,
        linkedAccounts: user.linkedAccounts,
      };
    } catch (error) {
      console.error('Failed to get user from Privy:', error);
      throw new Error('Failed to retrieve user data');
    }
  }

  /**
   * Get the primary wallet address for a user
   * @param userId - The Privy user ID
   * @returns The primary wallet address (first wallet or null)
   */
  static async getPrimaryWalletAddress(userId: string): Promise<string | null> {
    try {
      const userData = await this.getUser(userId);

      if (userData.wallets.length === 0) {
        return null;
      }

      // Return the first wallet address (primary)
      return userData.wallets[0].address.toLowerCase();
    } catch (error) {
      console.error('Failed to get primary wallet address:', error);
      return null;
    }
  }

  /**
   * Verify token and get wallet address in one call
   * @param accessToken - The access token from the frontend
   * @returns Object containing userId and wallet address
   */
  static async verifyAndGetWallet(accessToken: string) {
    const verifiedClaims = await this.verifyToken(accessToken);
    const walletAddress = await this.getPrimaryWalletAddress(verifiedClaims.userId);

    if (!walletAddress) {
      throw new Error('No wallet address linked to this account');
    }

    return {
      privyUserId: verifiedClaims.userId,
      walletAddress,
      issuedAt: verifiedClaims.issuedAt,
      expiration: verifiedClaims.expiration,
    };
  }
}
