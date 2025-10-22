import { ethers } from 'ethers';
import config from '../config';

// Smart contract ABIs (simplified - you'll need to import full ABIs from compiled contracts)
const TICKET_NFT_ABI = [
  'function batchMint(string memory eventId, uint256 quantity, string memory ticketType, uint256 price, string memory metadataURI) external returns (uint256[] memory)',
  'function getTicketDetails(uint256 tokenId) external view returns (string memory eventId, string memory ticketType, uint256 price, address owner, bool scanned)',
  'function isTicketValid(uint256 tokenId) external view returns (bool)',
  'function transferFrom(address from, address to, uint256 tokenId) external',
];

const TICKET_VAULT_ABI = [
  'function createVault(string memory vaultId, string memory eventId, address organizer, uint256 loanAmount, uint256 yieldRate, uint256 totalTickets, uint256 fundingDurationDays) external',
  'function fundVault(string memory vaultId, uint256 amount) external',
  'function getVaultDetails(string memory vaultId) external view returns (string memory eventId, address organizer, uint256 loanAmount, uint256 totalFunded, uint256 debtRemaining, uint256 yieldRate, uint8 status, uint256 investorCount)',
  'function reduceDebt(string memory vaultId, uint256 ticketPrice) external',
  'function settleVault(string memory vaultId, uint256 totalRevenue) external',
];

const GATE_SCANNER_ABI = [
  'function scanTicket(uint256 tokenId, string memory attendanceMetadataURI) external returns (uint256)',
  'function registerEvent(string memory eventId, address vaultAddress, address organizerAddress) external',
  'function getEventStats(string memory eventId) external view returns (uint256 totalScans, address vaultAddress, address organizerAddress)',
];

const MOCK_USDC_ABI = [
  'function balanceOf(address account) external view returns (uint256)',
  'function transfer(address to, uint256 amount) external returns (bool)',
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function transferFrom(address from, address to, uint256 amount) external returns (bool)',
  'function decimals() external pure returns (uint8)',
];

class BlockchainService {
  private provider: ethers.JsonRpcProvider;
  private platformWallet: ethers.Wallet;
  private ticketNFT: ethers.Contract;
  private ticketVault: ethers.Contract;
  private gateScanner: ethers.Contract;
  private mockUSDC: ethers.Contract;

  constructor() {
    this.provider = new ethers.JsonRpcProvider(config.baseSepoliaRpc);
    this.platformWallet = new ethers.Wallet(config.platformPrivateKey, this.provider);

    this.ticketNFT = new ethers.Contract(
      config.contracts.ticketNFT,
      TICKET_NFT_ABI,
      this.platformWallet
    );

    this.ticketVault = new ethers.Contract(
      config.contracts.ticketVault,
      TICKET_VAULT_ABI,
      this.platformWallet
    );

    this.gateScanner = new ethers.Contract(
      config.contracts.gateScanner,
      GATE_SCANNER_ABI,
      this.platformWallet
    );

    this.mockUSDC = new ethers.Contract(
      config.contracts.mockUSDC,
      MOCK_USDC_ABI,
      this.platformWallet
    );
  }

  // ========== TicketNFT Functions ==========

  async mintTickets(
    eventId: string,
    quantity: number,
    ticketType: string,
    price: number,
    metadataURI: string
  ): Promise<number[]> {
    const priceInWei = ethers.parseUnits(price.toString(), 6); // USDC has 6 decimals
    const tx = await this.ticketNFT.batchMint(eventId, quantity, ticketType, priceInWei, metadataURI);
    await tx.wait();

    // Parse TokenIds from event logs
    const tokenIds: number[] = [];
    // You'll need to parse the TicketMinted events to get tokenIds
    return tokenIds;
  }

  async getTicketDetails(tokenId: number) {
    const details = await this.ticketNFT.getTicketDetails(tokenId);
    return {
      eventId: details[0],
      ticketType: details[1],
      price: ethers.formatUnits(details[2], 6),
      owner: details[3],
      scanned: details[4],
    };
  }

  async isTicketValid(tokenId: number): Promise<boolean> {
    return await this.ticketNFT.isTicketValid(tokenId);
  }

  // ========== TicketVault Functions ==========

  async createVault(
    vaultId: string,
    eventId: string,
    organizer: string,
    loanAmount: number,
    yieldRate: number,
    totalTickets: number,
    fundingDurationDays: number
  ): Promise<string> {
    const loanAmountInWei = ethers.parseUnits(loanAmount.toString(), 6);
    const yieldRateBps = yieldRate * 100; // Convert to basis points

    const tx = await this.ticketVault.createVault(
      vaultId,
      eventId,
      organizer,
      loanAmountInWei,
      yieldRateBps,
      totalTickets,
      fundingDurationDays
    );

    const receipt = await tx.wait();
    return receipt.hash;
  }

  async getVaultDetails(vaultId: string) {
    const details = await this.ticketVault.getVaultDetails(vaultId);
    return {
      eventId: details[0],
      organizer: details[1],
      loanAmount: ethers.formatUnits(details[2], 6),
      totalFunded: ethers.formatUnits(details[3], 6),
      debtRemaining: ethers.formatUnits(details[4], 6),
      yieldRate: Number(details[5]) / 100, // Convert from basis points
      status: this.parseVaultStatus(Number(details[6])),
      investorCount: Number(details[7]),
    };
  }

  async reduceVaultDebt(vaultId: string, ticketPrice: number): Promise<string> {
    const priceInWei = ethers.parseUnits(ticketPrice.toString(), 6);
    const tx = await this.ticketVault.reduceDebt(vaultId, priceInWei);
    const receipt = await tx.wait();
    return receipt.hash;
  }

  // ========== GateScanner Functions ==========

  async scanTicket(tokenId: number, attendanceMetadataURI: string): Promise<number> {
    const tx = await this.gateScanner.scanTicket(tokenId, attendanceMetadataURI);
    await tx.wait();

    // Parse AttendanceProofIssued event to get attendance token ID
    return 0; // Placeholder
  }

  async registerEvent(eventId: string, vaultAddress: string, organizerAddress: string): Promise<string> {
    const tx = await this.gateScanner.registerEvent(eventId, vaultAddress, organizerAddress);
    const receipt = await tx.wait();
    return receipt.hash;
  }

  // ========== USDC Functions ==========

  async getUSDCBalance(address: string): Promise<string> {
    const balance = await this.mockUSDC.balanceOf(address);
    return ethers.formatUnits(balance, 6);
  }

  async transferUSDC(to: string, amount: number): Promise<string> {
    const amountInWei = ethers.parseUnits(amount.toString(), 6);
    const tx = await this.mockUSDC.transfer(to, amountInWei);
    const receipt = await tx.wait();
    return receipt.hash;
  }

  // ========== Utility Functions ==========

  private parseVaultStatus(status: number): string {
    const statuses = ['FUNDING', 'ACTIVE', 'SETTLED', 'DEFAULTED'];
    return statuses[status] || 'UNKNOWN';
  }

  async getTransactionReceipt(txHash: string) {
    return await this.provider.getTransactionReceipt(txHash);
  }

  async estimateGas(contractMethod: any, ...args: any[]): Promise<string> {
    const gasEstimate = await contractMethod.estimateGas(...args);
    return ethers.formatUnits(gasEstimate, 'gwei');
  }
}

export default new BlockchainService();
