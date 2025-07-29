import Header from "@/components/Header";
import Footer from "@/components/Footer";
import UserDashboard from "@/components/UserDashboard";

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <UserDashboard />
      </main>
      <Footer />
    </div>
  );
}