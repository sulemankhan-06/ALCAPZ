import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Play, Upload, Download, CheckCircle } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 text-white">
      {/* Navigation */}
      <nav className="flex items-center justify-between p-6 max-w-7xl mx-auto">
        <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
          Captionize AI
        </div>
        <Button 
          onClick={() => window.location.href = '/api/login'}
          className="bg-blue-600 hover:bg-blue-700"
        >
          Sign In
        </Button>
      </nav>

      {/* Hero Section */}
      <div className="max-w-7xl mx-auto px-6 py-20">
        <div className="text-center mb-16">
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            AI-Powered Video
            <span className="bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent block">
              Transcription
            </span>
          </h1>
          <p className="text-xl text-gray-300 max-w-3xl mx-auto mb-8">
            Transform your videos into accurate, accessible transcripts and captions. 
            Support for YouTube, Vimeo, and direct file uploads with professional-grade AI transcription.
          </p>
          <Button 
            onClick={() => window.location.href = '/api/login'}
            size="lg"
            className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-lg px-8 py-3"
          >
            Get Started Free
          </Button>
        </div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-3 gap-8 mb-20">
          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center mb-4">
                <Play className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-3 text-white">URL Support</h3>
              <p className="text-gray-300">
                Paste any YouTube or Vimeo URL and get instant transcriptions. 
                No downloads required.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-purple-600 rounded-lg flex items-center justify-center mb-4">
                <Upload className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-3 text-white">File Upload</h3>
              <p className="text-gray-300">
                Upload audio or video files directly. Support for all major formats 
                up to 5GB.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-gray-800 border-gray-700">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-green-600 rounded-lg flex items-center justify-center mb-4">
                <Download className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-xl font-semibold mb-3 text-white">Multiple Formats</h3>
              <p className="text-gray-300">
                Download transcripts in SRT, VTT, or JSON formats. 
                Perfect for any platform.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Pricing Section */}
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold mb-4">Simple, Credit-Based Pricing</h2>
          <p className="text-gray-300 mb-8">Pay only for what you use. No subscriptions, no hidden fees.</p>
          
          <div className="bg-gray-800 rounded-lg p-8 max-w-md mx-auto border border-gray-700">
            <div className="text-4xl font-bold mb-2">$0.99</div>
            <div className="text-gray-300 mb-4">per credit = 1 minute of transcription</div>
            <ul className="text-left space-y-2 mb-6">
              <li className="flex items-center">
                <CheckCircle className="w-4 h-4 text-green-500 mr-2" />
                <span className="text-sm">High accuracy AI transcription</span>
              </li>
              <li className="flex items-center">
                <CheckCircle className="w-4 h-4 text-green-500 mr-2" />
                <span className="text-sm">Multiple output formats</span>
              </li>
              <li className="flex items-center">
                <CheckCircle className="w-4 h-4 text-green-500 mr-2" />
                <span className="text-sm">7-day data retention</span>
              </li>
            </ul>
            <Button 
              onClick={() => window.location.href = '/api/login'}
              className="w-full bg-blue-600 hover:bg-blue-700"
            >
              Start Transcribing
            </Button>
          </div>
        </div>

        {/* CTA Section */}
        <div className="text-center">
          <h2 className="text-3xl font-bold mb-4">Ready to get started?</h2>
          <p className="text-gray-300 mb-6">
            Join thousands of content creators who trust Captionize AI for their transcription needs.
          </p>
          <Button 
            onClick={() => window.location.href = '/api/login'}
            size="lg"
            className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
          >
            Sign In to Continue
          </Button>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-gray-700 py-8">
        <div className="max-w-7xl mx-auto px-6 text-center text-gray-400">
          <p>&copy; 2025 Captionize AI. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}