import { logger } from '../utils/logger';
import { config } from '../config';
import axios from 'axios';

export interface KYCDocument {
  id: string;
  type: 'PASSPORT' | 'DRIVERS_LICENSE' | 'NATIONAL_ID' | 'UTILITY_BILL' | 'BANK_STATEMENT';
  fileName: string;
  fileUrl: string;
  uploadedAt: Date;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  rejectionReason?: string;
}

export interface KYCData {
  userId: string;
  personalInfo: {
    firstName: string;
    lastName: string;
    dateOfBirth: Date;
    nationality: string;
    address: {
      street: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
    phoneNumber: string;
    email: string;
  };
  documents: KYCDocument[];
  verificationStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
  riskScore: number;
  amlStatus: 'CLEAR' | 'FLAGGED' | 'BLOCKED';
  verifiedAt?: Date;
  lastUpdated: Date;
}

export interface VerificationResult {
  success: boolean;
  verificationId: string;
  status: 'VERIFIED' | 'REJECTED' | 'PENDING';
  confidence: number;
  reasons?: string[];
  riskFactors?: string[];
}

export class KYCService {
  private kycData: Map<string, KYCData> = new Map();

  async initiateKYC(userId: string, personalInfo: KYCData['personalInfo']): Promise<string> {
    try {
      const kycData: KYCData = {
        userId,
        personalInfo,
        documents: [],
        verificationStatus: 'IN_PROGRESS',
        riskScore: 0,
        amlStatus: 'CLEAR',
        lastUpdated: new Date()
      };

      this.kycData.set(userId, kycData);
      
      // Perform initial AML screening
      await this.performAMLScreening(userId, personalInfo);
      
      logger.info(`KYC initiated for user ${userId}`);
      return userId;
    } catch (error) {
      logger.error('Failed to initiate KYC:', error);
      throw error;
    }
  }

  async uploadDocument(userId: string, documentType: KYCDocument['type'], fileName: string, fileBuffer: Buffer): Promise<string> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) {
        throw new Error('KYC not initiated for user');
      }

      // In a real implementation, upload to secure storage (S3, etc.)
      const fileUrl = `https://secure-storage.bondflowpro.com/kyc/${userId}/${fileName}`;
      
      const document: KYCDocument = {
        id: `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        type: documentType,
        fileName,
        fileUrl,
        uploadedAt: new Date(),
        verificationStatus: 'PENDING'
      };

      kycData.documents.push(document);
      kycData.lastUpdated = new Date();
      
      // Trigger document verification
      await this.verifyDocument(userId, document.id);
      
      logger.info(`Document uploaded for user ${userId}: ${documentType}`);
      return document.id;
    } catch (error) {
      logger.error('Failed to upload document:', error);
      throw error;
    }
  }

  async verifyDocument(userId: string, documentId: string): Promise<VerificationResult> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) {
        throw new Error('KYC data not found');
      }

      const document = kycData.documents.find(doc => doc.id === documentId);
      if (!document) {
        throw new Error('Document not found');
      }

      // In a real implementation, integrate with document verification service
      const verificationResult = await this.callDocumentVerificationAPI(document);
      
      document.verificationStatus = verificationResult.status === 'VERIFIED' ? 'VERIFIED' : 'REJECTED';
      if (verificationResult.status === 'REJECTED') {
        document.rejectionReason = verificationResult.reasons?.join(', ');
      }

      kycData.lastUpdated = new Date();
      
      // Check if all required documents are verified
      await this.checkKYCCompletion(userId);
      
      logger.info(`Document verification completed for user ${userId}: ${verificationResult.status}`);
      return verificationResult;
    } catch (error) {
      logger.error('Failed to verify document:', error);
      throw error;
    }
  }

  async getKYCStatus(userId: string): Promise<KYCData | null> {
    try {
      return this.kycData.get(userId) || null;
    } catch (error) {
      logger.error('Failed to get KYC status:', error);
      throw error;
    }
  }

  async updatePersonalInfo(userId: string, personalInfo: Partial<KYCData['personalInfo']>): Promise<void> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) {
        throw new Error('KYC data not found');
      }

      kycData.personalInfo = { ...kycData.personalInfo, ...personalInfo };
      kycData.lastUpdated = new Date();
      
      // Re-run AML screening if sensitive info changed
      if (personalInfo.firstName || personalInfo.lastName || personalInfo.dateOfBirth) {
        await this.performAMLScreening(userId, kycData.personalInfo);
      }
      
      logger.info(`Personal info updated for user ${userId}`);
    } catch (error) {
      logger.error('Failed to update personal info:', error);
      throw error;
    }
  }

  async performAMLScreening(userId: string, personalInfo: KYCData['personalInfo']): Promise<void> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) {
        throw new Error('KYC data not found');
      }

      // In a real implementation, integrate with AML screening service
      const amlResult = await this.callAMLScreeningAPI(personalInfo);
      
      kycData.riskScore = amlResult.riskScore;
      kycData.amlStatus = amlResult.status;
      kycData.lastUpdated = new Date();
      
      if (amlResult.status === 'FLAGGED' || amlResult.status === 'BLOCKED') {
        kycData.verificationStatus = 'REJECTED';
        logger.warn(`AML screening flagged user ${userId}: ${amlResult.reasons?.join(', ')}`);
      }
      
      logger.info(`AML screening completed for user ${userId}: ${amlResult.status}`);
    } catch (error) {
      logger.error('Failed to perform AML screening:', error);
      throw error;
    }
  }

  async approveKYC(userId: string, adminId: string): Promise<void> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) {
        throw new Error('KYC data not found');
      }

      kycData.verificationStatus = 'VERIFIED';
      kycData.verifiedAt = new Date();
      kycData.lastUpdated = new Date();
      
      logger.info(`KYC approved for user ${userId} by admin ${adminId}`);
    } catch (error) {
      logger.error('Failed to approve KYC:', error);
      throw error;
    }
  }

  async rejectKYC(userId: string, adminId: string, reason: string): Promise<void> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) {
        throw new Error('KYC data not found');
      }

      kycData.verificationStatus = 'REJECTED';
      kycData.lastUpdated = new Date();
      
      logger.info(`KYC rejected for user ${userId} by admin ${adminId}: ${reason}`);
    } catch (error) {
      logger.error('Failed to reject KYC:', error);
      throw error;
    }
  }

  async getPendingKYCReviews(): Promise<KYCData[]> {
    try {
      const pendingReviews: KYCData[] = [];
      for (const kycData of this.kycData.values()) {
        if (kycData.verificationStatus === 'PENDING_REVIEW') {
          pendingReviews.push(kycData);
        }
      }
      return pendingReviews;
    } catch (error) {
      logger.error('Failed to get pending KYC reviews:', error);
      throw error;
    }
  }

  async getKYCStatistics(): Promise<any> {
    try {
      const stats = {
        total: this.kycData.size,
        verified: 0,
        pending: 0,
        rejected: 0,
        inProgress: 0,
        averageProcessingTime: 0,
        riskDistribution: {
          low: 0,
          medium: 0,
          high: 0
        }
      };

      for (const kycData of this.kycData.values()) {
        switch (kycData.verificationStatus) {
          case 'VERIFIED':
            stats.verified++;
            break;
          case 'PENDING_REVIEW':
            stats.pending++;
            break;
          case 'REJECTED':
            stats.rejected++;
            break;
          case 'IN_PROGRESS':
            stats.inProgress++;
            break;
        }

        // Risk distribution
        if (kycData.riskScore < 30) {
          stats.riskDistribution.low++;
        } else if (kycData.riskScore < 70) {
          stats.riskDistribution.medium++;
        } else {
          stats.riskDistribution.high++;
        }
      }

      return stats;
    } catch (error) {
      logger.error('Failed to get KYC statistics:', error);
      throw error;
    }
  }

  private async checkKYCCompletion(userId: string): Promise<void> {
    try {
      const kycData = this.kycData.get(userId);
      if (!kycData) return;

      const requiredDocuments = ['PASSPORT', 'UTILITY_BILL']; // Simplified requirements
      const verifiedDocuments = kycData.documents
        .filter(doc => doc.verificationStatus === 'VERIFIED')
        .map(doc => doc.type);

      const hasAllRequired = requiredDocuments.every(type => 
        verifiedDocuments.includes(type as KYCDocument['type'])
      );

      if (hasAllRequired && kycData.amlStatus === 'CLEAR') {
        kycData.verificationStatus = 'PENDING_REVIEW';
        logger.info(`KYC ready for review: ${userId}`);
      }
    } catch (error) {
      logger.error('Failed to check KYC completion:', error);
    }
  }

  private async callDocumentVerificationAPI(document: KYCDocument): Promise<VerificationResult> {
    try {
      // Mock document verification API call
      // In reality, integrate with services like Jumio, Onfido, etc.
      
      const mockResult: VerificationResult = {
        success: Math.random() > 0.1, // 90% success rate
        verificationId: `verify_${Date.now()}`,
        status: Math.random() > 0.1 ? 'VERIFIED' : 'REJECTED',
        confidence: Math.random() * 0.3 + 0.7, // 70-100% confidence
        reasons: Math.random() > 0.1 ? undefined : ['Document quality too low', 'Information mismatch']
      };

      return mockResult;
    } catch (error) {
      logger.error('Document verification API call failed:', error);
      throw error;
    }
  }

  private async callAMLScreeningAPI(personalInfo: KYCData['personalInfo']): Promise<any> {
    try {
      // Mock AML screening API call
      // In reality, integrate with services like Dow Jones, Thomson Reuters, etc.
      
      const riskScore = Math.random() * 100;
      let status: 'CLEAR' | 'FLAGGED' | 'BLOCKED' = 'CLEAR';
      let reasons: string[] = [];

      if (riskScore > 80) {
        status = 'BLOCKED';
        reasons = ['High-risk jurisdiction', 'PEP match'];
      } else if (riskScore > 60) {
        status = 'FLAGGED';
        reasons = ['Sanctions list match'];
      }

      return {
        riskScore,
        status,
        reasons: reasons.length > 0 ? reasons : undefined
      };
    } catch (error) {
      logger.error('AML screening API call failed:', error);
      throw error;
    }
  }
}

export const kycService = new KYCService();