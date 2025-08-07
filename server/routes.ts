import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { verifyFirebaseToken, syncUserWithDatabase, type AuthenticatedRequest } from "./firebaseAuth";
import { z } from "zod";
import { urlSchema } from "../shared/schema";
import { downloadAudioFromUrl } from "./services/rapidApi";
import { transcribeAudio, getTranscriptionStatus, getTranscriptionSrt, getTranscriptionVtt } from "./services/assemblyAi";
// No longer need the formatter as we now use AssemblyAI's SRT endpoint directly
import fs from "fs";
import path from "path";
import { tmpdir } from "os";
import { v4 as uuidv4 } from "uuid";
import multer from "multer";
import { exec } from "child_process";
import Stripe from "stripe";

// Initialize Stripe with error handling
let stripe: Stripe | null = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: "2025-06-30.basil",
  });
} else {
  console.warn("STRIPE_SECRET_KEY not found. Stripe functionality will be disabled.");
}

// Credit package configurations
const CREDIT_PACKAGES = [
  { credits: 10, price: 990, priceId: process.env.STRIPE_10_CREDITS_PRICE_ID }, // $9.90
  { credits: 25, price: 2475, priceId: process.env.STRIPE_25_CREDITS_PRICE_ID }, // $24.75
  { credits: 50, price: 4950, priceId: process.env.STRIPE_50_CREDITS_PRICE_ID }, // $49.50
  { credits: 100, price: 9900, priceId: process.env.STRIPE_100_CREDITS_PRICE_ID }, // $99.00
];

// Ensure directories exist for audio/video files
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const TEMP_DIR = path.join(tmpdir(), 'captionize-ai');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// Configure multer for file uploads
const fileStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename: function (req, file, cb) {
    const uniqueFilename = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueFilename);
  }
});

const upload = multer({
  storage: fileStorage,
  limits: {
    fileSize: 5 * 1024 * 1024 * 1024, // 5GB limit
  },
  fileFilter: function (req, file, cb) {
    // Allow audio and video files
    const validMimeTypes = [
      'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg',
      'video/mp4', 'video/mpeg', 'video/webm', 'video/quicktime'
    ];
    
    if (validMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only audio and video files are allowed.'));
    }
  }
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Firebase Auth routes
  app.post('/api/auth/sync-user', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const user = await syncUserWithDatabase(req.firebaseUser);
      res.json(user);
    } catch (error) {
      console.error("Error syncing user:", error);
      res.status(500).json({ message: "Failed to sync user" });
    }
  });

  // Protected endpoint example - get user transcriptions
  app.get('/api/user/transcriptions', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const transcriptions = await storage.getUserTranscriptions(req.firebaseUser.uid);
      res.json(transcriptions);
    } catch (error) {
      console.error("Error fetching user transcriptions:", error);
      res.status(500).json({ message: "Failed to fetch transcriptions" });
    }
  });

  // Get user transactions
  app.get('/api/user/transactions', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const transactions = await storage.getUserTransactions(req.firebaseUser.uid);
      res.json(transactions);
    } catch (error) {
      console.error("Error fetching user transactions:", error);
      res.status(500).json({ message: "Failed to fetch transactions" });
    }
  });

  // Get user credit usage
  app.get('/api/user/credit-usage', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const creditUsage = await storage.getUserCreditUsage(req.firebaseUser.uid);
      res.json(creditUsage);
    } catch (error) {
      console.error("Error fetching credit usage:", error);
      res.status(500).json({ message: "Failed to fetch credit usage" });
    }
  });

  // Estimate transcription duration for credit validation
  app.post('/api/estimate-duration', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { url } = req.body;
      if (!url) {
        return res.status(400).json({ message: 'URL is required' });
      }

      // For now, we'll estimate based on video metadata
      // Using RapidAPI Social Download All in One service to get metadata
      try {
        const metadata = await downloadAudioFromUrl(url, ''); // without dry run
        const estimatedDuration = metadata?.duration || 300; // default 5 minutes if unknown
        const estimatedCredits = Math.ceil(estimatedDuration / 60); // round up to nearest minute

        res.json({
          estimatedDuration,
          estimatedCredits,
          title: metadata?.title || 'Unknown Video'
        });
      } catch (error) {
        // If we can't get metadata, provide a default estimate
        res.json({
          estimatedDuration: 300, // 5 minutes default
          estimatedCredits: 5,
          title: 'Unknown Video'
        });
      }
    } catch (error) {
      console.error("Error estimating duration:", error);
      res.status(500).json({ message: "Failed to estimate duration" });
    }
  });
  // Helper function for processing a file transcription
  async function processFileTranscription(filePath: string, fileName: string, userId?: string) {
    console.log(`[processFileTranscription] Starting processing for file: ${fileName}, path: ${filePath}`);
    
    // Check if file exists and is accessible
    if (!fs.existsSync(filePath)) {
      console.error(`[processFileTranscription] File not found: ${filePath}`);
      throw new Error(`File not found: ${fileName}`);
    }
    
    // Pre-flight credit check for authenticated users
    if (userId) {
      const user = await storage.getUser(userId);
      if (user) {
        // Estimate file duration (rough estimate based on file size - 1MB ≈ 1 minute for audio)
        let estimatedCredits = 5; // Default estimate
        try {
          const stats = fs.statSync(filePath);
          const fileSizeMB = stats.size / (1024 * 1024);
          estimatedCredits = Math.max(1, Math.ceil(fileSizeMB / 2)); // Rough estimate: 2MB per minute
          console.log(`[processFileTranscription] File ${fileName} size: ${fileSizeMB.toFixed(2)}MB, estimated credits: ${estimatedCredits}`);
        } catch (error) {
          console.warn('Could not estimate file duration from size:', error);
        }

        if (user.creditBalance < estimatedCredits) {
          throw new Error(`Insufficient credits. Need ${estimatedCredits} credits, but user has ${user.creditBalance}.`);
        }
        console.log(`User has ${user.creditBalance} credits, estimated need: ${estimatedCredits} - proceeding with file transcription`);
      }
    }
    
    // Create a new transcription record to track progress
    const newTranscription = await storage.createTranscription({
      userId: userId || null,
      sourceUrl: `file://${fileName}`,
      title: `Uploaded file: ${fileName}`
    });
    
    console.log(`[processFileTranscription] Created transcription record with ID: ${newTranscription.id}`);
    
    // Update with initial progress
    await storage.updateTranscription(newTranscription.id, {
      progress: 40 // Skip the download step as file is already uploaded
    });
    
    // Send audio to AssemblyAI for transcription
    console.log(`[processFileTranscription] Sending file to AssemblyAI for transcription: ${filePath}`);
    
    try {
      console.log(`[processFileTranscription] About to call transcribeAudio for ${fileName} at ${filePath}`);
      const transcriptionId = await transcribeAudio(filePath);
      console.log(`[processFileTranscription] Successfully got AssemblyAI ID: ${transcriptionId} for ${fileName}`);
      
      // Update transcription with AssemblyAI ID and progress
      await storage.updateTranscription(newTranscription.id, {
        metadata: { 
          assemblyAiId: transcriptionId,
          originalFilename: fileName,
          originalFilePath: filePath
        },
        progress: 66 // Indicate progress after submission to AssemblyAI
      });
      
      const result = {
        success: true,
        id: newTranscription.id,
        status: "processing",
        sourceUrl: `file://${fileName}`,
        progress: 66,
        title: `Uploaded file: ${fileName}`
      };
      
      console.log(`[processFileTranscription] Returning successful result for ${fileName}:`, result);
      return result;
    } catch (apiError: any) {
      console.error('Error with AssemblyAI transcription:', apiError);
      
      // Handle authorization issues
      if (apiError.message && (
          apiError.message.includes('authorization') || 
          apiError.message.includes('Unauthorized') || 
          apiError.message.includes('API key')
        )) {
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: "Authorization failed with transcription service. Please check API key."
        });
        
        return {
          success: false,
          error: "Authorization failed with transcription service. Please check API key.",
          id: newTranscription.id,
          status: "failed"
        };
      }
      
      // Handle other API errors
      await storage.updateTranscription(newTranscription.id, {
        status: "failed",
        error: `Transcription service error: ${apiError.message || 'Unknown error'}`
      });
      
      return {
        success: false,
        error: `Transcription service error: ${apiError.message || 'Unknown error'}`,
        id: newTranscription.id,
        status: "failed"
      };
    }
  }

  // Route to handle multiple file uploads
  app.post('/api/upload/multiple', verifyFirebaseToken, upload.array('files', 5), async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ message: "No files uploaded" });
      }
      
      // Type assertion for multer files
      const uploadedFiles = req.files as Express.Multer.File[];
      
      console.log(`Processing ${uploadedFiles.length} uploaded files`);
      
      // Get authenticated user and check credits for multiple files
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      const user = await syncUserWithDatabase(req.firebaseUser);
      
      // Estimate total credits needed (5 credits per file)
      const totalEstimatedCredits = uploadedFiles.length * 5;
      
      if (user.creditBalance < totalEstimatedCredits) {
        return res.status(402).json({
          message: `Insufficient credits. Need approximately ${totalEstimatedCredits} credits for ${uploadedFiles.length} files, but you have ${user.creditBalance}.`,
          requiredCredits: totalEstimatedCredits,
          currentCredits: user.creditBalance
        });
      }
      
      console.log(`User has ${user.creditBalance} credits, estimated need: ${totalEstimatedCredits} - proceeding with ${uploadedFiles.length} file transcriptions`);
      
      // Process files in parallel - each file is sent to AssemblyAI independently
      const results = await Promise.all(
        uploadedFiles.map(async (file, index) => {
          try {
            console.log(`Processing file ${index + 1}/${uploadedFiles.length}: ${file.originalname}`);
            const result = await processFileTranscription(file.path, file.originalname, user?.id);
            console.log(`Successfully processed file ${file.originalname}, got ID: ${result.id}`);
            return result;
          } catch (error) {
            console.error(`Error processing file ${file.originalname}:`, error);
            return {
              success: false,
              error: error instanceof Error ? error.message : String(error),
              fileName: file.originalname
            };
          }
        })
      );
      
      // Log all successfully processed files
      const successfulResults = results.filter(r => r.success);
      console.log(`Successfully processed ${successfulResults.length}/${uploadedFiles.length} files`);
      
      // Type guard for transcription results
      const isValidTranscriptionResult = (result: any): result is { 
        id: string; 
        status: string;
        success: boolean;
      } => {
        return result.success === true && 
               typeof result.id === 'string' && 
               typeof result.status === 'string';
      };
      
      // Use type guard to safely log results
      successfulResults.forEach((result, index) => {
        if (isValidTranscriptionResult(result)) {
          console.log(`Result ${index + 1}: ID ${result.id}, status: ${result.status}`);
        } else {
          console.log(`Result ${index + 1}: Valid result but missing expected properties`);
        }
      });
      
      // Return all results to client
      res.status(200).json({
        totalFiles: uploadedFiles.length,
        successCount: results.filter(r => r.success).length,
        results
      });
      
    } catch (error) {
      console.error('Error processing multiple file upload:', error);
      res.status(500).json({ 
        message: "An error occurred while processing your files",
        error: error instanceof Error ? error.message : String(error)
      });
      
      // Clean up files if they exist
      if (req.files) {
        const uploadedFiles = req.files as Express.Multer.File[];
        uploadedFiles.forEach(file => {
          try {
            // cleanupFile(file.path); // No longer needed for URL-based flows
          } catch (cleanupError) {
            console.error(`Error cleaning up file ${file.path}:`, cleanupError);
          }
        });
      }
    }
  });

  // Route to handle single file uploads (maintains backward compatibility)
  app.post('/api/upload', verifyFirebaseToken, upload.single('file'), async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }
      
      console.log(`Processing uploaded file: ${req.file.path}`);
      
      // Get authenticated user and check credits
      const user = await syncUserWithDatabase(req.firebaseUser);
      
      // Estimate duration and check credits (conservative estimate of 5 credits per file)
      const estimatedCredits = 5;
      
      if (user.creditBalance < estimatedCredits) {
        return res.status(402).json({
          message: `Insufficient credits. Need approximately ${estimatedCredits} credits for file transcription, but you have ${user.creditBalance}.`,
          requiredCredits: estimatedCredits,
          currentCredits: user.creditBalance
        });
      }
      
      console.log(`User has ${user.creditBalance} credits, estimated need: ${estimatedCredits} - proceeding with file transcription`);
      
      // Create a new transcription record to track progress
      const newTranscription = await storage.createTranscription({
        userId: user.id,
        sourceUrl: `file://${req.file.originalname}`,
        title: `Uploaded file: ${req.file.originalname}`
      });
      
      // Update with initial progress
      await storage.updateTranscription(newTranscription.id, {
        progress: 40 // Skip the download step as file is already uploaded
      });
      
      // Send audio to AssemblyAI for transcription
      console.log(`Sending uploaded file to AssemblyAI for transcription`);
      
      try {
        const transcriptionId = await transcribeAudio(req.file.path);
        
        // Update transcription with AssemblyAI ID and progress
        await storage.updateTranscription(newTranscription.id, {
          metadata: { 
            assemblyAiId: transcriptionId,
            originalFilename: req.file.originalname,
            originalFilePath: req.file.path
          },
          progress: 66 // Indicate progress after submission to AssemblyAI
        });
        
        // Return the transcription ID and initial status
        res.status(200).json({
          id: newTranscription.id,
          status: "processing",
          sourceUrl: `file://${req.file.originalname}`,
          progress: 66,
          title: `Uploaded file: ${req.file.originalname}`
        });
        
        // Note: We don't clean up the file immediately as it may be needed for retry
      } catch (apiError: any) {
        console.error('Error with AssemblyAI transcription:', apiError);
        
        // Handle authorization issues
        if (apiError.message && (
            apiError.message.includes('authorization') || 
            apiError.message.includes('Unauthorized') || 
            apiError.message.includes('API key')
          )) {
          await storage.updateTranscription(newTranscription.id, {
            status: "failed",
            error: "Authorization failed with transcription service. Please check API key."
          });
          
          res.status(401).json({ 
            message: "Authorization failed with transcription service. Please check API key.",
            id: newTranscription.id,
            status: "failed"
          });
          return;
        }
        
        // Handle other API errors
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: `Transcription service error: ${apiError.message || 'Unknown error'}`
        });
        
        res.status(500).json({ 
          message: "Failed to process audio with transcription service",
          error: apiError.message || 'Unknown error',
          id: newTranscription.id,
          status: "failed"
        });
        
        // Clean up the file on error
        // cleanupFile(req.file.path); // No longer needed for URL-based flows
      }
    } catch (error) {
      console.error('Error processing file upload:', error);
      res.status(500).json({ 
        message: "An error occurred while processing your file",
        error: error instanceof Error ? error.message : String(error)
      });
      
      // Clean up the file if it exists
      if (req.file) {
        // cleanupFile(req.file.path); // No longer needed for URL-based flows
      }
    }
  });
  // Route to handle transcription requests
  app.post('/api/transcribe', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // Validate URL
      const validateUrl = urlSchema.safeParse(req.body);
      
      if (!validateUrl.success) {
        return res.status(400).json({ message: "Invalid URL" });
      }
      
      const { url } = validateUrl.data;
      console.log(`Processing transcription request for URL: ${url}`);

      // Get user from database
      const user = await syncUserWithDatabase(req.firebaseUser);
      
      // Pre-flight credit check - estimate duration first
      let estimatedCredits = 5; // Default estimate
      try {
        const metadata = await downloadAudioFromUrl(url, ''); 
        estimatedCredits = Math.ceil((metadata?.duration || 300) / 60);
      } catch (error) {
        console.warn('Could not estimate duration, using default:', error);
      }

      // Check if user has enough credits
      if (user.creditBalance < estimatedCredits) {
        return res.status(402).json({
          message: `Insufficient credits. Need ${estimatedCredits} credits, but you have ${user.creditBalance}.`,
          requiredCredits: estimatedCredits,
          currentCredits: user.creditBalance
        });
      }

      console.log(`User has ${user.creditBalance} credits, estimated need: ${estimatedCredits} - proceeding with transcription`);
      
      // Create a new transcription record first to track progress
      const newTranscription = await storage.createTranscription({
        userId: user.id,
        sourceUrl: url,
        title: "Processing...",
        estimatedDuration: Math.floor((estimatedCredits * 60)) // Store estimated duration in seconds
      });
      
      // Download audio using RapidAPI only
      console.log(`Downloading audio from ${url} using RapidAPI`);
      const fileId = uuidv4();
      const outputExt = 'mp3';
      const outputPath = path.join(UPLOADS_DIR, `${fileId}.${outputExt}`);
      let metadata;
      try {
        metadata = await downloadAudioFromUrl(url, outputPath);
      } catch (err) {
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: "Failed to extract audio from the provided URL"
        });
        return res.status(400).json({ 
          message: "Failed to extract audio from the provided URL" 
        });
      }
      if (!metadata || !fs.existsSync(outputPath)) {
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: "Failed to extract audio from the provided URL"
        });
        return res.status(400).json({ 
          message: "Failed to extract audio from the provided URL" 
        });
      }
      // Update transcription with metadata
      await storage.updateTranscription(newTranscription.id, {
        title: metadata.title || "Video Transcription",
        duration: metadata.duration,
        progress: 33 // Indicate progress after audio extraction
      });
      // Second step: Send audio to AssemblyAI for transcription
      console.log(`Sending audio to AssemblyAI for transcription`);
      try {
        const transcriptionId = await transcribeAudio(outputPath);
        await storage.updateTranscription(newTranscription.id, {
          metadata: { assemblyAiId: transcriptionId },
          progress: 66 // Indicate progress after submission to AssemblyAI
        });
      } catch (apiError: any) {
        console.error('Error with AssemblyAI transcription:', apiError);
        
        // Handle authorization issues
        if (apiError.message && (
            apiError.message.includes('authorization') || 
            apiError.message.includes('Unauthorized') || 
            apiError.message.includes('API key')
          )) {
          await storage.updateTranscription(newTranscription.id, {
            status: "failed",
            error: "Authorization failed with transcription service. Please check API key."
          });
          
          res.status(401).json({ 
            message: "Authorization failed with transcription service. Please check API key.",
            id: newTranscription.id,
            status: "failed"
          });
          return;
        }
        
        // Handle other API errors
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: `Transcription service error: ${apiError.message || 'Unknown error'}`
        });
        
        res.status(500).json({ 
          message: "Failed to process audio with transcription service",
          error: apiError.message || 'Unknown error',
          id: newTranscription.id,
          status: "failed"
        });
        return;
      }
      
      // Return the transcription ID and initial status
      res.status(200).json({
        id: newTranscription.id,
        status: "processing",
        sourceUrl: url,
        progress: 66,
        title: metadata.title || "Video Transcription"
      });
      
      // Clean up temporary file
      console.log(`Cleaning up temporary file ${outputPath}`);
      // cleanupFile(outputPath); // No longer needed for URL-based flows
      
    } catch (error) {
      console.error('Error processing transcription request:', error);
      res.status(500).json({ 
        message: "An error occurred while processing your request",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Route to check transcription status
  app.get('/api/transcribe/:id', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      const transcriptionId = req.params.id;
      
      // Ensure user is authenticated
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // First get our stored transcription
      const storedTranscription = await storage.getTranscription(transcriptionId);
      
      if (!storedTranscription) {
        return res.status(404).json({ message: "Transcription not found" });
      }
      
      // Get the AssemblyAI transcription ID from metadata
      const metadata = storedTranscription.metadata as { assemblyAiId?: string } | null;
      const assemblyAiId = metadata?.assemblyAiId;
      
      if (!assemblyAiId) {
        return res.status(400).json({ 
          status: "failed",
          error: "Missing AssemblyAI transcription ID"
        });
      }
      
      // Get transcription status from AssemblyAI
      console.log(`Checking status for AssemblyAI transcription ${assemblyAiId}`);
      const transcriptionResult = await getTranscriptionStatus(assemblyAiId);
      
      // Add debugging for timestamp inspection
      if (transcriptionResult?.words && transcriptionResult.words.length > 0) {
        const firstWord = transcriptionResult.words[0];
        const lastWord = transcriptionResult.words[transcriptionResult.words.length - 1];
        console.log(`DEBUG: First word timestamp - start: ${firstWord.start}s, end: ${firstWord.end}s`);
        console.log(`DEBUG: Last word timestamp - start: ${lastWord.start}s, end: ${lastWord.end}s`);
        console.log(`DEBUG: Audio duration from API: ${transcriptionResult.audio_duration}s`);
      }
      
      if (!transcriptionResult) {
        await storage.updateTranscription(transcriptionId, {
          status: "failed",
          error: "Transcription not found at AssemblyAI"
        });
        
        return res.status(404).json({ 
          message: "Transcription not found at AssemblyAI"
        });
      }
      
      if (transcriptionResult.status === "error") {
        const errorMsg = "Transcription failed: " + (transcriptionResult.error || "Unknown error");
        
        // Update our stored transcription
        await storage.updateTranscription(transcriptionId, {
          status: "failed",
          error: errorMsg
        });
        
        return res.status(400).json({ 
          status: "failed",
          error: errorMsg
        });
      }
      
      if (transcriptionResult.status === "completed") {
        console.log(`Transcription ${transcriptionId} is complete. Fetching SRT and VTT directly from AssemblyAI...`);
        
        // Get SRT content directly from AssemblyAI
        const srtContent = await getTranscriptionSrt(assemblyAiId);
        
        if (!srtContent) {
          console.error(`Failed to get SRT content for ${assemblyAiId}`);
          return res.status(500).json({ 
            message: "Failed to get SRT content from transcription service",
            error: "SRT endpoint returned empty response"
          });
        }
        
        // Also get VTT content directly from AssemblyAI
        const vttContent = await getTranscriptionVtt(assemblyAiId);
        
        if (!vttContent) {
          console.error(`Failed to get VTT content for ${assemblyAiId}`);
          // Don't fail the entire request if VTT fails but SRT succeeded
          console.warn("VTT format not available, will continue with SRT only");
        }
        
        // Parse SRT to extract captions for display
        const captions: Array<{id: number, start: string, end: string, text: string}> = [];
        
        // Simple SRT parser
        const srtLines = srtContent.split('\n');
        let currentIndex = 1;
        
        for (let i = 0; i < srtLines.length; i++) {
          const line = srtLines[i];
          
          // Check if this is an index line (just a number)
          if (/^\d+$/.test(line.trim())) {
            const id = parseInt(line.trim());
            
            // Next line should be the timestamp
            if (i + 1 < srtLines.length) {
              const timestampLine = srtLines[i + 1];
              const timestampMatch = timestampLine.match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
              
              if (timestampMatch) {
                const start = timestampMatch[1];
                const end = timestampMatch[2];
                
                // Next line(s) should be the text until empty line
                let text = '';
                let j = i + 2;
                while (j < srtLines.length && srtLines[j].trim() !== '') {
                  if (text) text += ' ';
                  text += srtLines[j].trim();
                  j++;
                }
                
                if (text) {
                  captions.push({
                    id,
                    start,
                    end,
                    text
                  });
                  
                  currentIndex++;
                }
              }
            }
          }
        }
        
        // Calculate actual duration and credits used
        const actualDurationSeconds = transcriptionResult.audio_duration || storedTranscription.duration || 0;
        const actualCreditsUsed = Math.ceil(actualDurationSeconds / 60); // Round up to nearest minute
        
        // Update our stored transcription
        const updatedTranscription = await storage.updateTranscription(transcriptionId, {
          status: "completed",
          progress: 100,
          captions,
          srtContent,
          vttContent: vttContent || undefined, // Only set if we got valid VTT
          title: transcriptionResult.text?.substring(0, 40) + "..." || storedTranscription.title,
          duration: actualDurationSeconds,
          creditsUsed: actualCreditsUsed
        });

        // Deduct credits from user if this transcription has a userId and hasn't been charged yet
        console.log(`DEBUG: Starting credit deduction for transcription ${transcriptionId}`);
        console.log(`DEBUG: Transcription userId: ${storedTranscription.userId}`);
        console.log(`DEBUG: Credits needed: ${actualCreditsUsed}`);
        console.log(`DEBUG: Audio duration: ${actualDurationSeconds} seconds`);
        
        if (storedTranscription.userId && actualCreditsUsed > 0) {
          try {
            // Check if credits were already deducted (avoid double charging)
            const existingUsage = await storage.getUserCreditUsage(storedTranscription.userId);
            const alreadyCharged = existingUsage.some(usage => usage.transcriptionId === transcriptionId);
            
            console.log(`DEBUG: Found ${existingUsage.length} existing usage records, already charged: ${alreadyCharged}`);
            
            if (!alreadyCharged) {
              // Get current user data
              const user = await storage.getUser(storedTranscription.userId);
              console.log(`DEBUG: User credit balance: ${user?.creditBalance || 'USER_NOT_FOUND'}`);
              
              if (user && user.creditBalance >= actualCreditsUsed) {
                console.log(`DEBUG: Proceeding with credit deduction: ${user.creditBalance} - ${actualCreditsUsed} = ${user.creditBalance - actualCreditsUsed}`);
                
                // Deduct credits from user balance
                await storage.updateUser(storedTranscription.userId, {
                  creditBalance: user.creditBalance - actualCreditsUsed
                });
                
                // Record credit usage
                await storage.createCreditUsage({
                  userId: storedTranscription.userId,
                  transcriptionId: transcriptionId,
                  creditsUsed: actualCreditsUsed,
                  minutesTranscribed: (actualDurationSeconds / 60).toFixed(2)
                });
                
                console.log(`✅ Successfully deducted ${actualCreditsUsed} credits from user ${storedTranscription.userId}. New balance: ${user.creditBalance - actualCreditsUsed}`);
                
                // Verify the credit deduction was successful by re-fetching the user
                const verifyUser = await storage.getUser(storedTranscription.userId);
                console.log(`✅ Verification: User ${storedTranscription.userId} credit balance after deduction: ${verifyUser?.creditBalance}`);
              } else {
                console.warn(`❌ User ${storedTranscription.userId} has insufficient credits for completed transcription ${transcriptionId} (has: ${user?.creditBalance || 0}, needs: ${actualCreditsUsed})`);
              }
            } else {
              console.log(`⚠️ Credits already deducted for transcription ${transcriptionId}, skipping charge`);
            }
          } catch (creditError) {
            console.error('❌ Error deducting credits:', creditError);
            // Don't fail the entire request if credit deduction fails
          }
        } else {
          console.log(`⚠️ Skipping credit deduction: userId=${storedTranscription.userId}, creditsUsed=${actualCreditsUsed}`);
        }
        
        // Return complete transcription data
        return res.status(200).json({
          ...updatedTranscription,
          id: transcriptionId,
          status: "completed",
          progress: 100
        });
      }
      
      // Still processing
      const progress = calculateProgress(transcriptionResult.status, storedTranscription.progress || 0);
      
      console.log(`Transcription ${transcriptionId} status: ${transcriptionResult.status}, progress: ${storedTranscription.progress} -> ${progress}`);
      
      // Update progress in our stored transcription
      await storage.updateTranscription(transcriptionId, {
        progress
      });
      
      // Return current status
      res.status(200).json({
        id: transcriptionId,
        status: "processing",
        progress,
        sourceUrl: storedTranscription.sourceUrl,
        title: storedTranscription.title
      });
      
    } catch (error) {
      console.error('Error checking transcription status:', error);
      res.status(500).json({ 
        message: "An error occurred while checking transcription status",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Route for serving videos with burned-in captions
  app.get('/api/video/:id/captions', async (req, res) => {
    try {
      const transcriptionId = req.params.id;
      
      // Retrieve the transcription
      const transcription = await storage.getTranscription(transcriptionId);
      
      if (!transcription) {
        return res.status(404).json({ message: "Transcription not found" });
      }
      
      // Check if this is a file upload (not a URL)
      if (!transcription.sourceUrl.startsWith('file://')) {
        return res.status(400).json({ 
          message: "Burned in captions only available for uploaded videos"
        });
      }
      
      // Check if captions are available
      if (!transcription.srtContent) {
        return res.status(400).json({ message: "No captions available for this video" });
      }
      
      // Get the original file path
      const fileMetadata = transcription.metadata as { originalFilePath?: string } | null;
      const originalFilePath = fileMetadata?.originalFilePath;
      
      if (!originalFilePath || !fs.existsSync(originalFilePath)) {
        return res.status(400).json({ message: "Original video file not found" });
      }
      
      // Create a temporary SRT file
      const srtFilePath = path.join(TEMP_DIR, `${transcriptionId}.srt`);
      fs.writeFileSync(srtFilePath, transcription.srtContent);
      
      // Create a unique output file name
      const outputFileName = `${transcriptionId}_captioned.mp4`;
      const outputFilePath = path.join(UPLOADS_DIR, outputFileName);
      
      // Check if the file already exists
      if (fs.existsSync(outputFilePath)) {
        // File exists, just serve it
        const videoUrl = `/api/video/${transcriptionId}/stream`;
        
        // Update videoUrl if not already set
        if (!transcription.videoUrl) {
          await storage.updateTranscription(transcriptionId, {
            videoUrl
          });
        }
        
        return res.status(200).json({ 
          videoUrl,
          message: "Video with captions is ready" 
        });
      }
      
      // Use FFmpeg to burn captions into video
      const ffmpegCommand = `ffmpeg -i "${originalFilePath}" -vf subtitles="${srtFilePath}" -c:a copy "${outputFilePath}"`;
      
      exec(ffmpegCommand, async (error, stdout, stderr) => {
        // Clean up the temporary SRT file
        fs.unlinkSync(srtFilePath);
        
        if (error) {
          console.error(`FFmpeg error: ${error.message}`);
          console.error(`stderr: ${stderr}`);
          return res.status(500).json({ 
            message: "Error processing video with captions",
            error: error.message
          });
        }
        
        // Set the URL for accessing the video
        const videoUrl = `/api/video/${transcriptionId}/stream`;
        
        // Update the transcription with the video URL
        await storage.updateTranscription(transcriptionId, {
          videoUrl
        });
        
        // Return success with the URL to access the video
        res.status(200).json({ 
          videoUrl,
          message: "Video with captions is ready" 
        });
      });
    } catch (error) {
      console.error('Error processing video with captions:', error);
      res.status(500).json({ 
        message: "An error occurred while processing the video with captions",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Route for streaming the video with burned-in captions
  app.get('/api/video/:id/stream', async (req, res) => {
    try {
      const transcriptionId = req.params.id;
      
      // Retrieve the transcription
      const transcription = await storage.getTranscription(transcriptionId);
      
      if (!transcription) {
        return res.status(404).json({ message: "Transcription not found" });
      }
      
      // Path to the captioned video file
      const outputFileName = `${transcriptionId}_captioned.mp4`;
      const videoPath = path.join(UPLOADS_DIR, outputFileName);
      
      if (!fs.existsSync(videoPath)) {
        return res.status(404).json({ message: "Video not found" });
      }
      
      // Get file stats
      const stat = fs.statSync(videoPath);
      const fileSize = stat.size;
      const range = req.headers.range;
      
      // Handle range requests for video streaming
      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunksize = (end - start) + 1;
        const file = fs.createReadStream(videoPath, { start, end });
        
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': 'video/mp4',
        });
        
        file.pipe(res);
      } else {
        // Serve the entire file if no range is specified
        res.writeHead(200, {
          'Content-Length': fileSize,
          'Content-Type': 'video/mp4',
        });
        
        fs.createReadStream(videoPath).pipe(res);
      }
    } catch (error) {
      console.error('Error streaming video:', error);
      res.status(500).json({ 
        message: "An error occurred while streaming the video",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get user transactions
  app.get('/api/user/transactions', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const user = await syncUserWithDatabase(req.firebaseUser);
      const userTransactions = await storage.getUserTransactions(user.id);
      
      res.json(userTransactions);
    } catch (error) {
      console.error("Error fetching user transactions:", error);
      res.status(500).json({ message: "Failed to fetch transactions" });
    }
  });

  // ===============================
  // STRIPE PAYMENT INTEGRATION
  // ===============================

  // Get available credit packages
  app.get('/api/payment/packages', (req, res) => {
    const packages = CREDIT_PACKAGES.map(pkg => ({
      credits: pkg.credits,
      price: pkg.price,
      formattedPrice: `$${(pkg.price / 100).toFixed(2)}`,
      pricePerCredit: `$${(pkg.price / 100 / pkg.credits).toFixed(2)}`,
    }));
    
    res.json({ packages });
  });

  // Create Stripe checkout session
  app.post('/api/payment/create-checkout-session', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!stripe) {
        return res.status(500).json({ message: 'Stripe not configured' });
      }

      const { credits } = req.body;
      
      // Find the package
      const creditPackage = CREDIT_PACKAGES.find(pkg => pkg.credits === credits);
      if (!creditPackage) {
        return res.status(400).json({ message: 'Invalid credit package' });
      }

      // Get or sync user data
      const user = await syncUserWithDatabase(req.firebaseUser);

      // Create checkout session
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `${creditPackage.credits} Credits`,
                description: `${creditPackage.credits} transcription credits for Captionize AI`,
              },
              unit_amount: creditPackage.price,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `https://${process.env.REPLIT_DEV_DOMAIN || 'localhost:5173'}/dashboard?payment=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `https://${process.env.REPLIT_DEV_DOMAIN || 'localhost:5173'}/dashboard?payment=cancelled`,
        customer_email: user.email || undefined,
        metadata: {
          userId: user.id,
          credits: creditPackage.credits.toString(),
          firebaseUid: req.firebaseUser.uid,
        },
      });

      // Create pending transaction record
      await storage.createTransaction({
        userId: user.id,
        amount: (creditPackage.price / 100).toFixed(2), // Convert cents to dollars with 2 decimals
        creditsPurchased: creditPackage.credits,
        paymentMethod: 'stripe',
        paymentId: session.id,
        status: 'pending',
      });

      res.json({ sessionId: session.id, url: session.url });
    } catch (error: any) {
      console.error('Error creating checkout session:', error);
      res.status(500).json({ 
        message: 'Error creating checkout session', 
        error: error.message 
      });
    }
  });

  // Verify payment and add credits
  app.post('/api/payment/verify-session', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!stripe) {
        return res.status(500).json({ message: 'Stripe not configured' });
      }

      const { sessionId } = req.body;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'Session ID required' });
      }

      // Retrieve the session from Stripe
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      
      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }

      // Verify the session belongs to this user
      if (session.metadata?.firebaseUid !== req.firebaseUser.uid) {
        return res.status(403).json({ message: 'Session does not belong to this user' });
      }

      // Check if payment was successful
      if (session.payment_status !== 'paid') {
        return res.status(400).json({ 
          message: 'Payment not completed', 
          status: session.payment_status 
        });
      }

      // Get user and transaction
      const user = await syncUserWithDatabase(req.firebaseUser);
      const transaction = await storage.getTransactionByPaymentId(session.id);

      if (!transaction) {
        return res.status(404).json({ message: 'Transaction not found' });
      }

      if (transaction.status === 'completed') {
        return res.json({ 
          message: 'Credits already added', 
          credits: transaction.creditsPurchased 
        });
      }

      // Add credits to user account
      const newCreditBalance = user.creditBalance + transaction.creditsPurchased;
      await storage.updateUserCredits(user.id, newCreditBalance);

      // Update transaction status
      await storage.updateTransactionStatus(transaction.id, 'completed');

      res.json({ 
        message: 'Payment verified and credits added', 
        creditsAdded: transaction.creditsPurchased,
        newBalance: newCreditBalance
      });

    } catch (error: any) {
      console.error('Error verifying payment:', error);
      res.status(500).json({ 
        message: 'Error verifying payment', 
        error: error.message 
      });
    }
  });

  // Get user analytics endpoint
  app.get('/api/user/analytics', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const user = await syncUserWithDatabase(req.firebaseUser);
      
      // Get user's transcriptions and credit usage
      const transcriptions = await storage.getUserTranscriptions(user.id);
      const creditUsage = await storage.getUserCreditUsage(user.id);

      // Calculate analytics
      const completedTranscriptions = transcriptions.filter(t => t.status === 'completed');
      const totalMinutesTranscribed = completedTranscriptions.reduce((sum, t) => sum + (t.duration || 0), 0) / 60;
      const totalCreditsUsed = creditUsage.reduce((sum, usage) => sum + usage.creditsUsed, 0);

      // Calculate accuracy metrics (estimated vs actual duration)
      const transcriptionsWithBoth = completedTranscriptions.filter(t => 
        t.estimatedDuration && t.duration
      );
      const avgEstimated = transcriptionsWithBoth.length > 0 
        ? transcriptionsWithBoth.reduce((sum, t) => sum + (t.estimatedDuration || 0), 0) / transcriptionsWithBoth.length / 60
        : 0;
      const avgActual = transcriptionsWithBoth.length > 0
        ? transcriptionsWithBoth.reduce((sum, t) => sum + (t.duration || 0), 0) / transcriptionsWithBoth.length / 60
        : 0;
      
      const accuracy = avgEstimated > 0 
        ? Math.min(100, Math.max(0, 100 - Math.abs((avgEstimated - avgActual) / avgActual) * 100))
        : 0;

      // Generate recent activity (last 7 days)
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);
        
        const dayTranscriptions = transcriptions.filter(t => {
          const tDate = new Date(t.createdAt);
          tDate.setHours(0, 0, 0, 0);
          return tDate.getTime() === date.getTime();
        });
        
        const dayCreditUsage = creditUsage.filter(usage => {
          const uDate = new Date(usage.createdAt);
          uDate.setHours(0, 0, 0, 0);
          return uDate.getTime() === date.getTime();
        });

        return {
          date: date.toISOString(),
          transcriptions: dayTranscriptions.length,
          minutesTranscribed: dayTranscriptions.reduce((sum, t) => sum + (t.duration || 0), 0) / 60,
          creditsUsed: dayCreditUsage.reduce((sum, usage) => sum + usage.creditsUsed, 0),
        };
      });

      // Calculate average processing time (mock data for now)
      const avgProcessingTime = completedTranscriptions.length > 0 ? 45 : 0; // 45 seconds per minute average

      // Popular formats (mock data since we don't track downloads yet)
      const popularFormats = [
        { format: 'srt', count: Math.floor(completedTranscriptions.length * 0.6), percentage: 60 },
        { format: 'vtt', count: Math.floor(completedTranscriptions.length * 0.3), percentage: 30 },
        { format: 'txt', count: Math.floor(completedTranscriptions.length * 0.1), percentage: 10 },
      ];

      const analytics = {
        totalTranscriptions: transcriptions.length,
        totalMinutesTranscribed,
        totalCreditsUsed,
        avgProcessingTime,
        recentActivity: last7Days.reverse(),
        accuracyMetrics: {
          estimatedVsActual: {
            avgEstimated,
            avgActual,
            accuracy,
          },
        },
        popularFormats,
      };

      res.json(analytics);
    } catch (error) {
      console.error('Error fetching user analytics:', error);
      res.status(500).json({ message: 'Failed to fetch analytics' });
    }
  });

  // Delete transcription endpoint
  app.delete('/api/transcriptions/:id', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const transcriptionId = req.params.id;
      
      // Get the transcription to verify ownership
      const transcription = await storage.getTranscription(transcriptionId);
      if (!transcription) {
        return res.status(404).json({ message: 'Transcription not found' });
      }

      // Verify the transcription belongs to the authenticated user
      if (transcription.userId !== req.firebaseUser.uid) {
        return res.status(403).json({ message: 'Access denied' });
      }

      // Delete associated files if they exist
      try {
        const videoMetadata = transcription.metadata as any;
        if (videoMetadata?.originalFilePath) {
          const filePath = path.resolve(videoMetadata.originalFilePath);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log(`Deleted file: ${filePath}`);
          }
        }
      } catch (fileError) {
        console.warn('Error deleting associated file:', fileError);
        // Continue with deletion even if file deletion fails
      }

      // Delete the transcription from database
      await storage.deleteTranscription(transcriptionId);

      res.json({ message: 'Transcription deleted successfully' });
    } catch (error) {
      console.error('Error deleting transcription:', error);
      res.status(500).json({ message: 'Failed to delete transcription' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

// Helper function to format time in seconds to display
// Note: This is no longer used since we now get SRT format directly from AssemblyAI
// but kept for reference or potential future use
function formatTime(seconds: number): string {
  // Format in proper SRT format: HH:MM:SS,mmm
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

// Helper function to calculate progress percentage
function calculateProgress(status: string, previousProgress: number = 0): number {
  switch (status) {
    case "queued": 
      return Math.max(previousProgress, 20);
    case "processing":
      // More granular progress increments for better visual feedback
      if (previousProgress < 20) return 20;
      if (previousProgress < 35) return previousProgress + 3;
      if (previousProgress < 55) return previousProgress + 2;
      if (previousProgress < 75) return previousProgress + 3;
      if (previousProgress < 95) return previousProgress + 1;
      return 95; // Reserve 100% for completed
    case "completed":
      return 100;
    default:
      // For unknown states, start at 10%
      return Math.max(previousProgress, 10);
  }
}