import { useEffect } from 'react';
import { getRedirectResult, GoogleAuthProvider } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';

export default function FirebaseRedirectHandler() {
  const { toast } = useToast();

  useEffect(() => {
    // Handle redirect result when user returns from Google sign-in
    const handleRedirectResult = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result) {
          // User successfully signed in
          const credential = GoogleAuthProvider.credentialFromResult(result);
          const user = result.user;
          
          toast({
            title: "Welcome!",
            description: `Successfully signed in as ${user.displayName || user.email}`,
          });
        }
      } catch (error: any) {
        console.error('Error handling redirect result:', error);
        toast({
          title: "Sign-in Error",
          description: error.message || "Failed to sign in",
          variant: "destructive",
        });
      }
    };

    handleRedirectResult();
  }, [toast]);

  return null; // This component doesn't render anything
}