import Header from "@/components/Header";
import Footer from "@/components/Footer";
import UserDashboard from "@/components/UserDashboard";
import PaymentSuccess from "@/components/PaymentSuccess";
import { useEffect, useState } from "react";

export default function Dashboard() {
  const [showPaymentSuccess, setShowPaymentSuccess] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    // Check URL parameters for payment success and tab selection
    const urlParams = new URLSearchParams(window.location.search);
    const paymentStatus = urlParams.get('payment');
    const stripeSessionId = urlParams.get('session_id');
    const tab = urlParams.get('tab');
    
    if (paymentStatus === 'success' && stripeSessionId) {
      setShowPaymentSuccess(true);
      setSessionId(stripeSessionId);
      
      // Clean up URL parameters but keep tab parameter if present
      const newUrl = tab ? `${window.location.pathname}?tab=${tab}` : window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    } else if (tab) {
      // If there's a tab parameter but no payment, pass it to UserDashboard
      // This will be handled by the UserDashboard component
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