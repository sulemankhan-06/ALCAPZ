import { useState, useRef, DragEvent, ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

interface FileUploaderProps {
  onUploadComplete: (transcriptionId: string) => void;
  isProcessing: boolean;
  onMultipleUploadsComplete?: (transcriptionIds: string[]) => void;
}

export default function FileUploader({ onUploadComplete, isProcessing, onMultipleUploadsComplete }: FileUploaderProps): JSX.Element {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{[key: string]: number}>({});
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedIds, setUploadedIds] = useState<string[]>([]);
  const [uploadedCount, setUploadedCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { firebaseUser } = useAuth();

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelection(Array.from(e.dataTransfer.files));
    }
  };

  const onFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesSelection(Array.from(e.target.files));
    }
  };

  const handleFilesSelection = (files: File[]) => {
    // Maximum 5 files at once
    if (files.length > 5) {
      toast({
        variant: "destructive",
        title: "Too Many Files",
        description: "Please select a maximum of 5 files at once.",
      });
      return;
    }
    
    const validFiles: File[] = [];
    let totalSize = 0;
    
    // Validate each file
    for (const file of files) {
      const validationResult = validateFile(file);
      if (validationResult.valid) {
        validFiles.push(file);
        totalSize += file.size;
      } else {
        // Show error for invalid file
        toast({
          variant: "destructive",
          title: `Invalid File: ${file.name}`,
          description: validationResult.message,
        });
      }
    }
    
    // Check total size (limit to 5GB)
    if (totalSize > 5 * 1024 * 1024 * 1024) {
      toast({
        variant: "destructive",
        title: "Files Too Large",
        description: "Total size of selected files exceeds 5GB. Please reduce the size or number of files.",
      });
      return;
    }
    
    // Update selected files
    setSelectedFiles(validFiles);
  };

  const validateFile = (file: File): { valid: boolean; message?: string } => {
    // Check file type
    const validTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 
                        'video/mp4', 'video/mpeg', 'video/webm', 'video/quicktime'];
    
    if (!validTypes.includes(file.type)) {
      return { 
        valid: false, 
        message: "Please upload audio (MP3, WAV, OGG) or video (MP4, WebM, QuickTime) files only." 
      };
    }
    
    // Check individual file size (limit to 5GB per file)
    if (file.size > 5 * 1024 * 1024 * 1024) {
      return { 
        valid: false, 
        message: "File exceeds 5GB size limit." 
      };
    }
    
    return { valid: true };
  };

  const uploadMultipleFiles = async (): Promise<string> => {
    if (selectedFiles.length === 0) {
      // Return empty string or throw error based on your preference
      return ""; // This way we have a valid string return type
    }
    
    const formData = new FormData();
    
    // Append all files to the form data with the 'files' field name
    selectedFiles.forEach((file, index) => {
      formData.append('files', file);
      
      // Initialize progress for this file
      setUploadProgress(prev => ({
        ...prev,
        [`file-${index}`]: 0
      }));
    });
    
    return new Promise(async (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      // Get authentication token first
      let authToken = '';
      try {
        if (firebaseUser) {
          authToken = await firebaseUser.getIdToken();
        } else {
          reject(new Error('User not authenticated'));
          return;
        }
      } catch (error) {
        console.error('Error getting Firebase token:', error);
        reject(new Error('Authentication failed'));
        return;
      }
      
      // Track upload progress for all files combined
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const percentComplete = Math.round((event.loaded / event.total) * 100);
          
          // Update all files with the same progress for simplicity
          const newProgress = {...uploadProgress};
          selectedFiles.forEach((_, index) => {
            newProgress[`file-${index}`] = percentComplete;
          });
          setUploadProgress(newProgress);
        }
      });
      
      xhr.onload = function() {
        if (xhr.status >= 200 && xhr.status < 300) {
          const response = JSON.parse(xhr.responseText);
          console.log("Upload response from server:", response);
          
          // Filter successful results
          const successfulResults = response.results.filter((result: any) => result.success);
          const successCount = successfulResults.length;
          
          if (successCount > 0) {
            console.log(`Got ${successCount} successful transcription results`);
            
            // Extract all successful IDs
            const ids = successfulResults.map((result: any) => result.id);
            console.log("All transcription IDs:", ids);
            
            // Store metrics AND resolve with all IDs for proper handling
            setUploadedCount(successCount);
            setUploadedIds(ids);
            
            // Return ALL IDs as a JSON string - we'll parse it back in the resolve handler
            // This ensures we pass all IDs without relying on React state updates
            resolve(JSON.stringify(ids));
          } else {
            console.error("No files were successfully processed");
            reject(new Error("No files were successfully processed"));
          }
        } else {
          try {
            const errorData = JSON.parse(xhr.responseText);
            reject(new Error(errorData.message || "Failed to upload files"));
          } catch (e) {
            reject(new Error("Failed to upload files"));
          }
        }
      };
      
      xhr.onerror = function() {
        reject(new Error("Network error while uploading files"));
      };
      
      xhr.open('POST', '/api/upload/multiple', true);
      
      // Set headers after opening the request
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
      xhr.setRequestHeader('Accept', 'application/json');
      
      xhr.send(formData);
    });
  };
  
  const handleUpload = async () => {
    if (selectedFiles.length === 0 || isUploading || isProcessing) return;
    
    setIsUploading(true);
    setUploadProgress({});
    setUploadedIds([]);
    setUploadedCount(0);
    
    try {
      // Upload files using the multiple upload endpoint
      const response = await uploadMultipleFiles();
      
      // Parse the response - we're now getting a JSON string with all IDs
      let allIds: string[] = [];
      try {
        // Parse the JSON string into our actual IDs array
        allIds = JSON.parse(response);
        console.log("Parsed all IDs from response:", allIds);
      } catch (error) {
        console.error("Error parsing IDs from response:", error);
        // If we can't parse it, try to use it as a single ID
        if (response && typeof response === 'string') {
          allIds = [response];
        }
      }
      
      // Make sure we have at least one ID
      if (allIds.length > 0) {
        // Get the first ID for single-file handler
        const firstId = allIds[0];
        
        // Now check if we're handling single or multiple files
        if (selectedFiles.length > 1) {
          // We had multiple files selected, so use multiple handler
          if (onMultipleUploadsComplete) {
            console.log('Multiple files selected, sending IDs to handler:', allIds);
            onMultipleUploadsComplete(allIds);
          } else {
            // If multiple handler isn't available, fallback to single mode with first ID
            console.log('Multiple uploads but no handler available. Using first ID:', firstId);
            onUploadComplete(firstId);
          }
        } else {
          // Single file mode - use the regular handler
          console.log('Single upload complete! ID:', firstId);
          onUploadComplete(firstId);
        }
      } else {
        console.error("Failed to get any transcription IDs from the server");
        toast({
          variant: "destructive",
          title: "Upload Error",
          description: "Failed to get transcription IDs from the server"
        });
        return; // Exit early if no IDs
      }
      
      // Show success toast after successful processing 
      toast({
        title: "Upload Complete",
        description: `Successfully uploaded ${uploadedCount} of ${selectedFiles.length} files.`,
      });
      
      // Clear selection after successful upload
      setSelectedFiles([]);
    } catch (error) {
      console.error('Error uploading files:', error);
      toast({
        variant: "destructive",
        title: "Upload Error",
        description: error instanceof Error ? error.message : "An unexpected error occurred",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectFileClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  // Calculate total size of selected files
  const getTotalSize = () => {
    return selectedFiles.reduce((total, file) => total + file.size, 0);
  };
  
  // Get average progress for all files
  const getAverageProgress = () => {
    if (Object.keys(uploadProgress).length === 0) return 0;
    const totalProgress = Object.values(uploadProgress).reduce((sum, value) => sum + value, 0);
    return Math.round(totalProgress / Object.keys(uploadProgress).length);
  };

  return (
    <div className="mb-0">
      <div className="flex flex-col space-y-4">
        {/* Main upload area */}
        <div 
          className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
            isDragging 
              ? 'border-primary bg-primary/20' 
              : selectedFiles.length > 0
                ? 'border-green-500 bg-green-500/10' 
                : 'border-gray-500 hover:border-primary hover:bg-primary/10'
          }`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={selectedFiles.length === 0 ? handleSelectFileClick : undefined}
        >
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            onChange={onFileInputChange}
            accept="audio/*,video/*"
            multiple
          />
          
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className={`rounded-full p-4 ${selectedFiles.length > 0 ? 'bg-green-500/20' : 'bg-primary/20'}`}>
              {selectedFiles.length > 0 ? (
                <svg 
                  xmlns="http://www.w3.org/2000/svg" 
                  className="h-8 w-8 text-green-500" 
                  fill="none" 
                  viewBox="0 0 24 24" 
                  stroke="currentColor"
                >
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2} 
                    d="M5 13l4 4L19 7" 
                  />
                </svg>
              ) : (
                <svg 
                  xmlns="http://www.w3.org/2000/svg" 
                  className="h-8 w-8 text-primary" 
                  fill="none" 
                  viewBox="0 0 24 24" 
                  stroke="currentColor"
                >
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2} 
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" 
                  />
                </svg>
              )}
            </div>
            
            <div className="text-sm text-gray-200">
              {selectedFiles.length > 0 ? (
                <>
                  <span className="font-medium text-green-400">
                    {selectedFiles.length === 1 ? "File selected:" : `${selectedFiles.length} files selected:`}
                  </span>
                  
                  <div className="mt-2 max-h-32 overflow-y-auto bg-card/50 rounded-md p-2">
                    {selectedFiles.map((file, index) => (
                      <div key={index} className="flex justify-between items-center py-1 text-left">
                        <span className="text-gray-300 truncate max-w-[200px]">{file.name}</span>
                        <span className="text-xs text-gray-400 whitespace-nowrap ml-2">
                          {(file.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      </div>
                    ))}
                  </div>
                  
                  <p className="mt-2 text-xs text-gray-400">
                    Total size: {(getTotalSize() / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </>
              ) : (
                <>
                  <span className="font-medium text-primary">Drag and drop</span> audio or video files
                  <p className="mt-2 text-sm text-gray-300">
                    - or -
                  </p>
                  <Button 
                    className="mt-3 bg-gradient-to-r from-primary to-purple-500 hover:from-blue-600 hover:to-purple-600"
                    onClick={handleSelectFileClick}
                    size="lg"
                  >
                    <svg 
                      xmlns="http://www.w3.org/2000/svg" 
                      className="h-5 w-5 mr-2" 
                      fill="none" 
                      viewBox="0 0 24 24" 
                      stroke="currentColor"
                    >
                      <path 
                        strokeLinecap="round" 
                        strokeLinejoin="round" 
                        strokeWidth={2} 
                        d="M15 13l-3-3m0 0l-3 3m3-3v12" 
                      />
                    </svg>
                    Choose Files
                  </Button>
                  <p className="mt-3 text-xs text-gray-400">
                    Select multiple files (max 5 files, 5GB total)
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
        
        {/* Upload progress */}
        {isUploading && (
          <div className="mt-2">
            <div className="flex justify-between text-sm text-gray-400 mb-1">
              <span>
                {uploadedCount > 0 ? 
                  `Uploaded ${uploadedCount}/${selectedFiles.length} files` : 
                  "Uploading files..."}
              </span>
              <span>{getAverageProgress()}%</span>
            </div>
            <Progress value={getAverageProgress()} className="h-2" />
          </div>
        )}
        
        {/* File list with individual progress bars */}
        {isUploading && selectedFiles.length > 1 && (
          <div className="mt-2 space-y-2">
            {selectedFiles.map((file, index) => {
              const fileId = `file-${index}`;
              const fileProgress = uploadProgress[fileId] || 0;
              
              return (
                <div key={index} className="bg-card/50 rounded-md p-2">
                  <div className="flex justify-between text-xs text-gray-400 mb-1">
                    <span className="truncate max-w-[250px]">{file.name}</span>
                    <span>{fileProgress}%</span>
                  </div>
                  <Progress value={fileProgress} className="h-1.5" />
                </div>
              );
            })}
          </div>
        )}
        
        {/* Action buttons */}
        {selectedFiles.length > 0 && !isUploading && (
          <div className="flex justify-end space-x-3">
            <Button
              onClick={() => setSelectedFiles([])}
              variant="outline"
              disabled={isProcessing}
            >
              <svg 
                xmlns="http://www.w3.org/2000/svg" 
                className="h-4 w-4 mr-2" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M6 18L18 6M6 6l12 12" 
                />
              </svg>
              Clear
            </Button>
            <Button
              onClick={handleUpload}
              disabled={isProcessing || isUploading}
              className="bg-gradient-to-r from-primary to-purple-500 hover:from-blue-600 hover:to-purple-600"
            >
              {isProcessing ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Processing...
                </>
              ) : (
                <>
                  <svg 
                    xmlns="http://www.w3.org/2000/svg" 
                    className="h-4 w-4 mr-2" 
                    fill="none" 
                    viewBox="0 0 24 24" 
                    stroke="currentColor"
                  >
                    <path 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                      strokeWidth={2} 
                      d="M14 5l7 7m0 0l-7 7m7-7H3" 
                    />
                  </svg>
                  Generate Captions
                </>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}