import React, { useState } from "react";
import { TranscriptionState } from "@/pages/Home";
import { formatDuration, formatTimestamp } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import VideoPlayer from "./VideoPlayer";

interface ResultsProps {
  transcription: TranscriptionState;
  onRetry: () => void;
}

export default function Results({ transcription, onRetry }: ResultsProps) {
  const [isLoadingCaptions, setIsLoadingCaptions] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const { toast } = useToast();
  
  const downloadSrt = () => {
    if (!transcription.srtContent) return;
    
    const blob = new Blob([transcription.srtContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${transcription.title || 'captions'}.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  
  const downloadVtt = () => {
    if (!transcription.vttContent) return;
    
    const blob = new Blob([transcription.vttContent], { type: 'text/vtt' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${transcription.title || 'captions'}.vtt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  
  const generateBurnedCaptions = async () => {
    if (!transcription.id) return;
    
    setIsLoadingCaptions(true);
    
    try {
      // Check if the video URL already exists
      if (transcription.videoUrl) {
        setShowVideo(true);
        setIsLoadingCaptions(false);
        return;
      }
      
      // Call the API to generate the video with burned-in captions
      const response = await apiRequest("GET", `/api/video/${transcription.id}/captions`);
      const data = await response.json();
      
      if (data.videoUrl) {
        // Update the transcription object with the video URL
        transcription.videoUrl = data.videoUrl;
        setShowVideo(true);
        
        toast({
          title: "Success",
          description: "Video with captions is ready to play",
        });
      } else {
        throw new Error(data.message || "Failed to generate video with captions");
      }
    } catch (error) {
      console.error("Error generating video with captions:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate video with captions",
      });
    } finally {
      setIsLoadingCaptions(false);
    }
  };
  
  // Check if the video was uploaded locally
  const isLocallyUploaded = transcription.sourceUrl?.startsWith('file://') || false;

  return (
    <div className="bg-background rounded-lg border border-gray-800 p-5">
      {/* Processing State */}
      {transcription.status === "processing" && (
        <div className="flex flex-col items-center justify-center py-10">
          <div className="relative w-20 h-20 mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-gray-800"></div>
            <div className="absolute inset-0 rounded-full border-4 border-t-primary border-r-purple-500 border-b-transparent border-l-transparent animate-spin"></div>
            <div className="absolute inset-4 rounded-full bg-card flex items-center justify-center">
              <span className="text-2xl font-display font-bold text-white">{transcription.progress}%</span>
            </div>
          </div>
          <h3 className="text-xl font-display font-medium text-white mb-2">Processing Your Video</h3>
          <p className="text-muted-foreground text-center max-w-md">
            We're extracting audio and generating accurate captions. 
            This usually takes about 2-3 minutes depending on video length.
          </p>
          
          <div className="w-full max-w-md mt-6">
            <div className="flex justify-between text-xs text-muted-foreground mb-1">
              <span>
                {transcription.progress < 40 && "Extracting audio..."}
                {transcription.progress >= 40 && transcription.progress < 80 && "Processing audio..."}
                {transcription.progress >= 80 && "Generating captions..."}
              </span>
              <span>
                {transcription.progress < 40 && "Step 1/3"}
                {transcription.progress >= 40 && transcription.progress < 80 && "Step 2/3"}
                {transcription.progress >= 80 && "Step 3/3"}
              </span>
            </div>
            <div className="h-2 w-full bg-card rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-primary to-purple-500 rounded-full"
                style={{ width: `${transcription.progress}%` }}
              ></div>
            </div>
          </div>
        </div>
      )}
      
      {/* Initial State */}
      {transcription.status === "idle" && (
        <div className="flex flex-col items-center justify-center py-12">
          <div className="w-20 h-20 mb-6 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
            </svg>
          </div>
          <h3 className="text-xl font-display font-medium text-white mb-2">No Captions Generated Yet</h3>
          <p className="text-muted-foreground text-center max-w-md">
            Enter a video URL above and click "Generate Captions" to start the process.
            Your captions will appear here.
          </p>
        </div>
      )}
      
      {/* Completed State */}
      {transcription.status === "completed" && transcription.captions && (
        <div>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 pb-4 border-b border-gray-700">
            <div>
              <div className="flex items-center">
                <h3 className="text-lg font-display font-medium text-white mr-3">Preview Captions</h3>
                {transcription.duration && (
                  <span className="text-xs bg-primary/20 text-primary px-2 py-1 rounded-md">
                    {formatDuration(transcription.duration)}
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">Generated from: <span className="text-gray-300">{transcription.sourceUrl}</span></p>
            </div>
            
            <div className="flex flex-wrap mt-3 md:mt-0 gap-3">
              <button 
                className="bg-card hover:bg-gray-700 text-gray-300 py-2 px-4 rounded-lg text-sm transition-colors flex items-center gap-2"
                onClick={onRetry}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
                </svg>
                New Transcription
              </button>
              
              <button 
                className="bg-gradient-to-r from-primary to-purple-500 hover:from-blue-600 hover:to-purple-600 text-white py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center gap-2"
                onClick={downloadSrt}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download SRT
              </button>
              
              {transcription.vttContent && (
                <button 
                  className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center gap-2"
                  onClick={downloadVtt}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download VTT
                </button>
              )}
              
              {/* Burned in Captions button - Only for locally uploaded videos */}
              {isLocallyUploaded && (
                <button 
                  className="bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center gap-2"
                  onClick={generateBurnedCaptions}
                  disabled={isLoadingCaptions}
                >
                  {isLoadingCaptions ? (
                    <>
                      <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Processing...
                    </>
                  ) : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Burned in Captions
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          
          {/* Video player */}
          {showVideo && transcription.videoUrl && (
            <div className="mb-6">
              <h3 className="text-lg font-display font-medium text-white mb-3">Video with Captions</h3>
              <VideoPlayer src={transcription.videoUrl} title={transcription.title} />
            </div>
          )}
          
          {/* Captions preview */}
          <div className={`${showVideo ? 'mt-6' : 'mt-4'} max-h-96 overflow-y-auto pr-2 custom-scrollbar`}>
            <div className="flex flex-col space-y-6 font-mono">
              {transcription.captions.map((caption) => (
                <div key={caption.id} className="flex flex-col bg-card/40 p-4 rounded-md border border-gray-800">
                  <span className="text-white mb-1">{caption.id}</span>
                  <span className="text-primary text-sm mb-3">
                    {caption.start} --&gt; {caption.end}
                  </span>
                  <p className="text-gray-300">{caption.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      
      {/* Error State */}
      {transcription.status === "failed" && (
        <div className="flex flex-col items-center justify-center py-10">
          <div className="w-20 h-20 mb-6 flex items-center justify-center rounded-full bg-red-500/10">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-xl font-display font-medium text-white mb-2">Processing Error</h3>
          <p className="text-muted-foreground text-center max-w-md">
            {transcription.error || "We couldn't process this video URL. This might be due to an invalid URL or the video might be private or restricted."}
          </p>
          <button 
            className="mt-6 bg-card hover:bg-gray-700 text-gray-300 py-2 px-4 rounded-lg text-sm transition-colors flex items-center gap-2"
            onClick={onRetry}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd" />
            </svg>
            Try Again
          </button>
        </div>
      )}
    </div>
  );
}
