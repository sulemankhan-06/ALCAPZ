import Header from "@/components/Header";
import Footer from "@/components/Footer";
import URLInput from "@/components/URLInput";
import FileUploader from "@/components/FileUploader";
import BatchUploader from "@/components/BatchUploader";
import ProcessingSteps from "@/components/ProcessingSteps";
import Results from "@/components/Results";
import Pricing from "@/components/Pricing";
import { useState } from "react";
import { apiRequest } from "@/lib/queryClient";
import { getAuth } from "firebase/auth";
import { useAuth } from "@/hooks/useAuth";
import { formatDuration, formatFilename } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";

export type TranscriptionState = {
  id?: string;
  status: "idle" | "processing" | "completed" | "failed";
  sourceUrl?: string;
  progress: number;
  captions?: Array<{
    id: number;
    start: string;
    end: string;
    text: string;
  }>;
  error?: string;
  title?: string;
  duration?: number;
  srtContent?: string;
  vttContent?: string;
  videoUrl?: string; // URL to access the uploaded video
};

// Define a type for multiple transcriptions
export type MultipleTranscriptionsState = {
  transcriptions: TranscriptionState[];
  activeIndex: number;
};

// Helper function to determine if a status is "processing" (not idle)
function isActiveProcessing(status: "idle" | "processing" | "completed" | "failed"): boolean {
  return status === "processing";
}

export default function Home() {
  const { toast } = useToast();
  const { refreshUserData } = useAuth();
  
  // Single transcription state for URL submissions (maintains backward compatibility)
  const [transcription, setTranscription] = useState<TranscriptionState>({
    status: "idle",
    progress: 0,
  });
  
  // New state for multiple transcriptions from file uploads
  const [multipleTranscriptions, setMultipleTranscriptions] = useState<MultipleTranscriptionsState>({
    transcriptions: [],
    activeIndex: 0
  });
  
  // Track if we're displaying multiple transcriptions view
  const [showMultipleView, setShowMultipleView] = useState(false);
  
  // Function to change which transcription is active
  const handleSelectTranscription = (index: number) => {
    if (index >= 0 && index < multipleTranscriptions.transcriptions.length) {
      setMultipleTranscriptions(prev => ({
        ...prev,
        activeIndex: index
      }));
    }
  };

  const transcribeUrlMutation = useMutation({
    mutationFn: async (url: string) => {
      const response = await apiRequest("POST", "/api/transcribe", { url });
      return response.json();
    },
    onMutate: (url) => {
      // Switch to single view mode
      setShowMultipleView(false);
      
      setTranscription({
        status: "processing",
        sourceUrl: url,
        progress: 0,
      });
    },
    onSuccess: (data) => {
      setTranscription(prev => ({
        ...prev,
        id: data.id,
      }));

      // Poll for status if processing
      if (data.status === "processing") {
        startPolling(data.id);
      } else if (data.status === "completed") {
        // Handle completed response
        setTranscription({
          id: data.id,
          status: "completed",
          sourceUrl: data.sourceUrl,
          progress: 100,
          captions: data.captions,
          title: data.title,
          duration: data.duration,
          srtContent: data.srtContent,
          vttContent: data.vttContent,
          videoUrl: data.videoUrl
        });
      }
    },
    onError: (error: any) => {
      setTranscription(prev => ({
        ...prev,
        status: "failed",
        error: error instanceof Error ? error.message : "Failed to process URL"
      }));
      
      // Handle insufficient credits error specifically
      if (error?.status === 402 || (error instanceof Error && error.message.includes('Insufficient credits'))) {
        toast({
          variant: "destructive",
          title: "Insufficient Credits",
          description: error instanceof Error ? error.message : "You don't have enough credits for this transcription.",
          action: (
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => window.location.href = '/dashboard?tab=purchase'}
            >
              Buy Credits
            </Button>
          )
        });
      } else {
        toast({
          variant: "destructive",
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to process URL",
        });
      }
    }
  });

  // Process a transcription and return the interval ID so we can track and clear it
  const startPolling = (id: string, forceMultipleMode: boolean = false): NodeJS.Timeout => {
    // If forceMultipleMode is true, we're being called from handleMultipleFileUploads
    console.log(`Starting polling for transcription ID: ${id}, showMultipleView: ${showMultipleView}, forceMultiple: ${forceMultipleMode}`);
    
    // Generate a unique polling ID for debugging
    const pollingId = Math.floor(Math.random() * 1000);
    console.log(`Created new polling instance #${pollingId} for transcription ID: ${id}`);
    
    // Use the forced mode or the current state - this ensures multiple uploads are always treated as multiple
    const isMultipleViewMode = forceMultipleMode || showMultipleView;
    console.log(`Polling #${pollingId} initialized with multipleViewMode=${isMultipleViewMode}`);
    
    const interval = setInterval(async () => {
      try {
        console.log(`[Polling #${pollingId}] Checking status of transcription ID: ${id}`);
        
        // Use authenticated request with Firebase token
        const auth = getAuth();
        const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : null;
        
        const headers: Record<string, string> = {};
        if (idToken) {
          headers["Authorization"] = `Bearer ${idToken}`;
        }
        
        const response = await fetch(`/api/transcribe/${id}`, {
          headers,
          credentials: "include",
        });
        
        if (!response.ok) {
          console.error(`[Polling #${pollingId}] Error response from server:`, response.status, response.statusText);
          // If unauthorized, user might need to re-authenticate
          if (response.status === 401) {
            console.error(`[Polling #${pollingId}] Authentication failed - user may need to sign in again`);
          }
          return;
        }
        
        const data = await response.json();
        console.log(`[Polling #${pollingId}] Got status for ID ${id}:`, data.status, data.progress);
        
        // Use the stable reference created at polling initialization instead of current state
        if (isMultipleViewMode) {
          console.log(`[Polling #${pollingId}] Updating in MULTIPLE view mode for ID ${id}`);
          // Update the transcription in the multiple transcriptions array
          setMultipleTranscriptions(prev => {
            // First check if this transcription ID exists in our array
            const existingIndex = prev.transcriptions.findIndex(t => t.id === id);
            
            if (existingIndex === -1) {
              console.warn(`[Polling #${pollingId}] Transcription ID ${id} not found in array, cannot update`);
              return prev;
            }
            
            console.log(`[Polling #${pollingId}] Found transcription at index ${existingIndex}, updating...`);
            const updatedTranscriptions = [...prev.transcriptions];
            const index = existingIndex;
            
            console.log(`Found transcription at index ${index} for ID ${id}`);
            if (index !== -1) {
              // Update status and progress - ALWAYS use the server's progress value, don't fallback to existing
              updatedTranscriptions[index] = {
                ...updatedTranscriptions[index],
                status: data.status || updatedTranscriptions[index].status,
                progress: typeof data.progress === 'number' ? data.progress : updatedTranscriptions[index].progress,
                title: data.title || updatedTranscriptions[index].title || `File ${index + 1}`
              };
              
              // Log progress update to help with debugging
              console.log(`[Polling #${pollingId}] Updated progress for ID ${id}: ${updatedTranscriptions[index].progress}%`);
              
              // If complete, update all fields
              if (data.status === "completed") {
                console.log(`Transcription complete for ID ${id}`);
                updatedTranscriptions[index] = {
                  id: data.id,
                  status: "completed",
                  sourceUrl: data.sourceUrl,
                  progress: 100,
                  captions: data.captions,
                  title: data.title || updatedTranscriptions[index].title || `File ${index + 1}`,
                  duration: data.duration,
                  srtContent: data.srtContent,
                  vttContent: data.vttContent,
                  videoUrl: data.videoUrl
                };
                
                // Refresh user data to update credit balance
                console.log(`[Polling #${pollingId}] Refreshing user data for credit balance update`);
                refreshUserData();
                
                // Clear interval for this specific ID
                clearInterval(interval);
              } else if (data.status === "failed") {
                console.log(`Transcription failed for ID ${id}: ${data.error}`);
                updatedTranscriptions[index] = {
                  ...updatedTranscriptions[index],
                  status: "failed",
                  error: data.error || "Transcription failed"
                };
                
                toast({
                  variant: "destructive",
                  title: "Transcription Failed",
                  description: `File ${updatedTranscriptions[index].title || 'unknown'}: ${data.error || "Failed to process your video"}`,
                });
                
                // Clear interval for this specific ID
                clearInterval(interval);
              }
            }
            
            return {
              ...prev,
              transcriptions: updatedTranscriptions
            };
          });
        } else {
          console.log(`Updating single transcription for ID ${id}`);
          // Single transcription mode - update the single transcription state
          // Always use the server's progress value, don't fallback to existing
          setTranscription(prev => {
            const updatedProgress = typeof data.progress === 'number' ? data.progress : prev.progress;
            console.log(`[Polling] Updated single transcription progress: ${updatedProgress}%`);
            
            return {
              ...prev,
              status: data.status || prev.status,
              progress: updatedProgress,
              title: data.title || prev.title
            };
          });

          if (data.status === "completed") {
            console.log(`Single transcription complete for ID ${id}`);
            
            // Refresh user data to update credit balance
            console.log(`[Polling #${pollingId}] Refreshing user data for credit balance update`);
            refreshUserData();
            
            clearInterval(interval);
            setTranscription({
              id: data.id,
              status: "completed",
              sourceUrl: data.sourceUrl,
              progress: 100,
              captions: data.captions,
              title: data.title,
              duration: data.duration,
              srtContent: data.srtContent,
              vttContent: data.vttContent,
              videoUrl: data.videoUrl
            });
          } else if (data.status === "failed") {
            clearInterval(interval);
            setTranscription(prev => ({
              ...prev,
              status: "failed",
              error: data.error || "Transcription failed"
            }));
            toast({
              variant: "destructive",
              title: "Transcription Failed",
              description: data.error || "Failed to process your video",
            });
          }
        }
        
        // Check if still processing
        if (data.status !== "completed" && data.status !== "failed") {
          return; // Continue polling
        }
        
        // Otherwise, clear the interval
        clearInterval(interval);
        
      } catch (error) {
        clearInterval(interval);
        
        if (isMultipleViewMode) {
          // Update the failed transcription in the array
          setMultipleTranscriptions(prev => {
            const updatedTranscriptions = [...prev.transcriptions];
            const index = updatedTranscriptions.findIndex(t => t.id === id);
            
            if (index !== -1) {
              updatedTranscriptions[index] = {
                ...updatedTranscriptions[index],
                status: "failed",
                error: "Failed to check transcription status"
              };
            }
            
            return {
              ...prev,
              transcriptions: updatedTranscriptions
            };
          });
        } else {
          // Single transcription mode
          setTranscription(prev => ({
            ...prev,
            status: "failed",
            error: "Failed to check transcription status"
          }));
        }
      }
    }, 3000); // Check every 3 seconds

    return interval;
  };

  // Handle multiple file uploads
  const handleMultipleFileUploads = (ids: string[]) => {
    if (!ids || ids.length === 0) {
      console.warn("No IDs received in handleMultipleFileUploads");
      return;
    }
    
    console.log(`Starting multiple file transcriptions with ${ids.length} IDs:`, ids);
    
    // First, set the flag to indicate we're in multiple view mode - MAKE SURE THIS IS FIRST
    // and use a callback function to ensure it's completed before the rest of the code runs
    setShowMultipleView(true);
    
    // Initialize transcriptions array with placeholders
    const initialTranscriptions = ids.map(id => ({
      id,
      status: "processing" as const,
      progress: 0,
      title: `Processing file...`
    }));
    
    console.log(`Created ${initialTranscriptions.length} initial transcription placeholders`);
    
    // Reset the transcription state
    setTranscription({
      status: "idle",
      progress: 0,
    });
    
    // IMPORTANT: First ensure we set the multiple view flag using a callback
    // This guarantees the flag is updated before we do anything else
    // This is crucial because React state updates are asynchronous
    console.log("Setting showMultipleView to TRUE");
    
    // Set the initial state for multiple transcriptions
    // Use a reliable callback approach that ensures we don't have race conditions
    setMultipleTranscriptions({
      transcriptions: initialTranscriptions,
      activeIndex: 0
    });
    
    // Use setTimeout to ensure React has time to update the state
    // This is a common pattern to ensure state updates are completed
    setTimeout(() => {
      console.log("Current showMultipleView after timeout:", showMultipleView);
      
      // Just to be extra safe, we'll force the multiple view mode to true
      // for each polling instance independently
      // Start polling for each ID 
      console.log("State updated, now starting polling for multiple transcriptions");
      
      // Use manual looping with setTimeout to ensure proper sequencing
      ids.forEach((id, index) => {
        setTimeout(() => {
          console.log(`Starting polling for ID ${id} (index ${index})`);
          // FORCE multiple mode to true to ensure polling knows this is part of multiple transcriptions
          // This parameter overrides the component state for extra reliability
          const intervalId = startPolling(id, true);
          console.log(`Polling started for ID ${id} with interval ID ${intervalId} (multiple mode forced)`);
        }, index * 100); // Stagger the start times slightly
      });
    }, 100); // Small delay to ensure state updates are processed
    
    toast({
      title: "Processing Files",
      description: `Processing ${ids.length} files. This may take a few minutes.`,
    });
  };
  
  // For backward compatibility - single file uploads
  const handleSingleFileUpload = (id: string) => {
    // Switch to single view mode
    setShowMultipleView(false);
    
    // Reset transcription state for the new upload
    setTranscription({
      id,
      status: "processing",
      progress: 0,
    });
    
    // Start polling for this ID
    startPolling(id);
  };

  const handleURLSubmit = (url: string) => {
    transcribeUrlMutation.mutate(url);
  };

  const handleRetry = () => {
    // Reset to idle state
    setTranscription({
      status: "idle",
      progress: 0,
    });
    
    // Clear multiple transcriptions
    setMultipleTranscriptions({
      transcriptions: [],
      activeIndex: 0
    });
    
    // Reset to single view mode
    setShowMultipleView(false);
    
    // Show a toast notification to confirm reset
    toast({
      title: "Ready for a new transcription",
      description: "You can now submit a new URL or upload a file",
      duration: 3000,
    });
    
    // Scroll to top of page for better UX
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Get the currently active transcription from multi-view when needed
  const activeTranscription = showMultipleView 
    ? multipleTranscriptions.transcriptions[multipleTranscriptions.activeIndex] || { status: "idle", progress: 0 }
    : transcription;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      
      <main className="pt-20 pb-20 flex-grow">
        {/* Hero Section */}
        <section className="relative py-12 md:py-16 overflow-hidden">
          <div className="absolute inset-0 z-0 opacity-30">
            <div className="absolute top-20 left-1/3 w-72 h-72 bg-primary rounded-full filter blur-[100px]"></div>
            <div className="absolute bottom-20 right-1/3 w-72 h-72 bg-purple-500 rounded-full filter blur-[100px]"></div>
          </div>
          
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-4xl mx-auto text-center mb-12">
              <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold mb-6 text-white leading-tight">
                Generate Perfect Captions with <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-purple-500">AI Precision</span>
              </h1>
              <p className="text-lg md:text-xl text-gray-300 mb-8 max-w-3xl mx-auto">
                Transform any video into accurately transcribed captions with our advanced AI technology. 
                Simply paste a URL and get professional-grade SRT files in seconds.
              </p>
            </div>
            
            <div className="relative max-w-5xl mx-auto" id="generate">
              <div className="relative rounded-xl overflow-hidden shadow-2xl border border-gray-800">
                <div className="bg-card p-6 rounded-lg">
                  <h2 className="text-xl md:text-2xl font-display font-bold mb-4 text-white">Generate Captions</h2>
                  
                  {/* Form Inputs - Only show when idle */}
                  {transcription.status === "idle" && !showMultipleView ? (
                    <Tabs defaultValue="url" className="mb-0">
                      <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="url">From URL</TabsTrigger>
                        <TabsTrigger value="file">Single File</TabsTrigger>
                        <TabsTrigger value="batch">Batch Upload</TabsTrigger>
                      </TabsList>
                      
                      {/* Define a local variable to satisfy TypeScript */}
                      {(() => {
                        // Using our helper function to check status
                        const isProcessingNow = isActiveProcessing(transcription.status);
                        return (
                          <>
                            <TabsContent value="url" className="mt-4">
                              <URLInput onSubmit={handleURLSubmit} isProcessing={isProcessingNow} />
                            </TabsContent>
                            <TabsContent value="file" className="mt-4">
                              <FileUploader 
                                onUploadComplete={(id) => {
                                  console.log("Single file upload complete with ID:", id);
                                  handleSingleFileUpload(id);
                                }}
                                onMultipleUploadsComplete={(ids) => {
                                  console.log("Multiple file uploads complete with IDs:", ids);
                                  handleMultipleFileUploads(ids);
                                }}
                                isProcessing={isProcessingNow} 
                              />
                            </TabsContent>
                            <TabsContent value="batch" className="mt-4">
                              <BatchUploader />
                            </TabsContent>
                          </>
                        );
                      })()}
                    </Tabs>
                  ) : null}
                  
                  {/* Multiple Transcriptions View */}
                  {showMultipleView && multipleTranscriptions.transcriptions.length > 0 ? (
                    <div className="mt-4">
                      {/* File Selection UI - Dual Approach: Dropdown for Mobile/Many Files, Tabs for Desktop */}
                      <div className="mb-6">
                        <h3 className="text-lg font-semibold mb-2 text-white">Select Video:</h3>
                        
                        {/* Dropdown Select for Mobile and Many Files */}
                        <div className="mb-4">
                          <select 
                            value={multipleTranscriptions.activeIndex}
                            onChange={(e) => handleSelectTranscription(parseInt(e.target.value))}
                            className="w-full bg-card border border-gray-700 rounded-md p-3 text-white focus:outline-none focus:ring-2 focus:ring-primary"
                          >
                            {multipleTranscriptions.transcriptions.map((t, index) => (
                              <option key={t.id || index} value={index}>
                                {formatFilename(t.sourceUrl || '') || `File ${index + 1}`} 
                                {t.status === "completed" ? " (Completed)" : 
                                 t.status === "processing" ? ` (Processing ${t.progress}%)` : 
                                 t.status === "failed" ? " (Failed)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        
                        {/* Visual Tabs Navigation for Desktop */}
                        <div className="hidden md:flex space-x-1 overflow-x-auto pb-2 custom-scrollbar">
                          {multipleTranscriptions.transcriptions.map((t, index) => (
                            <button
                              key={t.id || index}
                              onClick={() => handleSelectTranscription(index)}
                              className={`px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap flex items-center gap-2 
                                ${multipleTranscriptions.activeIndex === index 
                                  ? 'bg-primary text-white' 
                                  : 'bg-card hover:bg-gray-700 text-gray-300'}`}
                            >
                              {/* Status indicator */}
                              <span className={`w-2 h-2 rounded-full ${
                                t.status === "completed" ? "bg-green-500" : 
                                t.status === "failed" ? "bg-red-500" : 
                                t.status === "processing" ? "bg-blue-500 animate-pulse" : 
                                "bg-gray-500"
                              }`}></span>
                              
                              {/* File name or title */}
                              <span className="truncate max-w-[150px]">
                                {formatFilename(t.sourceUrl || '') || `File ${index + 1}`}
                              </span>
                              
                              {/* Progress indicator for processing files */}
                              {t.status === "processing" && (
                                <span className="text-xs bg-primary/20 text-primary px-1.5 py-0.5 rounded">
                                  {t.progress}%
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                        
                        {/* Active file info */}
                        <div className="mt-2 mb-4 bg-gray-800 rounded-md p-3">
                          <div className="flex items-center">
                            <div className="flex-1">
                              <h4 className="font-medium text-white">
                                {activeTranscription.title || `File ${multipleTranscriptions.activeIndex + 1}`}
                              </h4>
                              <div className="text-sm text-gray-400 flex items-center gap-2">
                                {activeTranscription.status === "completed" ? (
                                  <>
                                    <span className="inline-block w-2 h-2 rounded-full bg-green-500"></span>
                                    <span>Completed</span>
                                    {activeTranscription.duration && (
                                      <span className="ml-2">Duration: {formatDuration(activeTranscription.duration)}</span>
                                    )}
                                  </>
                                ) : activeTranscription.status === "processing" ? (
                                  <>
                                    <span className="inline-block w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
                                    <span>Processing {activeTranscription.progress}%</span>
                                  </>
                                ) : activeTranscription.status === "failed" ? (
                                  <>
                                    <span className="inline-block w-2 h-2 rounded-full bg-red-500"></span>
                                    <span>Failed</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="inline-block w-2 h-2 rounded-full bg-gray-500"></span>
                                    <span>Idle</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      {/* Active Transcription Processing Status */}
                      <ProcessingSteps 
                        progress={activeTranscription.progress} 
                        status={activeTranscription.status} 
                      />
                      
                      {/* Active Transcription Results */}
                      <Results 
                        transcription={activeTranscription}
                        onRetry={handleRetry}
                      />
                    </div>
                  ) : (
                    // Single Transcription View
                    <>
                      <ProcessingSteps 
                        progress={transcription.progress} 
                        status={transcription.status} 
                      />
                      
                      <Results 
                        transcription={transcription}
                        onRetry={handleRetry}
                      />
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
        
        {/* Pricing Section */}
        <Pricing />
      </main>

      <Footer />
    </div>
  );
}
