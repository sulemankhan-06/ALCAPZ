import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { 
  CreditCard, 
  DollarSign, 
  Calendar,
  Check,
  Clock,
  X
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/hooks/useAuth";

interface Transaction {
  id: string;
  amount: string;
  creditsPurchased: number;
  paymentMethod: string;
  paymentId: string;
  status: "pending" | "completed" | "failed";
  createdAt: string;
  updatedAt: string;
}

export default function TransactionHistory() {
  const { user } = useAuth();

  const { data: transactions = [], isLoading } = useQuery<Transaction[]>({
    queryKey: ['/api/user/transactions'],
    enabled: !!user,
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <Check className="h-3 w-3 text-green-500" />;
      case "pending":
        return <Clock className="h-3 w-3 text-yellow-500" />;
      case "failed":
        return <X className="h-3 w-3 text-red-500" />;
      default:
        return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "default";
      case "pending":
        return "secondary";
      case "failed":
        return "destructive";
      default:
        return "outline";
    }
  };

  const getPaymentMethodIcon = (method: string) => {
    switch (method.toLowerCase()) {
      case "stripe":
        return "💳";
      case "paypal":
        return "🅿️";
      default:
        return "💰";
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Transaction History
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="h-4 bg-muted rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-muted rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const totalSpent = transactions
    .filter(t => t.status === "completed")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const totalCredits = transactions
    .filter(t => t.status === "completed")
    .reduce((sum, t) => sum + t.creditsPurchased, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Transaction History
          </div>
          <Badge variant="outline">
            {transactions.length} transactions
          </Badge>
        </CardTitle>
        <CardDescription>
          Your payment and credit purchase history
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary Stats */}
        {totalSpent > 0 && (
          <div className="grid grid-cols-2 gap-4 p-4 bg-muted/30 rounded-lg">
            <div className="text-center">
              <div className="flex items-center justify-center gap-1 text-sm text-muted-foreground mb-1">
                <DollarSign className="h-3 w-3" />
                Total Spent
              </div>
              <div className="font-semibold">${totalSpent.toFixed(2)}</div>
            </div>
            <div className="text-center">
              <div className="flex items-center justify-center gap-1 text-sm text-muted-foreground mb-1">
                <CreditCard className="h-3 w-3" />
                Credits Purchased
              </div>
              <div className="font-semibold text-primary">{totalCredits}</div>
            </div>
          </div>
        )}

        <ScrollArea className="h-[300px]">
          {transactions.length === 0 ? (
            <div className="text-center py-8">
              <CreditCard className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No transactions yet</p>
              <p className="text-sm text-muted-foreground">
                Your credit purchases will appear here
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {transactions.map((transaction) => (
                <div key={transaction.id} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          ${parseFloat(transaction.amount).toFixed(2)}
                        </span>
                        <span className="text-muted-foreground">→</span>
                        <span className="text-primary font-medium">
                          {transaction.creditsPurchased} credits
                        </span>
                        <Badge variant={getStatusColor(transaction.status)}>
                          {getStatusIcon(transaction.status)}
                          <span className="ml-1">{transaction.status}</span>
                        </Badge>
                      </div>
                      
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {format(new Date(transaction.createdAt), 'MMM d, yyyy HH:mm')}
                        </div>
                        
                        <div className="flex items-center gap-1">
                          <span>{getPaymentMethodIcon(transaction.paymentMethod)}</span>
                          <span className="capitalize">{transaction.paymentMethod}</span>
                        </div>
                        
                        <div className="text-xs opacity-60">
                          ID: {transaction.paymentId.substring(0, 8)}...
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <Separator />
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}