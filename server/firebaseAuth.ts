import admin from 'firebase-admin';
import type { Request, Response, NextFunction } from 'express';
import { storage } from './storage';

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  });
}

declare global {
  namespace Express {
    interface Request {
      firebaseUser?: {
        uid: string;
        email?: string;
        name?: string;
        picture?: string;
      };
    }
  }
}

export interface AuthenticatedRequest extends Request {
  firebaseUser?: {
    uid: string;
    email?: string;
    name?: string;
    picture?: string;
  };
}

// Middleware to verify Firebase ID token
export const verifyFirebaseToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const idToken = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    
    req.firebaseUser = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      name: decodedToken.name,
      picture: decodedToken.picture,
    };

    next();
  } catch (error) {
    console.error('Error verifying Firebase token:', error);
    return res.status(401).json({ message: 'Unauthorized' });
  }
};

// Function to sync Firebase user with our database
export const syncUserWithDatabase = async (firebaseUser: {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}) => {
  try {
    // Check if user exists in our database
    let user = await storage.getUser(firebaseUser.uid);
    
    if (!user) {
      // Create new user in our database
      user = await storage.upsertUser({
        id: firebaseUser.uid,
        email: firebaseUser.email || null,
        firstName: firebaseUser.name?.split(' ')[0] || null,
        lastName: firebaseUser.name?.split(' ').slice(1).join(' ') || null,
        profileImageUrl: firebaseUser.picture || null,
        creditBalance: 0, // New users start with 0 credits
      });
    } else {
      // Update existing user with latest Firebase info
      user = await storage.upsertUser({
        id: firebaseUser.uid,
        email: firebaseUser.email || user.email,
        firstName: firebaseUser.name?.split(' ')[0] || user.firstName,
        lastName: firebaseUser.name?.split(' ').slice(1).join(' ') || user.lastName,
        profileImageUrl: firebaseUser.picture || user.profileImageUrl,
        creditBalance: user.creditBalance, // Preserve existing credit balance
      });
    }

    return user;
  } catch (error) {
    console.error('Error syncing user with database:', error);
    throw error;
  }
};