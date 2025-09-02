import { ethers } from 'ethers';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface WalletConnection {
  address: string;
  provider: ethers.BrowserProvider;
  signer: ethers.JsonRpcSigner;
  chainId: number;
}

export interface TransactionRequest {
  to: string;
  value?: string;
  data?: string;
  gasLimit?: string;
  gasPrice?: string;
}

export class WalletService {
  private connection: WalletConnection | null = null;

  async connectMetaMask(): Promise<WalletConnection> {
    try {
      if (!window.ethereum) {
        throw new Error('MetaMask not installed');
      }

      // Request account access
      await window.ethereum.request({ method: 'eth_requestAccounts' });
      
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();

      this.connection = {
        address,
        provider,
        signer,
        chainId: Number(network.chainId)
      };

      logger.info(`Wallet connected: ${address}`);
      return this.connection;
    } catch (error) {
      logger.error('Failed to connect MetaMask:', error);
      throw error;
    }
  }

  async connectWalletConnect(): Promise<WalletConnection> {
    // Placeholder for WalletConnect integration
    throw new Error('WalletConnect integration not yet implemented');
  }

  async disconnect(): Promise<void> {
    this.connection = null;
    logger.info('Wallet disconnected');
  }

  getConnection(): WalletConnection | null {
    return this.connection;
  }

  async signTransaction(transaction: TransactionRequest): Promise<string> {
    if (!this.connection) {
      throw new Error('Wallet not connected');
    }

    try {
      const tx = await this.connection.signer.sendTransaction(transaction);
      logger.info(`Transaction signed: ${tx.hash}`);
      return tx.hash;
    } catch (error) {
      logger.error('Failed to sign transaction:', error);
      throw error;
    }
  }

  async signMessage(message: string): Promise<string> {
    if (!this.connection) {
      throw new Error('Wallet not connected');
    }

    try {
      const signature = await this.connection.signer.signMessage(message);
      logger.info('Message signed successfully');
      return signature;
    } catch (error) {
      logger.error('Failed to sign message:', error);
      throw error;
    }
  }

  async getBalance(): Promise<string> {
    if (!this.connection) {
      throw new Error('Wallet not connected');
    }

    try {
      const balance = await this.connection.provider.getBalance(this.connection.address);
      return ethers.formatEther(balance);
    } catch (error) {
      logger.error('Failed to get balance:', error);
      throw error;
    }
  }

  async switchNetwork(chainId: number): Promise<void> {
    if (!window.ethereum) {
      throw new Error('MetaMask not installed');
    }

    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${chainId.toString(16)}` }],
      });
      logger.info(`Switched to network: ${chainId}`);
    } catch (error) {
      logger.error('Failed to switch network:', error);
      throw error;
    }
  }

  async addToken(tokenAddress: string, tokenSymbol: string, tokenDecimals: number): Promise<void> {
    if (!window.ethereum) {
      throw new Error('MetaMask not installed');
    }

    try {
      await window.ethereum.request({
        method: 'wallet_watchAsset',
        params: {
          type: 'ERC20',
          options: {
            address: tokenAddress,
            symbol: tokenSymbol,
            decimals: tokenDecimals,
          },
        },
      });
      logger.info(`Token added: ${tokenSymbol}`);
    } catch (error) {
      logger.error('Failed to add token:', error);
      throw error;
    }
  }
}

// Global wallet service instance
export const walletService = new WalletService();