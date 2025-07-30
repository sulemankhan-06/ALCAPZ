import Header from "@/components/Header";
import Footer from "@/components/Footer";
import UserDashboard from "@/components/UserDashboard";
import PaymentSuccess from "@/components/PaymentSuccess";
import { useEffect, useState } from "react";

export default function Dashboard() {
  const [showPaymentSuccess, setShowPaymentSuccess] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    // Check URL parameters for payment success
    const urlParams = new URLSearchParams(window.location.search);
    const paymentStatus = urlParams.get('payment');
    const stripeSessionId = urlParams.get('session_id');
    
    if (paymentStatus === 'success' && stripeSessionId) {
      setShowPaymentSuccess(true);
      setSessionId(stripeSessionId);
      
      // Clean up URL parameters
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const handlePaymentComplete = () => {
    setShowPaymentSuccess(false);
    setSessionId(null);
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        {showPaymentSuccess && sessionId ? (
          <div className="container mx-auto p-6">
            <PaymentSuccess sessionId={sessionId} onComplete={handlePaymentComplete} />
          </div>
        ) : (
          <UserDashboard />
        )}
      </main>
      <Footer />
    </div>
  );
}