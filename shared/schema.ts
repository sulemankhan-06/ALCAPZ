import { sql } from 'drizzle-orm';
import { pgTable, text, serial, integer, boolean, timestamp, jsonb, decimal, index, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table (mandatory for Replit Auth)
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// Enhanced users table for Replit Auth integration
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`), // Replit user ID (string)
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  creditBalance: integer("credit_balance").default(0).notNull(), // Credits available
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Credit transactions table
export const transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(), // Dollar amount: $9.90, $49.50, etc.
  creditsPurchased: integer("credits_purchased").notNull(), // Number of credits purchased
  paymentMethod: varchar("payment_method").notNull(), // 'stripe' or 'paypal'
  paymentId: varchar("payment_id").notNull(), // External payment ID
  status: varchar("status").notNull().default("pending"), // 'pending', 'completed', 'failed'
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Credit usage tracking table
export const creditUsage = pgTable("credit_usage", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  transcriptionId: varchar("transcription_id").notNull().references(() => transcriptions.id, { onDelete: 'cascade' }),
  creditsUsed: integer("credits_used").notNull(), // Number of credits deducted
  minutesTranscribed: decimal("minutes_transcribed", { precision: 8, scale: 2 }).notNull(), // Actual duration transcribed
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Admin users table
export const adminUsers = pgTable("admin_users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// User schema types for Replit Auth
export const upsertUserSchema = createInsertSchema(users).pick({
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  profileImageUrl: true,
  creditBalance: true,
});

export type UpsertUser = z.infer<typeof upsertUserSchema>;
export type User = typeof users.$inferSelect;

// Enhanced transcriptions table with user association
export const transcriptions = pgTable("transcriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: 'cascade' }), // NULL for anonymous users (backward compatibility)
  sourceUrl: text("source_url").notNull(),
  title: text("title"),
  duration: integer("duration"), // Duration in seconds
  estimatedDuration: integer("estimated_duration"), // Pre-processing estimate
  status: text("status").notNull().default("processing"), // idle, processing, completed, failed
  progress: integer("progress").default(0),
  progressMessage: text("progress_message"),
  srtContent: text("srt_content"),
  vttContent: text("vtt_content"),
  captions: jsonb("captions"),
  error: text("error"),
  creditsUsed: integer("credits_used"), // Credits deducted for this transcription
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").default(sql`NOW() + INTERVAL '7 days'`).notNull(), // Auto-delete after 7 days
  metadata: jsonb("metadata"),
  videoUrl: text("video_url"),
});

// Transaction schema types
export const insertTransactionSchema = createInsertSchema(transactions).pick({
  userId: true,
  amount: true,
  creditsPurchased: true,
  paymentMethod: true,
  paymentId: true,
  status: true,
});

export const insertCreditUsageSchema = createInsertSchema(creditUsage).pick({
  userId: true,
  transcriptionId: true,
  creditsUsed: true,
  minutesTranscribed: true,
});

export const insertTranscriptionSchema = createInsertSchema(transcriptions).pick({
  userId: true,
  sourceUrl: true,
  title: true,
  estimatedDuration: true,
});

// Types
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type Transaction = typeof transactions.$inferSelect;

export type InsertCreditUsage = z.infer<typeof insertCreditUsageSchema>;
export type CreditUsage = typeof creditUsage.$inferSelect;

export type InsertTranscription = z.infer<typeof insertTranscriptionSchema>;
export type Transcription = typeof transcriptions.$inferSelect;

export type AdminUser = typeof adminUsers.$inferSelect;

// Schema for URL validation
export const urlSchema = z.object({
  url: z.string().url("Please enter a valid URL")
});

export type UrlRequest = z.infer<typeof urlSchema>;

// Schema for transcription results
export const transcriptionResultSchema = z.object({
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

export type TranscriptionResult = z.infer<typeof transcriptionResultSchema>;
