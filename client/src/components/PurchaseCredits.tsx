import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Coins, CreditCard, Check, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface CreditPackage {
  credits: number;
  price: number;
  formattedPrice: string;
  pricePerCredit: string;
}

export default function PurchaseCredits() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedPackage, setSelectedPackage] = useState<number | null>(null);

  // Get available credit packages
  const { data: packagesData, isLoading: packagesLoading } = useQuery<{ packages: CreditPackage[] }>({
    queryKey: ['/api/payment/packages'],
  });

  // Create checkout session mutation
  const createCheckoutMutation = useMutation({
    mutationFn: async (credits: number) => {
      const response = await apiRequest('POST', '/api/payment/create-checkout-session', { credits });
      return response.json();
    },
    onSuccess: (data) => {
      // Redirect to Stripe checkout
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast({
          title: "Error",
          description: "Failed to create checkout session",
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Payment Error",
        description: error.message || "Failed to start checkout process",
        variant: "destructive",
      });
    },
  });

  const handlePurchase = (credits: number) => {
    setSelectedPackage(credits);
    createCheckoutMutation.mutate(credits);
  };

  if (packagesLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Purchase Credits
          </CardTitle>
          <CardDescription>
            Buy credits to transcribe your videos
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="h-32 bg-muted rounded-lg"></div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const packages = packagesData?.packages || [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-5 w-5" />
          Purchase Credits
        </CardTitle>
        <CardDescription>
          Buy credits to transcribe your videos. Each credit = 1 minute of transcription.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {packages.map((pkg) => {
            const isPopular = pkg.credits === 25; // Mark 25 credits as popular
            const isProcessing = createCheckoutMutation.isPending && selectedPackage === pkg.credits;
            
            return (
              <Card key={pkg.credits} className={`relative ${isPopular ? 'ring-2 ring-primary' : ''}`}>
                {isPopular && (
                  <Badge className="absolute -top-2 left-1/2 -translate-x-1/2 bg-primary">
                    Most Popular
                  </Badge>
                )}
                <CardContent className="p-6 text-center">
                  <div className="flex items-center justify-center mb-4">
                    <Coins className="h-8 w-8 text-primary" />
                  </div>
                  
                  <h3 className="text-2xl font-bold mb-2">{pkg.credits} Credits</h3>
                  <p className="text-3xl font-bold text-primary mb-2">{pkg.formattedPrice}</p>
                  <p className="text-sm text-muted-foreground mb-4">{pkg.pricePerCredit} per credit</p>
                  
                  <div className="space-y-2 mb-4 text-sm text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Check className="h-4 w-4 text-green-500" />
                      <span>{pkg.credits} minutes of transcription</span>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <Check className="h-4 w-4 text-green-500" />
                      <span>SRT & VTT formats</span>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <Check className="h-4 w-4 text-green-500" />
                      <span>7-day storage</span>
                    </div>
                  </div>
                  
                  <Button 
                    onClick={() => handlePurchase(pkg.credits)}
                    disabled={isProcessing}
                    variant={isPopular ? "default" : "outline"}
                    className="w-full"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4 mr-2" />
                        Buy Now
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
        
        <div className="mt-6 p-4 bg-muted rounded-lg">
          <div className="flex items-start gap-3">
            <Coins className="h-5 w-5 text-primary mt-0.5" />
            <div className="text-sm">
              <p className="font-medium mb-1">How credits work:</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>• 1 credit = 1 minute of video/audio transcription</li>
                <li>• Credits are deducted based on actual audio duration</li>
                <li>• Unused credits never expire</li>
                <li>• All transcriptions include SRT and VTT formats</li>
                <li>• Secure payment processing via Stripe</li>
              </ul>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}