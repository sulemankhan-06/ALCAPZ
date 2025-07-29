var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/index.ts
import express2 from "express";

// server/routes.ts
import { createServer } from "http";

// shared/schema.ts
var schema_exports = {};
__export(schema_exports, {
  adminUsers: () => adminUsers,
  creditUsage: () => creditUsage,
  insertCreditUsageSchema: () => insertCreditUsageSchema,
  insertTransactionSchema: () => insertTransactionSchema,
  insertTranscriptionSchema: () => insertTranscriptionSchema,
  sessions: () => sessions,
  transactions: () => transactions,
  transcriptionResultSchema: () => transcriptionResultSchema,
  transcriptions: () => transcriptions,
  upsertUserSchema: () => upsertUserSchema,
  urlSchema: () => urlSchema,
  users: () => users
});
import { sql } from "drizzle-orm";
import { pgTable, text, integer, timestamp, jsonb, decimal, index, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
var sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull()
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);
var users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  // Replit user ID (string)
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  creditBalance: integer("credit_balance").default(0).notNull(),
  // Credits available
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  // Dollar amount: $9.90, $49.50, etc.
  creditsPurchased: integer("credits_purchased").notNull(),
  // Number of credits purchased
  paymentMethod: varchar("payment_method").notNull(),
  // 'stripe' or 'paypal'
  paymentId: varchar("payment_id").notNull(),
  // External payment ID
  status: varchar("status").notNull().default("pending"),
  // 'pending', 'completed', 'failed'
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var creditUsage = pgTable("credit_usage", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  transcriptionId: varchar("transcription_id").notNull().references(() => transcriptions.id, { onDelete: "cascade" }),
  creditsUsed: integer("credits_used").notNull(),
  // Number of credits deducted
  minutesTranscribed: decimal("minutes_transcribed", { precision: 8, scale: 2 }).notNull(),
  // Actual duration transcribed
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var adminUsers = pgTable("admin_users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var upsertUserSchema = createInsertSchema(users).pick({
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  profileImageUrl: true,
  creditBalance: true
});
var transcriptions = pgTable("transcriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }),
  // NULL for anonymous users (backward compatibility)
  sourceUrl: text("source_url").notNull(),
  title: text("title"),
  duration: integer("duration"),
  // Duration in seconds
  estimatedDuration: integer("estimated_duration"),
  // Pre-processing estimate
  status: text("status").notNull().default("processing"),
  // idle, processing, completed, failed
  progress: integer("progress").default(0),
  progressMessage: text("progress_message"),
  srtContent: text("srt_content"),
  vttContent: text("vtt_content"),
  captions: jsonb("captions"),
  error: text("error"),
  creditsUsed: integer("credits_used"),
  // Credits deducted for this transcription
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").default(sql`NOW() + INTERVAL '7 days'`).notNull(),
  // Auto-delete after 7 days
  metadata: jsonb("metadata"),
  videoUrl: text("video_url")
});
var insertTransactionSchema = createInsertSchema(transactions).pick({
  userId: true,
  amount: true,
  creditsPurchased: true,
  paymentMethod: true,
  paymentId: true
});
var insertCreditUsageSchema = createInsertSchema(creditUsage).pick({
  userId: true,
  transcriptionId: true,
  creditsUsed: true,
  minutesTranscribed: true
});
var insertTranscriptionSchema = createInsertSchema(transcriptions).pick({
  userId: true,
  sourceUrl: true,
  title: true,
  estimatedDuration: true
});
var urlSchema = z.object({
  url: z.string().url("Please enter a valid URL")
});
var transcriptionResultSchema = z.object({
  id: z.string(),
  text: z.string(),
  words: z.array(z.object({
    text: z.string(),
    start: z.number(),
    end: z.number(),
    confidence: z.number()
  })).optional(),
  status: z.string(),
  error: z.string().optional(),
  audio_url: z.string().optional(),
  audio_duration: z.number().optional(),
  utterances: z.array(z.object({
    start: z.number(),
    end: z.number(),
    text: z.string(),
    speaker: z.string().optional()
  })).optional()
});

// server/db.ts
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
neonConfig.webSocketConstructor = ws;
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?"
  );
}
var pool = new Pool({ connectionString: process.env.DATABASE_URL });
var db = drizzle({ client: pool, schema: schema_exports });

// server/storage.ts
import { eq, desc } from "drizzle-orm";
var DatabaseStorage = class {
  // User operations (mandatory for Replit Auth)
  async getUser(id) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || void 0;
  }
  async upsertUser(userData) {
    const [user] = await db.insert(users).values(userData).onConflictDoUpdate({
      target: users.id,
      set: {
        ...userData,
        updatedAt: /* @__PURE__ */ new Date()
      }
    }).returning();
    return user;
  }
  async getUserByEmail(email) {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || void 0;
  }
  async updateUserCredits(userId, creditBalance) {
    const [user] = await db.update(users).set({ creditBalance, updatedAt: /* @__PURE__ */ new Date() }).where(eq(users.id, userId)).returning();
    return user;
  }
  // Transcription methods
  async getTranscription(id) {
    const [transcription] = await db.select().from(transcriptions).where(eq(transcriptions.id, id));
    return transcription || void 0;
  }
  async createTranscription(data) {
    const [transcription] = await db.insert(transcriptions).values({
      userId: data.userId || null,
      sourceUrl: data.sourceUrl || "",
      title: data.title || "Untitled Transcription",
      estimatedDuration: data.estimatedDuration || null,
      status: "processing",
      progress: 0
    }).returning();
    return transcription;
  }
  async updateTranscription(id, data) {
    const [transcription] = await db.update(transcriptions).set({ ...data, updatedAt: /* @__PURE__ */ new Date() }).where(eq(transcriptions.id, id)).returning();
    if (!transcription) {
      throw new Error(`Transcription with ID ${id} not found`);
    }
    return transcription;
  }
  async getUserTranscriptions(userId) {
    return await db.select().from(transcriptions).where(eq(transcriptions.userId, userId)).orderBy(desc(transcriptions.createdAt));
  }
  // Transaction methods
  async createTransaction(transaction) {
    const [newTransaction] = await db.insert(transactions).values(transaction).returning();
    return newTransaction;
  }
  async updateTransaction(id, data) {
    const [transaction] = await db.update(transactions).set({ ...data, updatedAt: /* @__PURE__ */ new Date() }).where(eq(transactions.id, id)).returning();
    if (!transaction) {
      throw new Error(`Transaction with ID ${id} not found`);
    }
    return transaction;
  }
  async getUserTransactions(userId) {
    return await db.select().from(transactions).where(eq(transactions.userId, userId)).orderBy(desc(transactions.createdAt));
  }
  // Credit usage methods
  async createCreditUsage(usage) {
    const [newUsage] = await db.insert(creditUsage).values(usage).returning();
    return newUsage;
  }
  async getUserCreditUsage(userId) {
    return await db.select().from(creditUsage).where(eq(creditUsage.userId, userId)).orderBy(desc(creditUsage.createdAt));
  }
  // Admin methods
  async createAdminUser(email) {
    const [admin2] = await db.insert(adminUsers).values({ email }).returning();
    return admin2;
  }
  async isAdminUser(email) {
    const [admin2] = await db.select().from(adminUsers).where(eq(adminUsers.email, email));
    return !!admin2;
  }
};
var storage = new DatabaseStorage();

// server/firebaseAuth.ts
import admin from "firebase-admin";
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.VITE_FIREBASE_PROJECT_ID
  });
}
var verifyFirebaseToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const idToken = authHeader.split("Bearer ")[1];
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.firebaseUser = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      name: decodedToken.name,
      picture: decodedToken.picture
    };
    next();
  } catch (error) {
    console.error("Error verifying Firebase token:", error);
    return res.status(401).json({ message: "Unauthorized" });
  }
};
var syncUserWithDatabase = async (firebaseUser) => {
  try {
    let user = await storage.getUser(firebaseUser.uid);
    if (!user) {
      user = await storage.upsertUser({
        id: firebaseUser.uid,
        email: firebaseUser.email || null,
        firstName: firebaseUser.name?.split(" ")[0] || null,
        lastName: firebaseUser.name?.split(" ").slice(1).join(" ") || null,
        profileImageUrl: firebaseUser.picture || null,
        creditBalance: 0
        // New users start with 0 credits
      });
    } else {
      user = await storage.upsertUser({
        id: firebaseUser.uid,
        email: firebaseUser.email || user.email,
        firstName: firebaseUser.name?.split(" ")[0] || user.firstName,
        lastName: firebaseUser.name?.split(" ").slice(1).join(" ") || user.lastName,
        profileImageUrl: firebaseUser.picture || user.profileImageUrl,
        creditBalance: user.creditBalance
        // Preserve existing credit balance
      });
    }
    return user;
  } catch (error) {
    console.error("Error syncing user with database:", error);
    throw error;
  }
};

// server/services/rapidApi.ts
import fetch from "node-fetch";
import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import https from "https";
var RAPID_API_KEY = process.env.RAPID_API_KEY || "ade14f5d8dmshb4ebb0bb57332e8p1b9b0cjsn760076d2f7f8";
var RAPID_API_HOST = "social-download-all-in-one.p.rapidapi.com";
async function downloadAudioFromUrl(url, outputPath) {
  try {
    console.log(`Processing URL: ${url} to extract audio`);
    const options = {
      method: "POST",
      hostname: "social-download-all-in-one.p.rapidapi.com",
      path: "/v1/social/autolink",
      headers: {
        "x-rapidapi-key": RAPID_API_KEY,
        "x-rapidapi-host": RAPID_API_HOST,
        "Content-Type": "application/json"
      }
    };
    const apiResponse = await new Promise((resolve, reject) => {
      const req = https.request(options, (res) => {
        const chunks = [];
        res.on("data", (chunk) => {
          chunks.push(chunk);
        });
        res.on("end", () => {
          const body = Buffer.concat(chunks);
          try {
            const data = JSON.parse(body.toString());
            resolve(data);
          } catch (error) {
            reject(new Error(`Failed to parse RapidAPI response: ${error}`));
          }
        });
        res.on("error", (error) => {
          reject(error);
        });
      });
      req.on("error", (error) => {
        reject(error);
      });
      req.write(JSON.stringify({ url }));
      req.end();
    });
    console.log("Response received from RapidAPI");
    console.log("API Response:", JSON.stringify(apiResponse));
    let audioLinks = [];
    if (apiResponse && apiResponse.links && Array.isArray(apiResponse.links)) {
      audioLinks = apiResponse.links.filter(
        (link) => (link.type?.toLowerCase().includes("audio") || link.mime_type?.toLowerCase().includes("audio") || link.extension?.toLowerCase() === "mp3") && link.url
        // Ensure URL exists
      );
    } else if (apiResponse && apiResponse.result && typeof apiResponse.result === "object") {
      if (Array.isArray(apiResponse.result)) {
        audioLinks = apiResponse.result.filter(
          (item) => item && item.url && typeof item.url === "string"
        );
      } else if (apiResponse.result.formats && Array.isArray(apiResponse.result.formats)) {
        audioLinks = apiResponse.result.formats.filter(
          (format) => (format.mimeType?.toLowerCase().includes("audio") || format.extension?.toLowerCase() === "mp3" || format.formatId?.toString().includes("251")) && // Common audio format ID
          format.url
        );
      }
    } else if (Array.isArray(apiResponse)) {
      audioLinks = apiResponse.filter(
        (item) => item && item.url && typeof item.url === "string" && (item.mimeType?.toLowerCase().includes("audio") || item.extension?.toLowerCase() === "mp3" || item.formatId?.toString().includes("251"))
      );
    }
    console.log(`Found ${audioLinks.length} audio links in response`);
    if (audioLinks.length === 0) {
      console.log(
        "No specific audio links found, searching for any downloadable URL"
      );
      let anyDownloadLinks = [];
      if (apiResponse && apiResponse.links && Array.isArray(apiResponse.links)) {
        anyDownloadLinks = apiResponse.links.filter(
          (link) => link.url && typeof link.url === "string"
        );
      } else if (apiResponse && apiResponse.result) {
        if (Array.isArray(apiResponse.result)) {
          anyDownloadLinks = apiResponse.result.filter(
            (item) => item && item.url && typeof item.url === "string"
          );
        } else if (apiResponse.result.formats && Array.isArray(apiResponse.result.formats)) {
          anyDownloadLinks = apiResponse.result.formats.filter(
            (format) => format && format.url && typeof format.url === "string"
          );
        } else if (apiResponse.result.url && typeof apiResponse.result.url === "string") {
          anyDownloadLinks = [apiResponse.result];
        }
      } else if (Array.isArray(apiResponse)) {
        anyDownloadLinks = apiResponse.filter(
          (item) => item && item.url && typeof item.url === "string"
        );
      } else if (apiResponse && apiResponse.url && typeof apiResponse.url === "string") {
        anyDownloadLinks = [apiResponse];
      }
      if (anyDownloadLinks.length > 0) {
        console.log(
          "Found general download links, using the first available one"
        );
        audioLinks.push(anyDownloadLinks[0]);
      } else {
        console.error("Complete API response:", JSON.stringify(apiResponse));
        throw new Error("No download links found in the response");
      }
    }
    let bestAudioLink = audioLinks.sort((a, b) => {
      if (a.extension === "mp3" && b.extension !== "mp3") return -1;
      if (a.extension !== "mp3" && b.extension === "mp3") return 1;
      if (a.quality && b.quality) {
        return parseInt(b.quality) - parseInt(a.quality);
      }
      return 0;
    })[0];
    if (apiResponse.source && apiResponse.source === "youtube") {
      console.log("Processing YouTube-specific response format");
      try {
        if (apiResponse.medias && Array.isArray(apiResponse.medias)) {
          console.log(
            `Found ${apiResponse.medias.length} media items in YouTube response`
          );
          const audioOnlyItems = apiResponse.medias.filter(
            (media) => (media.type && media.type.toLowerCase().includes("audio") || media.mimeType && media.mimeType.toLowerCase().includes("audio") || media.formatId && ["139", "140", "141", "249", "250", "251"].includes(
              media.formatId.toString()
            )) && media.url && typeof media.url === "string"
          );
          if (audioOnlyItems.length > 0) {
            console.log(`Found ${audioOnlyItems.length} audio-only items`);
            audioOnlyItems.sort(
              (a, b) => (b.bitrate || 0) - (a.bitrate || 0)
            );
            const bestAudio = audioOnlyItems[0];
            if (bestAudio && bestAudio.url) {
              console.log(
                `Selected audio format: ${bestAudio.formatId || "unknown"}, bitrate: ${bestAudio.bitrate || "unknown"}`
              );
              audioLinks = [bestAudio];
              bestAudioLink = bestAudio;
            }
          } else if (apiResponse.medias.length > 0 && (!bestAudioLink || !bestAudioLink.url)) {
            console.log(
              "No audio-only formats found, looking for video formats with audio"
            );
            const videoWithAudioItems = apiResponse.medias.filter(
              (media) => media.url && typeof media.url === "string" && (!media.formatId || !["160", "133", "134", "135", "136"].includes(
                media.formatId.toString()
              ))
            );
            if (videoWithAudioItems.length > 0) {
              videoWithAudioItems.sort(
                (a, b) => (a.height || 1080) - (b.height || 1080)
              );
              const smallestVideoWithAudio = videoWithAudioItems[0];
              if (smallestVideoWithAudio && smallestVideoWithAudio.url) {
                console.log(
                  `Selected video format with audio: ${smallestVideoWithAudio.formatId || "unknown"}, resolution: ${smallestVideoWithAudio.height || "unknown"}p`
                );
                audioLinks = [smallestVideoWithAudio];
                bestAudioLink = smallestVideoWithAudio;
              }
            }
          }
        }
      } catch (error) {
        console.error("Error in YouTube format extraction:", error);
      }
    }
    console.log(
      `Selected download URL: ${bestAudioLink.url.substring(0, 50)}...`
    );
    const audioResponse = await fetch(bestAudioLink.url);
    if (!audioResponse.ok) {
      throw new Error(
        `Failed to download audio file: ${audioResponse.statusText}`
      );
    }
    if (!audioResponse.body) {
      throw new Error("Response body is null");
    }
    const parentDir = path.dirname(outputPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    const fileStream = fs.createWriteStream(outputPath);
    await pipeline(audioResponse.body, fileStream);
    console.log(`Audio file saved to ${outputPath}`);
    return {
      title: apiResponse.title || "Video Transcription",
      duration: apiResponse.duration,
      author: apiResponse.author
    };
  } catch (error) {
    console.error("Error downloading audio from URL:", error);
    if (fs.existsSync(outputPath)) {
      fs.unlinkSync(outputPath);
    }
    throw error;
  }
}

// server/services/assemblyAi.ts
import fetch2 from "node-fetch";
import fs2 from "fs";
var ASSEMBLY_AI_API_KEY = process.env.ASSEMBLY_AI_API_KEY;
var ASSEMBLY_AI_API_URL = "https://api.assemblyai.com/v2";
var getAuthHeaders = (contentType) => {
  if (!ASSEMBLY_AI_API_KEY) {
    console.error("AssemblyAI API key is not set");
    throw new Error(
      "AssemblyAI API key is missing. Please set the ASSEMBLY_AI_API_KEY environment variable."
    );
  }
  const headers = {
    authorization: ASSEMBLY_AI_API_KEY
  };
  if (contentType) {
    headers["content-type"] = contentType;
  }
  console.log("Using AssemblyAI API headers:", {
    ...headers,
    authorization: headers.authorization ? "PRESENT" : "MISSING"
  });
  return headers;
};
async function uploadAudioFile(filePath) {
  try {
    const fileContent = fs2.readFileSync(filePath);
    console.log("File Content:", fileContent);
    const response = await fetch2(`${ASSEMBLY_AI_API_URL}/upload`, {
      method: "POST",
      headers: getAuthHeaders("application/octet-stream"),
      body: fileContent
    });
    if (!response.ok) {
      throw new Error(`Failed to upload audio file: ${response.statusText}`);
    }
    const data = await response.json();
    return data.upload_url;
  } catch (error) {
    console.error("Error uploading audio file to AssemblyAI:", error);
    throw error;
  }
}
async function transcribeAudio(filePath) {
  try {
    console.log(`[AssemblyAI] Starting transcription process for file: ${filePath}`);
    if (!fs2.existsSync(filePath)) {
      console.error(`[AssemblyAI] File not found: ${filePath}`);
      throw new Error(`File not found: ${filePath}`);
    }
    const stats = fs2.statSync(filePath);
    console.log(`[AssemblyAI] File size: ${stats.size} bytes`);
    console.log(`[AssemblyAI] Uploading file to AssemblyAI...`);
    const uploadUrl = await uploadAudioFile(filePath);
    console.log(`[AssemblyAI] File uploaded successfully, got URL: ${uploadUrl}`);
    console.log(`[AssemblyAI] Submitting transcription request...`);
    const response = await fetch2(`${ASSEMBLY_AI_API_URL}/transcript`, {
      method: "POST",
      headers: getAuthHeaders("application/json"),
      body: JSON.stringify({
        audio_url: uploadUrl,
        language_detection: true,
        punctuate: true,
        format_text: true
      })
    });
    if (!response.ok) {
      const errorDetails = await response.text();
      console.error(
        `[AssemblyAI] API error: ${response.status} ${response.statusText}`,
        errorDetails
      );
      throw new Error(
        `Failed to submit transcription request: ${response.statusText} - ${errorDetails}`
      );
    }
    const data = await response.json();
    console.log(`[AssemblyAI] Transcription request submitted successfully, got ID: ${data.id}`);
    return data.id;
  } catch (error) {
    console.error(
      "Error submitting transcription request to AssemblyAI:",
      error
    );
    throw error;
  }
}
async function getTranscriptionStatus(transcriptionId) {
  try {
    const response = await fetch2(
      `${ASSEMBLY_AI_API_URL}/transcript/${transcriptionId}`,
      {
        method: "GET",
        headers: getAuthHeaders()
      }
    );
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(
        `Failed to get transcription status: ${response.statusText}`
      );
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Error checking transcription status:", error);
    throw error;
  }
}
async function getTranscriptionSrt(transcriptionId) {
  try {
    console.log(`Fetching SRT format for transcription ${transcriptionId}`);
    const response = await fetch2(
      `${ASSEMBLY_AI_API_URL}/transcript/${transcriptionId}/srt`,
      {
        method: "GET",
        headers: getAuthHeaders()
      }
    );
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      const errorDetails = await response.text();
      console.error(
        `AssemblyAI API SRT error: ${response.status} ${response.statusText}`,
        errorDetails
      );
      throw new Error(
        `Failed to get SRT: ${response.statusText} - ${errorDetails}`
      );
    }
    const srtContent = await response.text();
    console.log(
      `SRT content fetched successfully with length: ${srtContent.length} characters`
    );
    return srtContent;
  } catch (error) {
    console.error("Error fetching SRT from AssemblyAI:", error);
    throw error;
  }
}
async function getTranscriptionVtt(transcriptionId) {
  try {
    console.log(`Fetching VTT format for transcription ${transcriptionId}`);
    const response = await fetch2(
      `${ASSEMBLY_AI_API_URL}/transcript/${transcriptionId}/vtt`,
      {
        method: "GET",
        headers: getAuthHeaders()
      }
    );
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      const errorDetails = await response.text();
      console.error(
        `AssemblyAI API VTT error: ${response.status} ${response.statusText}`,
        errorDetails
      );
      throw new Error(
        `Failed to get VTT: ${response.statusText} - ${errorDetails}`
      );
    }
    const vttContent = await response.text();
    console.log(
      `VTT content fetched successfully with length: ${vttContent.length} characters`
    );
    return vttContent;
  } catch (error) {
    console.error("Error fetching VTT from AssemblyAI:", error);
    throw error;
  }
}

// server/routes.ts
import fs3 from "fs";
import path2 from "path";
import { tmpdir } from "os";
import { v4 as uuidv4 } from "uuid";
import multer from "multer";
import { exec } from "child_process";
var UPLOADS_DIR = path2.join(process.cwd(), "uploads");
var TEMP_DIR = path2.join(tmpdir(), "captionize-ai");
if (!fs3.existsSync(UPLOADS_DIR)) {
  fs3.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs3.existsSync(TEMP_DIR)) {
  fs3.mkdirSync(TEMP_DIR, { recursive: true });
}
var fileStorage = multer.diskStorage({
  destination: function(req, file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename: function(req, file, cb) {
    const uniqueFilename = `${uuidv4()}${path2.extname(file.originalname)}`;
    cb(null, uniqueFilename);
  }
});
var upload = multer({
  storage: fileStorage,
  limits: {
    fileSize: 5 * 1024 * 1024 * 1024
    // 5GB limit
  },
  fileFilter: function(req, file, cb) {
    const validMimeTypes = [
      "audio/mpeg",
      "audio/mp3",
      "audio/wav",
      "audio/ogg",
      "video/mp4",
      "video/mpeg",
      "video/webm",
      "video/quicktime"
    ];
    if (validMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only audio and video files are allowed."));
    }
  }
});
async function registerRoutes(app2) {
  app2.post("/api/auth/sync-user", verifyFirebaseToken, async (req, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const user = await syncUserWithDatabase(req.firebaseUser);
      res.json(user);
    } catch (error) {
      console.error("Error syncing user:", error);
      res.status(500).json({ message: "Failed to sync user" });
    }
  });
  app2.get("/api/user/transcriptions", verifyFirebaseToken, async (req, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const transcriptions2 = await storage.getUserTranscriptions(req.firebaseUser.uid);
      res.json(transcriptions2);
    } catch (error) {
      console.error("Error fetching user transcriptions:", error);
      res.status(500).json({ message: "Failed to fetch transcriptions" });
    }
  });
  app2.get("/api/user/transactions", verifyFirebaseToken, async (req, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const transactions2 = await storage.getUserTransactions(req.firebaseUser.uid);
      res.json(transactions2);
    } catch (error) {
      console.error("Error fetching user transactions:", error);
      res.status(500).json({ message: "Failed to fetch transactions" });
    }
  });
  app2.get("/api/user/credit-usage", verifyFirebaseToken, async (req, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const creditUsage2 = await storage.getUserCreditUsage(req.firebaseUser.uid);
      res.json(creditUsage2);
    } catch (error) {
      console.error("Error fetching credit usage:", error);
      res.status(500).json({ message: "Failed to fetch credit usage" });
    }
  });
  app2.post("/api/estimate-duration", verifyFirebaseToken, async (req, res) => {
    try {
      if (!req.firebaseUser) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const { url } = req.body;
      if (!url) {
        return res.status(400).json({ message: "URL is required" });
      }
      try {
        const metadata = await downloadAudioFromUrl(url, "");
        const estimatedDuration = metadata?.duration || 300;
        const estimatedCredits = Math.ceil(estimatedDuration / 60);
        res.json({
          estimatedDuration,
          estimatedCredits,
          title: metadata?.title || "Unknown Video"
        });
      } catch (error) {
        res.json({
          estimatedDuration: 300,
          // 5 minutes default
          estimatedCredits: 5,
          title: "Unknown Video"
        });
      }
    } catch (error) {
      console.error("Error estimating duration:", error);
      res.status(500).json({ message: "Failed to estimate duration" });
    }
  });
  async function processFileTranscription(filePath, fileName, userId) {
    console.log(`[processFileTranscription] Starting processing for file: ${fileName}, path: ${filePath}`);
    const newTranscription = await storage.createTranscription({
      userId: userId || null,
      sourceUrl: `file://${fileName}`,
      title: `Uploaded file: ${fileName}`
    });
    console.log(`[processFileTranscription] Created transcription record with ID: ${newTranscription.id}`);
    await storage.updateTranscription(newTranscription.id, {
      progress: 40
      // Skip the download step as file is already uploaded
    });
    console.log(`[processFileTranscription] Sending file to AssemblyAI for transcription: ${filePath}`);
    try {
      const transcriptionId = await transcribeAudio(filePath);
      console.log(`[processFileTranscription] Successfully got AssemblyAI ID: ${transcriptionId} for ${fileName}`);
      await storage.updateTranscription(newTranscription.id, {
        metadata: {
          assemblyAiId: transcriptionId,
          originalFilename: fileName,
          originalFilePath: filePath
        },
        progress: 66
        // Indicate progress after submission to AssemblyAI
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
    } catch (apiError) {
      console.error("Error with AssemblyAI transcription:", apiError);
      if (apiError.message && (apiError.message.includes("authorization") || apiError.message.includes("Unauthorized") || apiError.message.includes("API key"))) {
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
      await storage.updateTranscription(newTranscription.id, {
        status: "failed",
        error: `Transcription service error: ${apiError.message || "Unknown error"}`
      });
      return {
        success: false,
        error: `Transcription service error: ${apiError.message || "Unknown error"}`,
        id: newTranscription.id,
        status: "failed"
      };
    }
  }
  app2.post("/api/upload/multiple", upload.array("files", 5), async (req, res) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ message: "No files uploaded" });
      }
      const uploadedFiles = req.files;
      console.log(`Processing ${uploadedFiles.length} uploaded files`);
      const results = await Promise.all(
        uploadedFiles.map(async (file, index2) => {
          try {
            console.log(`Processing file ${index2 + 1}/${uploadedFiles.length}: ${file.originalname}`);
            const result = await processFileTranscription(file.path, file.originalname);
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
      const successfulResults = results.filter((r) => r.success);
      console.log(`Successfully processed ${successfulResults.length}/${uploadedFiles.length} files`);
      const isValidTranscriptionResult = (result) => {
        return result.success === true && typeof result.id === "string" && typeof result.status === "string";
      };
      successfulResults.forEach((result, index2) => {
        if (isValidTranscriptionResult(result)) {
          console.log(`Result ${index2 + 1}: ID ${result.id}, status: ${result.status}`);
        } else {
          console.log(`Result ${index2 + 1}: Valid result but missing expected properties`);
        }
      });
      res.status(200).json({
        totalFiles: uploadedFiles.length,
        successCount: results.filter((r) => r.success).length,
        results
      });
    } catch (error) {
      console.error("Error processing multiple file upload:", error);
      res.status(500).json({
        message: "An error occurred while processing your files",
        error: error instanceof Error ? error.message : String(error)
      });
      if (req.files) {
        const uploadedFiles = req.files;
        uploadedFiles.forEach((file) => {
          try {
          } catch (cleanupError) {
            console.error(`Error cleaning up file ${file.path}:`, cleanupError);
          }
        });
      }
    }
  });
  app2.post("/api/upload", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }
      console.log(`Processing uploaded file: ${req.file.path}`);
      const newTranscription = await storage.createTranscription({
        sourceUrl: `file://${req.file.originalname}`,
        title: `Uploaded file: ${req.file.originalname}`
      });
      await storage.updateTranscription(newTranscription.id, {
        progress: 40
        // Skip the download step as file is already uploaded
      });
      console.log(`Sending uploaded file to AssemblyAI for transcription`);
      try {
        const transcriptionId = await transcribeAudio(req.file.path);
        await storage.updateTranscription(newTranscription.id, {
          metadata: {
            assemblyAiId: transcriptionId,
            originalFilename: req.file.originalname,
            originalFilePath: req.file.path
          },
          progress: 66
          // Indicate progress after submission to AssemblyAI
        });
        res.status(200).json({
          id: newTranscription.id,
          status: "processing",
          sourceUrl: `file://${req.file.originalname}`,
          progress: 66,
          title: `Uploaded file: ${req.file.originalname}`
        });
      } catch (apiError) {
        console.error("Error with AssemblyAI transcription:", apiError);
        if (apiError.message && (apiError.message.includes("authorization") || apiError.message.includes("Unauthorized") || apiError.message.includes("API key"))) {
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
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: `Transcription service error: ${apiError.message || "Unknown error"}`
        });
        res.status(500).json({
          message: "Failed to process audio with transcription service",
          error: apiError.message || "Unknown error",
          id: newTranscription.id,
          status: "failed"
        });
      }
    } catch (error) {
      console.error("Error processing file upload:", error);
      res.status(500).json({
        message: "An error occurred while processing your file",
        error: error instanceof Error ? error.message : String(error)
      });
      if (req.file) {
      }
    }
  });
  app2.post("/api/transcribe", async (req, res) => {
    try {
      const validateUrl = urlSchema.safeParse(req.body);
      if (!validateUrl.success) {
        return res.status(400).json({ message: "Invalid URL" });
      }
      const { url } = validateUrl.data;
      console.log(`Processing transcription request for URL: ${url}`);
      const newTranscription = await storage.createTranscription({
        sourceUrl: url,
        title: "Processing..."
      });
      console.log(`Downloading audio from ${url} using RapidAPI`);
      const fileId = uuidv4();
      const outputExt = "mp3";
      const outputPath = path2.join(UPLOADS_DIR, `${fileId}.${outputExt}`);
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
      if (!metadata || !fs3.existsSync(outputPath)) {
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: "Failed to extract audio from the provided URL"
        });
        return res.status(400).json({
          message: "Failed to extract audio from the provided URL"
        });
      }
      await storage.updateTranscription(newTranscription.id, {
        title: metadata.title || "Video Transcription",
        duration: metadata.duration,
        progress: 33
        // Indicate progress after audio extraction
      });
      console.log(`Sending audio to AssemblyAI for transcription`);
      try {
        const transcriptionId = await transcribeAudio(outputPath);
        await storage.updateTranscription(newTranscription.id, {
          metadata: { assemblyAiId: transcriptionId },
          progress: 66
          // Indicate progress after submission to AssemblyAI
        });
      } catch (apiError) {
        console.error("Error with AssemblyAI transcription:", apiError);
        if (apiError.message && (apiError.message.includes("authorization") || apiError.message.includes("Unauthorized") || apiError.message.includes("API key"))) {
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
        await storage.updateTranscription(newTranscription.id, {
          status: "failed",
          error: `Transcription service error: ${apiError.message || "Unknown error"}`
        });
        res.status(500).json({
          message: "Failed to process audio with transcription service",
          error: apiError.message || "Unknown error",
          id: newTranscription.id,
          status: "failed"
        });
        return;
      }
      res.status(200).json({
        id: newTranscription.id,
        status: "processing",
        sourceUrl: url,
        progress: 66,
        title: metadata.title || "Video Transcription"
      });
      console.log(`Cleaning up temporary file ${outputPath}`);
    } catch (error) {
      console.error("Error processing transcription request:", error);
      res.status(500).json({
        message: "An error occurred while processing your request",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  app2.get("/api/transcribe/:id", async (req, res) => {
    try {
      const transcriptionId = req.params.id;
      const storedTranscription = await storage.getTranscription(transcriptionId);
      if (!storedTranscription) {
        return res.status(404).json({ message: "Transcription not found" });
      }
      const metadata = storedTranscription.metadata;
      const assemblyAiId = metadata?.assemblyAiId;
      if (!assemblyAiId) {
        return res.status(400).json({
          status: "failed",
          error: "Missing AssemblyAI transcription ID"
        });
      }
      console.log(`Checking status for AssemblyAI transcription ${assemblyAiId}`);
      const transcriptionResult = await getTranscriptionStatus(assemblyAiId);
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
        const srtContent = await getTranscriptionSrt(assemblyAiId);
        if (!srtContent) {
          console.error(`Failed to get SRT content for ${assemblyAiId}`);
          return res.status(500).json({
            message: "Failed to get SRT content from transcription service",
            error: "SRT endpoint returned empty response"
          });
        }
        const vttContent = await getTranscriptionVtt(assemblyAiId);
        if (!vttContent) {
          console.error(`Failed to get VTT content for ${assemblyAiId}`);
          console.warn("VTT format not available, will continue with SRT only");
        }
        const captions = [];
        const srtLines = srtContent.split("\n");
        let currentIndex = 1;
        for (let i = 0; i < srtLines.length; i++) {
          const line = srtLines[i];
          if (/^\d+$/.test(line.trim())) {
            const id = parseInt(line.trim());
            if (i + 1 < srtLines.length) {
              const timestampLine = srtLines[i + 1];
              const timestampMatch = timestampLine.match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
              if (timestampMatch) {
                const start = timestampMatch[1];
                const end = timestampMatch[2];
                let text2 = "";
                let j = i + 2;
                while (j < srtLines.length && srtLines[j].trim() !== "") {
                  if (text2) text2 += " ";
                  text2 += srtLines[j].trim();
                  j++;
                }
                if (text2) {
                  captions.push({
                    id,
                    start,
                    end,
                    text: text2
                  });
                  currentIndex++;
                }
              }
            }
          }
        }
        const updatedTranscription = await storage.updateTranscription(transcriptionId, {
          status: "completed",
          progress: 100,
          captions,
          srtContent,
          vttContent: vttContent || void 0,
          // Only set if we got valid VTT
          title: transcriptionResult.text?.substring(0, 40) + "..." || storedTranscription.title,
          duration: transcriptionResult.audio_duration || storedTranscription.duration
        });
        return res.status(200).json({
          ...updatedTranscription,
          id: transcriptionId,
          status: "completed",
          progress: 100
        });
      }
      const progress = calculateProgress(transcriptionResult.status, storedTranscription.progress || 0);
      console.log(`Transcription ${transcriptionId} status: ${transcriptionResult.status}, progress: ${storedTranscription.progress} -> ${progress}`);
      await storage.updateTranscription(transcriptionId, {
        progress
      });
      res.status(200).json({
        id: transcriptionId,
        status: "processing",
        progress,
        sourceUrl: storedTranscription.sourceUrl,
        title: storedTranscription.title
      });
    } catch (error) {
      console.error("Error checking transcription status:", error);
      res.status(500).json({
        message: "An error occurred while checking transcription status",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  app2.get("/api/video/:id/captions", async (req, res) => {
    try {
      const transcriptionId = req.params.id;
      const transcription = await storage.getTranscription(transcriptionId);
      if (!transcription) {
        return res.status(404).json({ message: "Transcription not found" });
      }
      if (!transcription.sourceUrl.startsWith("file://")) {
        return res.status(400).json({
          message: "Burned in captions only available for uploaded videos"
        });
      }
      if (!transcription.srtContent) {
        return res.status(400).json({ message: "No captions available for this video" });
      }
      const fileMetadata = transcription.metadata;
      const originalFilePath = fileMetadata?.originalFilePath;
      if (!originalFilePath || !fs3.existsSync(originalFilePath)) {
        return res.status(400).json({ message: "Original video file not found" });
      }
      const srtFilePath = path2.join(TEMP_DIR, `${transcriptionId}.srt`);
      fs3.writeFileSync(srtFilePath, transcription.srtContent);
      const outputFileName = `${transcriptionId}_captioned.mp4`;
      const outputFilePath = path2.join(UPLOADS_DIR, outputFileName);
      if (fs3.existsSync(outputFilePath)) {
        const videoUrl = `/api/video/${transcriptionId}/stream`;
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
      const ffmpegCommand = `ffmpeg -i "${originalFilePath}" -vf subtitles="${srtFilePath}" -c:a copy "${outputFilePath}"`;
      exec(ffmpegCommand, async (error, stdout, stderr) => {
        fs3.unlinkSync(srtFilePath);
        if (error) {
          console.error(`FFmpeg error: ${error.message}`);
          console.error(`stderr: ${stderr}`);
          return res.status(500).json({
            message: "Error processing video with captions",
            error: error.message
          });
        }
        const videoUrl = `/api/video/${transcriptionId}/stream`;
        await storage.updateTranscription(transcriptionId, {
          videoUrl
        });
        res.status(200).json({
          videoUrl,
          message: "Video with captions is ready"
        });
      });
    } catch (error) {
      console.error("Error processing video with captions:", error);
      res.status(500).json({
        message: "An error occurred while processing the video with captions",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  app2.get("/api/video/:id/stream", async (req, res) => {
    try {
      const transcriptionId = req.params.id;
      const transcription = await storage.getTranscription(transcriptionId);
      if (!transcription) {
        return res.status(404).json({ message: "Transcription not found" });
      }
      const outputFileName = `${transcriptionId}_captioned.mp4`;
      const videoPath = path2.join(UPLOADS_DIR, outputFileName);
      if (!fs3.existsSync(videoPath)) {
        return res.status(404).json({ message: "Video not found" });
      }
      const stat = fs3.statSync(videoPath);
      const fileSize = stat.size;
      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunksize = end - start + 1;
        const file = fs3.createReadStream(videoPath, { start, end });
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunksize,
          "Content-Type": "video/mp4"
        });
        file.pipe(res);
      } else {
        res.writeHead(200, {
          "Content-Length": fileSize,
          "Content-Type": "video/mp4"
        });
        fs3.createReadStream(videoPath).pipe(res);
      }
    } catch (error) {
      console.error("Error streaming video:", error);
      res.status(500).json({
        message: "An error occurred while streaming the video",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  const httpServer = createServer(app2);
  return httpServer;
}
function calculateProgress(status, previousProgress = 0) {
  switch (status) {
    case "queued":
      return Math.max(previousProgress, 20);
    case "processing":
      if (previousProgress < 20) return 20;
      if (previousProgress < 35) return previousProgress + 3;
      if (previousProgress < 55) return previousProgress + 2;
      if (previousProgress < 75) return previousProgress + 3;
      if (previousProgress < 95) return previousProgress + 1;
      return 95;
    // Reserve 100% for completed
    case "completed":
      return 100;
    default:
      return Math.max(previousProgress, 10);
  }
}

// server/vite.ts
import express from "express";
import fs4 from "fs";
import path4, { dirname } from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
import { createServer as createViteServer, createLogger } from "vite";

// vite.config.js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path3 from "path";
import { fileURLToPath } from "url";
import * as cartographerPlugin from "@replit/vite-plugin-cartographer";
import * as runtimeErrorModalPlugin from "@replit/vite-plugin-runtime-error-modal";
import * as shadcnTanstackThemePlugin from "@replit/vite-plugin-shadcn-theme-json";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path3.dirname(__filename);
var vite_config_default = defineConfig({
  plugins: [
    react(),
    // cartographerPlugin.default(),
    runtimeErrorModalPlugin.default(),
    shadcnTanstackThemePlugin.default()
  ],
  server: {
    host: "0.0.0.0",
    hmr: {
      clientPort: 443
    }
  },
  root: "./client",
  resolve: {
    alias: {
      "@": path3.resolve(__dirname, "./client/src"),
      "@shared": path3.resolve(__dirname, "./shared"),
      "@assets": path3.resolve(__dirname, "./attached_assets")
    }
  }
});

// server/vite.ts
import { nanoid } from "nanoid";
var __filename2 = fileURLToPath2(import.meta.url);
var __dirname2 = dirname(__filename2);
var viteLogger = createLogger();
function log(message, source = "express") {
  const formattedTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}
async function setupVite(app2, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      }
    },
    server: serverOptions,
    appType: "custom"
  });
  app2.use(vite.middlewares);
  app2.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path4.resolve(
        __dirname2,
        "..",
        "client",
        "index.html"
      );
      let template = await fs4.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
function serveStatic(app2) {
  const distPath = path4.resolve(__dirname2);
  if (!fs4.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app2.use(express.static(distPath));
  console.log(">>>>", distPath);
  app2.use("*", (_req, res) => {
    res.sendFile(path4.resolve(distPath, "index.html"));
  });
}

// server/index.ts
var app = express2();
app.use(express2.json());
app.use(express2.urlencoded({ extended: false }));
app.use((req, res, next) => {
  const start = Date.now();
  const path5 = req.path;
  let capturedJsonResponse = void 0;
  const originalResJson = res.json;
  res.json = function(bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path5.startsWith("/api")) {
      let logLine = `${req.method} ${path5} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      log(logLine);
    }
  });
  next();
});
(async () => {
  const server = await registerRoutes(app);
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    res.status(status).json({ message });
    throw err;
  });
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }
  const port = 5e3;
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true
  }, () => {
    log(`serving on port ${port}`);
  });
})();
