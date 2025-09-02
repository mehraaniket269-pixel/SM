import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { logger } from '../utils/logger';

/**
 * Middleware factory for request validation using Joi schemas
 */
export const validateRequest = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { error, value } = schema.validate(req.body, {
        abortEarly: false, // Return all validation errors
        stripUnknown: true // Remove unknown fields
      });

      if (error) {
        const validationErrors = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          value: detail.context?.value
        }));

        logger.warn('Request validation failed:', validationErrors);

        res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: validationErrors
        });
        return;
      }

      // Replace request body with validated and sanitized data
      req.body = value;
      next();

    } catch (validationError) {
      logger.error('Validation middleware error:', validationError);
      res.status(500).json({
        success: false,
        error: 'Validation system error'
      });
    }
  };
};

/**
 * Middleware for validating query parameters
 */
export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { error, value } = schema.validate(req.query, {
        abortEarly: false,
        stripUnknown: true
      });

      if (error) {
        const validationErrors = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          value: detail.context?.value
        }));

        res.status(400).json({
          success: false,
          error: 'Query validation failed',
          details: validationErrors
        });
        return;
      }

      req.query = value;
      next();

    } catch (validationError) {
      logger.error('Query validation middleware error:', validationError);
      res.status(500).json({
        success: false,
        error: 'Validation system error'
      });
    }
  };
};

/**
 * Middleware for validating URL parameters
 */
export const validateParams = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { error, value } = schema.validate(req.params, {
        abortEarly: false,
        stripUnknown: true
      });

      if (error) {
        const validationErrors = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          value: detail.context?.value
        }));

        res.status(400).json({
          success: false,
          error: 'Parameter validation failed',
          details: validationErrors
        });
        return;
      }

      req.params = value;
      next();

    } catch (validationError) {
      logger.error('Parameter validation middleware error:', validationError);
      res.status(500).json({
        success: false,
        error: 'Validation system error'
      });
    }
  };
};

/**
 * Common validation schemas
 */
export const commonSchemas = {
  // MongoDB ObjectId validation
  objectId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/),
  
  // UUID validation
  uuid: Joi.string().uuid(),
  
  // Ethereum address validation
  ethereumAddress: Joi.string().pattern(/^0x[a-fA-F0-9]{40}$/),
  
  // CUSIP validation
  cusip: Joi.string().length(9).pattern(/^[0-9A-Z]{9}$/),
  
  // Pagination
  pagination: Joi.object({
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
    page: Joi.number().integer().min(1).default(1)
  }),
  
  // Date range
  dateRange: Joi.object({
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate'))
  }),
  
  // Price validation
  price: Joi.number().positive().precision(4),
  
  // Quantity validation
  quantity: Joi.number().positive().precision(8),
  
  // Percentage validation (0-100)
  percentage: Joi.number().min(0).max(100),
  
  // Decimal percentage validation (0-1)
  decimalPercentage: Joi.number().min(0).max(1)
};

/**
 * Sanitize input to prevent XSS and injection attacks
 */
export const sanitizeInput = (req: Request, res: Response, next: NextFunction): void => {
  try {
    // Basic sanitization - in production, use a proper sanitization library
    const sanitizeValue = (value: any): any => {
      if (typeof value === 'string') {
        return value
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
          .replace(/javascript:/gi, '') // Remove javascript: protocol
          .replace(/on\w+\s*=/gi, '') // Remove event handlers
          .trim();
      }
      
      if (Array.isArray(value)) {
        return value.map(sanitizeValue);
      }
      
      if (typeof value === 'object' && value !== null) {
        const sanitized: any = {};
        for (const [key, val] of Object.entries(value)) {
          sanitized[key] = sanitizeValue(val);
        }
        return sanitized;
      }
      
      return value;
    };

    req.body = sanitizeValue(req.body);
    req.query = sanitizeValue(req.query);
    req.params = sanitizeValue(req.params);

    next();

  } catch (error) {
    logger.error('Input sanitization error:', error);
    res.status(500).json({
      success: false,
      error: 'Input processing error'
    });
  }
};