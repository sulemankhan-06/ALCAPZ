import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { 
  User, 
  Settings, 
  CreditCard, 
  FileText, 
  LogOut,
  Mail,
  Calendar,
  Coins,
  BarChart3
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";
import CreditBalance from "./CreditBalance";
import TranscriptionHistory from "./TranscriptionHistory";
import TransactionHistory from "./TransactionHistory";
import PurchaseCredits from "./PurchaseCredits";
import UsageAnalytics from "./UsageAnalytics";

export default function UserDashboard() {
  const { user, firebaseUser, logout, isLoading } = useAuth();
  
  // Check for tab parameter in URL to pre-select tab
  const getInitialTab = () => {
    const urlParams = new URLSearchParams(window.location.search);
    const tab = urlParams.get('tab');
    const validTabs = ['overview', 'transcriptions', 'purchase', 'billing', 'analytics', 'settings'];
    return validTabs.includes(tab || '') ? tab! : 'overview';
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <Card>
          <CardContent className="flex items-center justify-center h-32">
            <div className="text-center">
              <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
              <p className="text-muted-foreground">Loading dashboard...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <Card>
          <CardContent className="flex items-center justify-center h-32">
            <div className="text-center">
              <p className="text-muted-foreground">Unable to load user data. Please sign in again.</p>
              <Button onClick={() => window.location.href = '/signin'} className="mt-4">
                Sign In
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const displayName = user.firstName && user.lastName 
    ? `${user.firstName} ${user.lastName}`
    : firebaseUser?.displayName || user.email?.split('@')[0] || 'User';
    
  const initials = displayName 
    ? displayName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()
    : user.email?.[0]?.toUpperCase() || 'U';

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* User Profile Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Avatar className="h-16 w-16">
                <AvatarImage src={user.profileImageUrl || firebaseUser?.photoURL || undefined} />
                <AvatarFallback className="text-lg">{initials}</AvatarFallback>
              </Avatar>
              
              <div className="space-y-1">
                <h2 className="text-2xl font-bold">
                  {displayName}
                </h2>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-4 w-4" />
                  <span>{user.email}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  <span>Member since {user.createdAt ? format(new Date(user.createdAt), 'MMMM yyyy') : 'Recently'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline">
                <User className="h-3 w-3 mr-1" />
                Pro User
              </Badge>
              <Button variant="outline" onClick={logout}>
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Dashboard Tabs */}
      <Tabs defaultValue={getInitialTab()} className="space-y-6">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="transcriptions" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Transcriptions
          </TabsTrigger>
          <TabsTrigger value="purchase" className="flex items-center gap-2">
            <Coins className="h-4 w-4" />
            Buy Credits
          </TabsTrigger>
          <TabsTrigger value="billing" className="flex items-center gap-2">
            <CreditCard className="h-4 w-4" />
            Billing
          </TabsTrigger>
          <TabsTrigger value="analytics" className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            Analytics
          </TabsTrigger>
          <TabsTrigger value="settings" className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            Settings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <CreditBalance />
            
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>
                  Get started with your transcription workflow
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button 
                  className="w-full justify-start" 
                  variant="outline"
                  onClick={() => window.location.href = '/'}
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Upload New Video
                </Button>
                <Button 
                  className="w-full justify-start" 
                  variant="outline"
                  onClick={() => {
                    const purchaseTab = document.querySelector('[value="purchase"]') as HTMLElement;
                    purchaseTab?.click();
                  }}
                >
                  <CreditCard className="h-4 w-4 mr-2" />
                  Purchase Credits
                </Button>
                <Button 
                  className="w-full justify-start" 
                  variant="outline"
                  onClick={() => {
                    const settingsTab = document.querySelector('[value="settings"]') as HTMLElement;
                    settingsTab?.click();
                  }}
                >
                  <Settings className="h-4 w-4 mr-2" />
                  Account Settings
                </Button>
              </CardContent>
            </Card>
          </div>

          <TranscriptionHistory />
        </TabsContent>

        <TabsContent value="transcriptions" className="space-y-6">
          <TranscriptionHistory />
        </TabsContent>

        <TabsContent value="purchase" className="space-y-6">
          <PurchaseCredits />
        </TabsContent>

        <TabsContent value="billing" className="space-y-6">
          <TransactionHistory />
        </TabsContent>

        <TabsContent value="analytics" className="space-y-6">
          <UsageAnalytics />
        </TabsContent>

        <TabsContent value="settings" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Account Settings</CardTitle>
              <CardDescription>
                Manage your account preferences and data
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div>
                  <h4 className="font-medium mb-2">Data & Privacy</h4>
                  <div className="space-y-2">
                    <Button variant="outline" className="justify-start">
                      Download My Data
                    </Button>
                    <Button variant="destructive" className="justify-start">
                      Delete Account
                    </Button>
                  </div>
                </div>

                <Separator />

                <div>
                  <h4 className="font-medium mb-2">Notifications</h4>
                  <p className="text-sm text-muted-foreground">
                    Email notifications for transcription completion and low credits
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}