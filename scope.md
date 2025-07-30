# Captionize AI - Enhanced Features Implementation Scope

## Project Overview
Transform the existing transcription app into a commercial platform with payment integration, user management, and admin dashboard. The business model is credit-based: **$0.99 per credit = 1 minute of transcription**.

## Business Model Specifications
- **Pricing**: $0.99 = 1 credit = 1 minute of transcription
- **No subscription tiers**: Single tier with pay-per-use credits
- **Payment methods**: Stripe and PayPal for credit purchases
- **Admin access**: 2 admin users with equal permissions
- **Theme**: Dark theme with neon blue/purple accents

## Data Retention Policy
- **Transcriptions**: Auto-delete after 7 days (user can delete sooner)
- **User Accounts**: Retain until user requests deletion
- **Payment & Transaction Logs**: Retain for 1+ years (compliance)
- **System Logs**: Retain 90 days, then anonymize/delete
- **Compliance**: CCPA compliance required

---

## Detailed Implementation Roadmap

### **✅ Phase 1: Foundation & Database Migration (Days 1-2) - COMPLETED**

#### 1.1 PostgreSQL Migration
- ✅ Database provisioned and environment variables set
- ✅ Update Drizzle schema with new tables:
  - ✅ Enhanced `users` table with Firebase Auth integration (credit_balance, email, first_name, etc.)
  - ✅ `transactions` table for payment history (amount, credits_purchased, payment_method, status)
  - ✅ `credit_usage` table for usage analytics (credits_used, minutes_transcribed)
  - ✅ `admin_users` table for admin access
- ✅ Implement database migrations using Drizzle
- ✅ Update storage interface to use PostgreSQL

#### 1.2 Authentication System Setup
- ✅ Implement Firebase Auth integration (Google + Email/Password)
- ✅ Set up session management with PostgreSQL storage
- ✅ Create user registration flow with credit initialization (default 0 credits)
- ✅ Implement protected routes and middleware (verifyFirebaseToken)

#### 1.3 Environment & SDK Setup
- ✅ Essential API keys configured (ASSEMBLY_AI_API_KEY, RAPID_API_KEY, Firebase keys)
- ⚠️ Stripe API keys needed (STRIPE_SECRET_KEY, VITE_STRIPE_PUBLIC_KEY)
- ⚠️ PayPal API keys needed (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET)
- ✅ Stripe SDK installed and ready for configuration
- ✅ PayPal SDK installed and ready for configuration

### **🚧 Phase 2: Credit System & User Management (Days 3-4) - IN PROGRESS**

#### 2.1 Credit Management System
- ✅ Implement credit balance tracking per user
- ✅ Create credit deduction logic (1 credit per minute of audio) - Backend ready
- ⚠️ Build credit purchase flow with Stripe integration - Pending API keys
- ⚠️ Add credit purchase flow with PayPal integration - Pending API keys
- ✅ Implement insufficient credit handling - Backend ready

#### 2.2 Enhanced User Profile
- ✅ User dashboard showing:
  - ✅ Current credit balance (CreditBalance component)
  - ✅ Recent transcription history (TranscriptionHistory component)
  - ⚠️ Transaction history (component created, waiting for payment integration)
  - ✅ Account settings (basic UI implemented)
- ⚠️ Credit purchase interface - Pending payment integration
- ✅ Account deletion functionality (CCPA compliance) - UI ready

#### 2.3 Pre-processing Credit Validation
- ✅ Estimate transcription duration before processing
- ✅ Validate sufficient credits before starting transcription
- ✅ Reserve credits during processing, refund if failed
- ✅ Handle partial transcriptions and credit calculations

### **Phase 3: Payment Integration (Days 5-6)**

#### 3.1 Stripe Integration
- [ ] Credit package options:
  - 10 credits: $9.90 (10 minutes)
   - 25 credits: $24.75 (500 minutes)
  - 50 credits: $49.50 (50 minutes)
  - 100 credits: $99.00 (100 minutes)
 
- [ ] One-time payment processing
- [ ] Payment confirmation and credit allocation
- [ ] Stripe webhook handling for payment events
- [ ] Transaction receipt generation

#### 3.2 PayPal Integration
- [ ] PayPal checkout for credit purchases
- [ ] Order creation and capture flows
- [ ] PayPal webhook integration
- [ ] Unified transaction logging for both payment methods

#### 3.3 Payment Security & Validation
- [ ] Webhook signature verification
- [ ] Idempotency handling for payments
- [ ] Error handling and retry logic
- [ ] Fraud prevention basics

### **Phase 4: Enhanced Transcription Features (Days 7-8)**

#### 4.1 Credit-Based Processing
- [ ] Pre-flight credit check before transcription
- [ ] Real-time credit deduction based on actual duration
- [ ] Processing queue management based on credit availability
- [ ] Enhanced error handling for insufficient credits

#### 4.2 Transcription Management
- [ ] User transcription history dashboard
- [ ] Transcription search and filtering
- [ ] Batch transcription support (multiple files)
- [ ] Enhanced export options (SRT, VTT, TXT)
- [ ] Auto-deletion after 7 days with user notification

#### 4.3 Usage Analytics
- [ ] Track transcription duration vs estimated duration
- [ ] Credit usage patterns per user
- [ ] Popular video sources and formats
- [ ] Processing time analytics

### **Phase 5: Admin Dashboard & Analytics (Days 9-10)**

#### 5.1 Admin Authentication
- [ ] Admin user management (2 users max)
- [ ] Secure admin login separate from regular users
- [ ] Admin session management
- [ ] Admin-only protected routes

#### 5.2 Admin Dashboard Features
- [ ] **User Management Panel**:
  - View all users and their credit balances
  - Manual credit adjustments (add/remove)
  - User account suspension/reactivation
  - View user transcription history
- [ ] **Financial Analytics**:
  - Daily/weekly/monthly revenue reports
  - Credit purchase patterns
  - Payment method preferences (Stripe vs PayPal)
  - Transaction failure analysis
- [ ] **System Analytics**:
  - Total transcription minutes processed
  - Average processing time per minute
  - Popular video sources and formats
  - System resource usage

#### 5.3 Administrative Tools
- [ ] Bulk credit operations
- [ ] User communication tools (notifications)
- [ ] System health monitoring
- [ ] Data export capabilities for compliance

### **Phase 6: Security & Compliance (Days 11-12)**

#### 6.1 CCPA Compliance Implementation
- [ ] Data collection transparency notices
- [ ] User data download functionality
- [ ] Account deletion with complete data removal
- [ ] Opt-out mechanisms for data processing
- [ ] Privacy policy and terms of service updates

#### 6.2 Security Enhancements
- [ ] Rate limiting based on credit usage
- [ ] Input validation and sanitization
- [ ] Secure file upload with virus scanning
- [ ] Audit logging for sensitive operations
- [ ] Data encryption at rest and in transit

#### 6.3 Data Retention Automation
- [ ] Automated 7-day transcription cleanup
- [ ] 90-day system log rotation
- [ ] 1-year+ transaction log retention
- [ ] User notification before data deletion

### **Phase 7: Testing & Quality Assurance (Days 13-14)**

#### 7.1 Comprehensive Testing
- [ ] **Payment Flow Testing**:
  - Stripe payment success/failure scenarios
  - PayPal payment success/failure scenarios
  - Webhook delivery and retry testing
  - Credit allocation verification
- [ ] **User Journey Testing**:
  - Registration and onboarding flow
  - Credit purchase and transcription workflow
  - Account management and deletion
  - Admin dashboard functionality
- [ ] **Edge Case Testing**:
  - Insufficient credit scenarios
  - Payment failures during processing
  - Large file uploads
  - Concurrent user scenarios

#### 7.2 Performance & Security Testing
- [ ] Load testing with multiple concurrent users
- [ ] Security penetration testing
- [ ] Payment security validation
- [ ] Data retention automation testing

#### 7.3 Production Deployment
- [ ] Environment configuration for production
- [ ] Webhook URL configuration
- [ ] SSL certificate setup
- [ ] Monitoring and alerting configuration
- [ ] Backup and disaster recovery setup

---

## Technical Architecture

### Database Schema
```sql
-- Enhanced users table with Replit Auth
users:
  - id (varchar, primary key from Replit)
  - email (varchar, from Replit)
  - first_name, last_name (varchar, from Replit)
  - profile_image_url (varchar, from Replit)
  - credit_balance (integer, default 0)
  - created_at, updated_at (timestamp)

-- Credit transactions
transactions:
  - id (uuid, primary key)
  - user_id (varchar, foreign key)
  - amount (decimal) -- $9.90, $49.50, etc.
  - credits_purchased (integer)
  - payment_method (enum: stripe, paypal)
  - payment_id (varchar) -- external payment ID
  - status (enum: pending, completed, failed)
  - created_at (timestamp)

-- Credit usage tracking
credit_usage:
  - id (uuid, primary key)
  - user_id (varchar, foreign key)
  - transcription_id (varchar, foreign key)
  - credits_used (integer)
  - minutes_transcribed (decimal)
  - created_at (timestamp)

-- Admin users
admin_users:
  - id (varchar, primary key)
  - email (varchar, unique)
  - created_at (timestamp)
```

### API Endpoints Structure
```
Authentication:
  POST /api/login
  POST /api/logout
  GET /api/auth/user

Credits & Payments:
  GET /api/credits/balance
  POST /api/credits/purchase (Stripe)
  POST /api/paypal/purchase (PayPal)
  GET /api/transactions

Transcription:
  POST /api/transcribe (with credit validation)
  POST /api/upload (with credit validation)
  GET /api/transcriptions
  DELETE /api/transcriptions/:id

Admin:
  GET /api/admin/users
  POST /api/admin/users/:id/credits
  GET /api/admin/analytics
  GET /api/admin/transactions

Webhooks:
  POST /api/webhooks/stripe
  POST /api/webhooks/paypal
```

### Frontend Components
```
User Components:
  - CreditBalance
  - PurchaseCredits
  - TransactionHistory
  - TranscriptionHistory
  - AccountSettings

Admin Components:
  - UserManagement
  - AnalyticsDashboard
  - TransactionMonitor
  - SystemHealth

Enhanced Existing:
  - URLInput (with credit validation)
  - FileUploader (with credit validation)
  - Results (with usage tracking)
```

---

## Success Metrics

### User Experience
- Seamless credit purchase flow (<3 clicks)
- Fast transcription processing (maintain current speed)
- Clear credit usage visibility
- Intuitive admin dashboard

### Business Metrics
- Payment success rate >95%
- User retention after first credit purchase
- Average credits purchased per transaction
- Monthly recurring credit purchases

### Technical Metrics
- 99.9% uptime for payment processing
- <1 second response time for credit checks
- Zero data breaches or compliance violations
- Automated data retention compliance

---

## Risk Mitigation

### Payment Risks
- Implement webhook retry logic
- Validate all payment confirmations
- Manual reconciliation tools for failed payments
- Clear refund policy and process

### Data Protection
- Regular security audits
- Automated compliance checks
- User data encryption
- Secure admin access controls

### Business Continuity
- Payment processor failover
- Database backup and recovery
- Admin access recovery procedures
- User communication during outages

---

This scope document serves as the comprehensive blueprint for transforming Captionize AI into a commercial transcription platform with robust payment integration and user management capabilities.