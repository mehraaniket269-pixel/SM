import { Router } from 'express';
import { kycService } from '../services/kyc-service';
import { authMiddleware } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { logger } from '../utils/logger';
import Joi from 'joi';
import multer from 'multer';

const router = Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and PDF files are allowed.'));
    }
  }
});

// Validation schemas
const personalInfoSchema = Joi.object({
  firstName: Joi.string().required(),
  lastName: Joi.string().required(),
  dateOfBirth: Joi.date().required(),
  nationality: Joi.string().required(),
  address: Joi.object({
    street: Joi.string().required(),
    city: Joi.string().required(),
    state: Joi.string().required(),
    postalCode: Joi.string().required(),
    country: Joi.string().required()
  }).required(),
  phoneNumber: Joi.string().required(),
  email: Joi.string().email().required()
});

// Initiate KYC process
router.post('/initiate', authMiddleware, validateRequest(personalInfoSchema), async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const personalInfo = req.body;
    const kycId = await kycService.initiateKYC(userId, personalInfo);
    
    res.json({
      success: true,
      kycId,
      message: 'KYC process initiated successfully'
    });
  } catch (error) {
    logger.error('Failed to initiate KYC:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to initiate KYC process'
    });
  }
});

// Upload KYC document
router.post('/upload-document', authMiddleware, upload.single('document'), async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded'
      });
    }

    const { documentType } = req.body;
    if (!documentType) {
      return res.status(400).json({
        success: false,
        error: 'Document type is required'
      });
    }

    const validTypes = ['PASSPORT', 'DRIVERS_LICENSE', 'NATIONAL_ID', 'UTILITY_BILL', 'BANK_STATEMENT'];
    if (!validTypes.includes(documentType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid document type'
      });
    }

    const documentId = await kycService.uploadDocument(
      userId,
      documentType,
      req.file.originalname,
      req.file.buffer
    );
    
    res.json({
      success: true,
      documentId,
      message: 'Document uploaded successfully'
    });
  } catch (error) {
    logger.error('Failed to upload document:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to upload document'
    });
  }
});

// Get KYC status
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const kycData = await kycService.getKYCStatus(userId);
    
    if (!kycData) {
      return res.status(404).json({
        success: false,
        error: 'KYC data not found'
      });
    }

    // Remove sensitive information before sending to client
    const sanitizedData = {
      ...kycData,
      documents: kycData.documents.map(doc => ({
        id: doc.id,
        type: doc.type,
        fileName: doc.fileName,
        uploadedAt: doc.uploadedAt,
        verificationStatus: doc.verificationStatus,
        rejectionReason: doc.rejectionReason
      }))
    };
    
    res.json({
      success: true,
      data: sanitizedData
    });
  } catch (error) {
    logger.error('Failed to get KYC status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get KYC status'
    });
  }
});

// Update personal information
router.put('/personal-info', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const personalInfo = req.body;
    await kycService.updatePersonalInfo(userId, personalInfo);
    
    res.json({
      success: true,
      message: 'Personal information updated successfully'
    });
  } catch (error) {
    logger.error('Failed to update personal info:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update personal information'
    });
  }
});

// Admin routes (require admin authentication)
const adminAuthMiddleware = (req: any, res: any, next: any) => {
  // In a real implementation, check if user has admin role
  if (!req.user?.isAdmin) {
    return res.status(403).json({
      success: false,
      error: 'Admin access required'
    });
  }
  next();
};

// Get pending KYC reviews (admin only)
router.get('/admin/pending-reviews', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const pendingReviews = await kycService.getPendingKYCReviews();
    
    res.json({
      success: true,
      data: pendingReviews,
      count: pendingReviews.length
    });
  } catch (error) {
    logger.error('Failed to get pending KYC reviews:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get pending reviews'
    });
  }
});

// Approve KYC (admin only)
router.post('/admin/approve/:userId', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;
    const adminId = req.user?.id;
    
    await kycService.approveKYC(userId, adminId);
    
    res.json({
      success: true,
      message: 'KYC approved successfully'
    });
  } catch (error) {
    logger.error('Failed to approve KYC:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to approve KYC'
    });
  }
});

// Reject KYC (admin only)
router.post('/admin/reject/:userId', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const adminId = req.user?.id;
    
    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Rejection reason is required'
      });
    }
    
    await kycService.rejectKYC(userId, adminId, reason);
    
    res.json({
      success: true,
      message: 'KYC rejected successfully'
    });
  } catch (error) {
    logger.error('Failed to reject KYC:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reject KYC'
    });
  }
});

// Get KYC statistics (admin only)
router.get('/admin/statistics', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const statistics = await kycService.getKYCStatistics();
    
    res.json({
      success: true,
      data: statistics
    });
  } catch (error) {
    logger.error('Failed to get KYC statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get KYC statistics'
    });
  }
});

export default router;