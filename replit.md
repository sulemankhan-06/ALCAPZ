# Captionize AI - Replit Configuration

## Overview

Captionize AI is a modern web application that generates captions and subtitles for videos using artificial intelligence. The application supports both URL-based video processing (YouTube, Vimeo, etc.) and direct file uploads. It extracts audio from videos, transcribes the content using AssemblyAI, and provides downloadable caption files in SRT and VTT formats.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript
- **Build Tool**: Vite for fast development and optimized builds
- **Styling**: Tailwind CSS with custom theme configuration
- **UI Components**: Radix UI primitives with custom shadcn/ui components
- **State Management**: React hooks and TanStack Query for server state
- **Routing**: Wouter for lightweight client-side routing
- **Form Handling**: React Hook Form with Zod validation

### Backend Architecture
- **Runtime**: Node.js with Express.js server
- **Language**: TypeScript with ES modules
- **Database**: PostgreSQL with Drizzle ORM
- **File Storage**: Local file system with multer for uploads
- **External Services**: AssemblyAI for transcription, RapidAPI for video downloads

## Key Components

### Core Services
1. **Video Processing Service** (`server/services/rapidApi.ts`)
   - RapidAPI Social Download All in One service for video/audio extraction
   - Supports multiple platforms: YouTube, Vimeo, TikTok, and more
   - Handles both URL-based and file upload processing

2. **Transcription Service** (`server/services/assemblyAi.ts`)
   - AssemblyAI integration for high-accuracy speech-to-text
   - Supports multiple output formats (SRT, VTT, JSON)
   - Handles audio file upload and processing status polling

3. **Database Layer** (`server/storage.ts`)
   - In-memory storage implementation for development
   - Drizzle ORM schema for production PostgreSQL
   - Transcription state management and progress tracking

### User Interface Components
1. **URL Input Component** - Video URL submission with validation
2. **File Uploader** - Drag-and-drop file upload with progress tracking
3. **Processing Steps** - Visual progress indicator during transcription
4. **Results Component** - Caption display and download functionality
5. **Video Player** - Embedded video playback with caption preview

## Data Flow

1. **Input Processing**
   - User submits video URL or uploads file
   - System validates input and creates transcription record
   - Progress tracking begins with real-time updates

2. **Audio Extraction**
   - For URLs: RapidAPI Social Download All in One service for all platforms
   - For files: Direct processing of uploaded media
   - Audio is extracted and prepared for transcription

3. **Transcription Pipeline**
   - Audio uploaded to AssemblyAI service
   - Real-time polling for transcription status
   - Progress updates sent to frontend via HTTP polling

4. **Caption Generation**
   - Raw transcription data processed into timed captions
   - Multiple format generation (SRT, VTT)
   - Final results stored and made available for download

## External Dependencies

### Required Environment Variables
- `DATABASE_URL`: PostgreSQL connection string for production
- `ASSEMBLY_AI_API_KEY`: AssemblyAI service authentication
- `RAPID_API_KEY`: RapidAPI service for YouTube fallback downloads

### Key External Services
1. **AssemblyAI**: Primary transcription service with high accuracy
2. **RapidAPI**: Fallback service for YouTube video downloads
3. **RapidAPI Social Download All in One**: Unified API service for video/audio extraction from multiple platforms
4. **Neon Database**: PostgreSQL hosting for production data

### Frontend Dependencies
- TanStack Query for server state management and caching
- Radix UI for accessible component primitives
- Tailwind CSS for utility-first styling
- React Hook Form for robust form handling

## Deployment Strategy

### Development Environment
- Vite dev server with HMR for frontend development
- Express server with TypeScript compilation via tsx
- In-memory storage for rapid prototyping
- Local file system for media storage

### Production Build
- Vite production build with optimizations
- ESBuild bundling for Node.js server
- PostgreSQL database with Drizzle migrations
- Environment-based configuration management

### File Structure
```
├── client/          # React frontend application
├── server/          # Express backend with API routes
├── shared/          # Shared TypeScript schemas and types
├── uploads/         # Local file storage directory
└── migrations/      # Database migration files
```

## Changelog

- August 6, 2025: Phase 4 - Enhanced Transcription Management Implementation
  - **COMPLETED**: Advanced transcription management features
  - Implemented search and filtering for transcription history with real-time filtering
  - Added delete functionality with confirmation dialog and file cleanup
  - Enhanced download options with TXT format alongside existing SRT/VTT formats
  - Created comprehensive UsageAnalytics component with activity tracking and metrics
  - Built BatchUploader component for processing multiple files simultaneously
  - Added Analytics tab to user dashboard showing usage patterns, accuracy metrics, and popular formats
  - Implemented backend analytics endpoint with 7-day activity tracking
  - Enhanced TranscriptionHistory with search/filter/delete capabilities
  - Added proper error handling and loading states throughout new components
  - **READY**: Phase 5 features (Advanced Features) can be implemented next

- January 30, 2025: Phase 3 - Stripe Payment Integration Implementation
  - **COMPLETED**: Full Stripe payment system with credit purchasing
  - Implemented complete Stripe checkout flow with pre-built forms
  - Added credit package system (10, 25, 50, 100 credits at $0.99/credit pricing)
  - Created PurchaseCredits component with package selection and secure checkout
  - Built PaymentSuccess component for post-purchase verification and credit allocation
  - Added TransactionHistory component with payment tracking and receipt display
  - Enhanced Dashboard with dedicated "Buy Credits" tab and payment success handling
  - Implemented backend payment verification and webhook support (ready for production)
  - Updated storage layer with transaction management and payment ID tracking
  - Fixed dashboard crash issues with proper error handling and loading states
  - **READY**: PayPal integration can be added as Phase 3b

- January 29, 2025: Phase 2 - Credit System & User Management Implementation
  - **COMPLETED**: Core credit management system with user dashboard
  - Created comprehensive user dashboard with tabbed interface (Overview, Transcriptions, Billing, Settings)
  - Implemented CreditBalance component with real-time credit tracking and purchase CTA
  - Built TranscriptionHistory component with download functionality and status tracking
  - Added backend API routes for user data, transactions, and credit usage retrieval
  - Enhanced navigation with Dashboard link in header and user dropdown menu
  - Updated authentication hooks to include logout functionality and auth token management
  - Prepared payment integration structure for Stripe and PayPal (Phase 3)
  - Documented user preferences for simple language communication style

- January 29, 2025: Phase 1 - Database & Authentication Implementation
  - Migrated from in-memory storage to PostgreSQL with Drizzle ORM
  - Enhanced database schema with users, transactions, credit_usage, and admin_users tables
  - **UPDATED**: Migrated from Replit Auth to Firebase Auth for better social login support
  - Firebase Auth integration with Google sign-in and redirect handling
  - Updated authentication hooks to sync Firebase users with PostgreSQL database
  - Created landing page for unauthenticated users with Google sign-in
  - Updated Header component with user menu, credit display, and logout functionality
  - Established foundation for credit-based payment system
- July 27, 2025: Updated codebase with enhanced features
  - Added multiple transcription support for file uploads
  - Fully migrated to RapidAPI Social Download All in One service for all video downloads
  - Enhanced UI with tabs for different input methods
  - Added video playback support with caption preview
  - Multiple output formats (SRT, VTT)
- July 04, 2025: Initial setup

## User Preferences

Preferred communication style: Simple, everyday language.