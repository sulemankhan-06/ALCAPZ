import { 
  users, transactions, creditUsage, transcriptions, adminUsers,
  type User, type UpsertUser, type Transcription, type InsertTranscription,
  type Transaction, type InsertTransaction, type CreditUsage, type InsertCreditUsage,
  type AdminUser
} from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  getUserByEmail(email: string): Promise<User | undefined>;
  updateUserCredits(userId: string, creditBalance: number): Promise<User>;
  
  // Transcription methods
  getTranscription(id: string): Promise<Transcription | undefined>;
  createTranscription(transcription: Partial<InsertTranscription>): Promise<Transcription>;
  updateTranscription(id: string, data: Partial<Transcription>): Promise<Transcription>;
  getUserTranscriptions(userId: string): Promise<Transcription[]>;
  deleteTranscription(id: string): Promise<void>;
  
  // Transaction methods
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  updateTransaction(id: string, data: Partial<Transaction>): Promise<Transaction>;
  updateTransactionStatus(id: string, status: string): Promise<Transaction>;
  getTransactionByPaymentId(paymentId: string): Promise<Transaction | undefined>;
  getUserTransactions(userId: string): Promise<Transaction[]>;
  
  // Credit usage methods
  createCreditUsage(usage: InsertCreditUsage): Promise<CreditUsage>;
  getUserCreditUsage(userId: string): Promise<CreditUsage[]>;
  
  // Admin methods
  createAdminUser(email: string): Promise<AdminUser>;
  isAdminUser(email: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  // User operations (mandatory for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async updateUserCredits(userId: string, creditBalance: number): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ creditBalance, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async updateUser(id: string, data: Partial<User>): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    
    if (!user) {
      throw new Error(`User with ID ${id} not found`);
    }
    
    return user;
  }

  // Transcription methods
  async getTranscription(id: string): Promise<Transcription | undefined> {
    const [transcription] = await db.select().from(transcriptions).where(eq(transcriptions.id, id));
    return transcription || undefined;
  }

  async createTranscription(data: Partial<InsertTranscription>): Promise<Transcription> {
    const [transcription] = await db
      .insert(transcriptions)
      .values({
        userId: data.userId || null,
        sourceUrl: data.sourceUrl || '',
        title: data.title || 'Untitled Transcription',
        estimatedDuration: data.estimatedDuration || null,
        status: 'processing',
        progress: 0,
      })
      .returning();
    return transcription;
  }

  async updateTranscription(id: string, data: Partial<Transcription>): Promise<Transcription> {
    const [transcription] = await db
      .update(transcriptions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(transcriptions.id, id))
      .returning();
    
    if (!transcription) {
      throw new Error(`Transcription with ID ${id} not found`);
    }
    
    return transcription;
  }

  async getUserTranscriptions(userId: string): Promise<Transcription[]> {
    return await db.select().from(transcriptions)
      .where(eq(transcriptions.userId, userId))
      .orderBy(desc(transcriptions.createdAt));
  }

  // Transaction methods
  async createTransaction(transaction: InsertTransaction): Promise<Transaction> {
    const [newTransaction] = await db
      .insert(transactions)
      .values(transaction)
      .returning();
    return newTransaction;
  }

  async updateTransaction(id: string, data: Partial<Transaction>): Promise<Transaction> {
    const [transaction] = await db
      .update(transactions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(transactions.id, id))
      .returning();
    
    if (!transaction) {
      throw new Error(`Transaction with ID ${id} not found`);
    }
    
    return transaction;
  }

  async updateTransactionStatus(id: string, status: string): Promise<Transaction> {
    const [transaction] = await db
      .update(transactions)
      .set({ status, updatedAt: new Date() })
      .where(eq(transactions.id, id))
      .returning();
    
    if (!transaction) {
      throw new Error(`Transaction with ID ${id} not found`);
    }
    
    return transaction;
  }

  async getTransactionByPaymentId(paymentId: string): Promise<Transaction | undefined> {
    const [transaction] = await db.select().from(transactions)
      .where(eq(transactions.paymentId, paymentId));
    return transaction || undefined;
  }

  async getUserTransactions(userId: string): Promise<Transaction[]> {
    return await db.select().from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.createdAt));
  }

  // Credit usage methods
  async createCreditUsage(usage: InsertCreditUsage): Promise<CreditUsage> {
    const [newUsage] = await db
      .insert(creditUsage)
      .values(usage)
      .returning();
    return newUsage;
  }

  async getUserCreditUsage(userId: string): Promise<CreditUsage[]> {
    return await db.select().from(creditUsage)
      .where(eq(creditUsage.userId, userId))
      .orderBy(desc(creditUsage.createdAt));
  }

  // Admin methods
  async createAdminUser(email: string): Promise<AdminUser> {
    const [admin] = await db
      .insert(adminUsers)
      .values({ email })
      .returning();
    return admin;
  }

  async isAdminUser(email: string): Promise<boolean> {
    const [admin] = await db.select().from(adminUsers).where(eq(adminUsers.email, email));
    return !!admin;
  }

  // Delete transcription method
  async deleteTranscription(id: string): Promise<void> {
    await db.delete(transcriptions).where(eq(transcriptions.id, id));
  }
}

export const storage = new DatabaseStorage();
