import { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { onAuthStateChange, logOut } from "@/lib/firebase";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { User as AppUser } from "@shared/schema";

export function useAuth() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  // Get user data from our database once Firebase user is authenticated
  const { data: appUser, refetch } = useQuery({
    queryKey: ["/api/auth/user", firebaseUser?.uid],
    queryFn: async () => {
      if (!firebaseUser) return null;
      
      // Get or create user in our database
      const idToken = await firebaseUser.getIdToken();
      const response = await fetch("/api/auth/sync-user", {
        method: "POST",
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        }
      });
      return await response.json();
    },
    enabled: !!firebaseUser,
    retry: false,
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChange((user) => {
      setFirebaseUser(user);
      setIsLoading(false);
      if (user) {
        refetch(); // Fetch app user data when Firebase user changes
      }
    });

    return () => unsubscribe();
  }, [refetch]);

  // Helper function to handle successful login redirect
  const handleSuccessfulLogin = () => {
    // Redirect to transcription page instead of landing
    window.location.href = '/';
  };

  // Helper function to get auth token for API requests
  const getAuthToken = async () => {
    if (!firebaseUser) return null;
    return await firebaseUser.getIdToken();
  };

  // Logout function
  const logout = async () => {
    try {
      await logOut();
      window.location.href = '/';
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  // Function to refresh user data (for real-time credit updates)
  const refreshUserData = async () => {
    if (firebaseUser) {
      // Invalidate and refetch user data
      await queryClient.invalidateQueries({ 
        queryKey: ["/api/auth/user", firebaseUser.uid] 
      });
    }
  };

  return {
    firebaseUser,
    user: appUser as AppUser,
    isLoading,
    isAuthenticated: !!firebaseUser,
    handleSuccessfulLogin,
    getAuthToken,
    logout,
    refreshUserData,
  };
}