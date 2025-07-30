import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle, Loader2, AlertCircle, Coins } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface PaymentSuccessProps {
  sessionId: string;
  onComplete: () => void;
}

export default function PaymentSuccess({ sessionId, onComplete }: PaymentSuccessProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [creditsAdded, setCreditsAdded] = useState<number>(0);
  const [message, setMessage] = useState<string>('');

  // Verify payment mutation
  const verifyPaymentMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const response = await apiRequest('POST', '/api/payment/verify-session', { sessionId });
      return response.json();
    },
    onSuccess: (data) => {
      setStatus('success');
      setCreditsAdded(data.creditsAdded);
      setMessage(data.message);
      
      // Invalidate and refetch user data to update credit balance
      queryClient.invalidateQueries({ queryKey: ['/api/auth/sync-user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/user/transactions'] });
      
      toast({
        title: "Payment Successful!",
        description: `${data.creditsAdded} credits added to your account`,
      });
    },
    onError: (error: any) => {
      setStatus('error');
      setMessage(error.message || 'Failed to verify payment');
      
      toast({
        title: "Payment Verification Failed",
        description: error.message || 'Please contact support if your payment was processed',
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (sessionId) {
      verifyPaymentMutation.mutate(sessionId);
    }
  }, [sessionId]);

  if (status === 'verifying') {
    return (
      <Card className="max-w-md mx-auto">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mb-4">
            <Loader2 className="h-6 w-6 text-blue-600 animate-spin" />
          </div>
          <CardTitle>Verifying Payment</CardTitle>
          <CardDescription>
            Please wait while we confirm your purchase...
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center text-sm text-muted-foreground">
            This may take a few moments
          </div>
        </CardContent>
      </Card>
    );
  }

  if (status === 'error') {
    return (
      <Card className="max-w-md mx-auto">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
            <AlertCircle className="h-6 w-6 text-red-600" />
          </div>
          <CardTitle>Payment Verification Failed</CardTitle>
          <CardDescription>
            There was an issue verifying your payment
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
          
          <div className="text-sm text-muted-foreground text-center">
            If your payment was processed but credits weren't added, please contact support with this session ID: 
            <br />
            <code className="text-xs bg-muted p-1 rounded mt-1 inline-block">{sessionId}</code>
          </div>
          
          <Button onClick={onComplete} className="w-full">
            Return to Dashboard
          </Button>
        </CardContent>
      </Card>
    );
  }

  // Success state
  return (
    <Card className="max-w-md mx-auto">
      <CardHeader className="text-center">
        <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-4">
          <CheckCircle className="h-6 w-6 text-green-600" />
        </div>
        <CardTitle>Payment Successful!</CardTitle>
        <CardDescription>
          Your credits have been added to your account
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <Coins className="h-4 w-4" />
          <AlertDescription>
            <strong>{creditsAdded} credits</strong> have been added to your account.
            You can now transcribe up to {creditsAdded} minutes of video content.
          </AlertDescription>
        </Alert>
        
        <div className="text-sm text-muted-foreground text-center">
          {message}
        </div>
        
        <div className="space-y-2">
          <Button onClick={onComplete} className="w-full">
            Go to Dashboard
          </Button>
          <Button variant="outline" className="w-full" onClick={() => window.location.href = '/'}>
            Start Transcribing
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}