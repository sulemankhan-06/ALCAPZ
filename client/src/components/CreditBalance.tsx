import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Coins, Plus, TrendingUp } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

interface User {
  id: string;
  email: string;
  creditBalance: number;
  firstName?: string;
  lastName?: string;
}

export default function CreditBalance() {
  const { user } = useAuth();

  const { data: userData, isLoading, error } = useQuery<User>({
    queryKey: ['/api/auth/sync-user'],
    enabled: !!user,
    refetchInterval: 30000, // Refresh every 30 seconds
    retry: 2,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-5 w-5" />
            Credit Balance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse">
            <div className="h-8 bg-muted rounded w-24 mb-2"></div>
            <div className="h-4 bg-muted rounded w-32"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-5 w-5" />
            Credit Balance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Unable to load credit balance</p>
        </CardContent>
      </Card>
    );
  }

  const credits = userData?.creditBalance || 0;
  const minutesAvailable = credits; // 1 credit = 1 minute

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-primary" />
            Credit Balance
          </div>
          <Badge variant={credits > 0 ? "default" : "destructive"}>
            {credits > 0 ? "Active" : "Empty"}
          </Badge>
        </CardTitle>
        <CardDescription>
          1 credit = 1 minute of transcription
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-primary">{credits}</span>
          <span className="text-muted-foreground">credits</span>
        </div>
        
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <TrendingUp className="h-4 w-4" />
          <span>≈ {minutesAvailable} minutes of transcription</span>
        </div>

        {credits === 0 && (
          <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
            <p className="text-sm text-destructive font-medium mb-2">
              No credits available
            </p>
            <p className="text-xs text-muted-foreground">
              Purchase credits to start transcribing your videos
            </p>
          </div>
        )}

        <Button 
          className="w-full" 
          onClick={() => {
            // TODO: Open credit purchase modal/page
            console.log('Open credit purchase interface');
          }}
        >
          <Plus className="h-4 w-4 mr-2" />
          Purchase Credits
        </Button>
      </CardContent>
    </Card>
  );
}