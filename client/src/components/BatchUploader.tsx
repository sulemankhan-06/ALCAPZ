import React, { useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { 
  Upload, 
  X, 
  FileVideo, 
  FileAudio, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Zap 
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { User } from "firebase/auth";

interface BatchFile {
  id: string;
  file: File;
  status: 'waiting' | 'uploading' | 'processing' | 'completed' | 'error';
  progress: number;
  transcriptionId?: string;
  error?: string;
  creditsRequired: number;
}

export default function BatchUploader() {
  const { user, firebaseUser, refreshUserData } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<BatchFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const getFileIcon = (file: File) => {
    if (file.type.startsWith('video/')) return <FileVideo className="h-5 w-5" />;
    if (file.type.startsWith('audio/')) return <FileAudio className="h-5 w-5" />;
    return <FileVideo className="h-5 w-5" />;
  };

  const getStatusColor = (status: BatchFile['status']) => {
    switch (status) {
      case 'completed': return 'default';
      case 'processing': return 'secondary';
      case 'error': return 'destructive';
      case 'uploading': return 'outline';
      default: return 'outline';
    }
  };

  const getStatusIcon = (status: BatchFile['status']) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="h-4 w-4" />;
      case 'error': return <XCircle className="h-4 w-4" />;
      case 'processing': 
      case 'uploading': return <Clock className="h-4 w-4" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  const calculateCreditsRequired = (file: File): number => {
    // Estimate credits based on file size (rough approximation)
    // Assuming 1MB ≈ 1 minute ≈ 1 credit
    const sizeInMB = file.size / (1024 * 1024);
    return Math.max(1, Math.ceil(sizeInMB / 10)); // Minimum 1 credit
  };

  const handleFilesDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const droppedFiles = Array.from(event.dataTransfer.files);
    addFiles(droppedFiles);
  }, []);

  const handleFilesSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files || []);
    addFiles(selectedFiles);
  }, []);

  const addFiles = (newFiles: File[]) => {
    const batchFiles: BatchFile[] = newFiles.map(file => ({
      id: Math.random().toString(36).substring(7),
      file,
      status: 'waiting',
      progress: 0,
      creditsRequired: calculateCreditsRequired(file),
    }));
    
    setFiles(prev => [...prev, ...batchFiles]);
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const processFileMutation = useMutation({
    mutationFn: async (batchFile: BatchFile) => {
      const formData = new FormData();
      formData.append('file', batchFile.file);
      
      // Update status to uploading
      setFiles(prev => prev.map(f => 
        f.id === batchFile.id 
          ? { ...f, status: 'uploading', progress: 10 }
          : f
      ));

      const response = await fetch('/api/transcribe/file', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${await firebaseUser?.getIdToken()}`,
        },
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Upload failed');
      }

      return await response.json();
    },
    onSuccess: (data, batchFile) => {
      // Update status to processing
      setFiles(prev => prev.map(f => 
        f.id === batchFile.id 
          ? { ...f, status: 'processing', progress: 30, transcriptionId: data.id }
          : f
      ));

      // Start polling for completion
      pollTranscriptionStatus(batchFile.id, data.id);
    },
    onError: (error: any, batchFile) => {
      setFiles(prev => prev.map(f => 
        f.id === batchFile.id 
          ? { ...f, status: 'error', error: error.message || 'Failed to process file' }
          : f
      ));
    },
  });

  const pollTranscriptionStatus = async (fileId: string, transcriptionId: string) => {
    const maxAttempts = 60; // 5 minutes with 5-second intervals
    let attempts = 0;

    const poll = async () => {
      try {
        const response = await fetch(`/api/transcribe/${transcriptionId}`, {
          headers: {
            'Authorization': `Bearer ${await firebaseUser?.getIdToken()}`,
          },
        });

        if (!response.ok) {
          throw new Error('Status check failed');
        }

        const data = await response.json();
        
        setFiles(prev => prev.map(f => 
          f.id === fileId 
            ? { ...f, progress: Math.min(90, 30 + (attempts * 2)) }
            : f
        ));

        if (data.status === 'completed') {
          setFiles(prev => prev.map(f => 
            f.id === fileId 
              ? { ...f, status: 'completed', progress: 100 }
              : f
          ));
          
          // Refresh user data to update credit balance
          console.log(`[BatchUploader] Refreshing user data for credit balance update after completion of ${transcriptionId}`);
          refreshUserData();
          
          return;
        }

        if (data.status === 'error') {
          setFiles(prev => prev.map(f => 
            f.id === fileId 
              ? { ...f, status: 'error', error: data.error || 'Processing failed' }
              : f
          ));
          return;
        }

        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(poll, 5000);
        } else {
          setFiles(prev => prev.map(f => 
            f.id === fileId 
              ? { ...f, status: 'error', error: 'Processing timeout' }
              : f
          ));
        }
      } catch (error) {
        setFiles(prev => prev.map(f => 
          f.id === fileId 
            ? { ...f, status: 'error', error: 'Status check failed' }
            : f
        ));
      }
    };

    poll();
  };

  const startBatchProcessing = async () => {
    if (!user) return;
    
    const waitingFiles = files.filter(f => f.status === 'waiting');
    const totalCreditsRequired = waitingFiles.reduce((sum, f) => sum + f.creditsRequired, 0);

    if (user.creditBalance < totalCreditsRequired) {
      toast({
        title: "Insufficient Credits",
        description: `You need ${totalCreditsRequired} credits but only have ${user.creditBalance}. Please purchase more credits.`,
        variant: "destructive"
      });
      return;
    }

    setIsProcessing(true);

    // Process files sequentially to avoid overwhelming the server
    for (const file of waitingFiles) {
      await processFileMutation.mutateAsync(file);
      // Small delay between files
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    setIsProcessing(false);
    
    // Refresh user data to update credit balance
    queryClient.invalidateQueries({ queryKey: ['/api/user'] });
    queryClient.invalidateQueries({ queryKey: ['/api/user/transcriptions'] });
  };

  const totalCreditsRequired = files
    .filter(f => f.status === 'waiting')
    .reduce((sum, f) => sum + f.creditsRequired, 0);

  const completedCount = files.filter(f => f.status === 'completed').length;
  const errorCount = files.filter(f => f.status === 'error').length;
  const processingCount = files.filter(f => ['uploading', 'processing'].includes(f.status)).length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Batch Upload
          </CardTitle>
          <CardDescription>
            Upload multiple files for transcription processing
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Upload Zone */}
          <div
            className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center hover:border-muted-foreground/50 transition-colors"
            onDrop={handleFilesDrop}
            onDragOver={(e) => e.preventDefault()}
            onDragEnter={(e) => e.preventDefault()}
          >
            <Upload className="h-8 w-8 mx-auto mb-4 text-muted-foreground" />
            <h3 className="font-semibold mb-2">Drop files here or click to browse</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Support: MP4, MOV, AVI, MP3, WAV, M4A
            </p>
            <input
              type="file"
              multiple
              accept="video/*,audio/*"
              onChange={handleFilesSelect}
              className="hidden"
              id="batch-file-input"
            />
            <Button 
              variant="outline" 
              onClick={() => document.getElementById('batch-file-input')?.click()}
            >
              Select Files
            </Button>
          </div>

          {/* Summary */}
          {files.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold">{files.length}</div>
                <div className="text-sm text-muted-foreground">Total Files</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{completedCount}</div>
                <div className="text-sm text-muted-foreground">Completed</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{processingCount}</div>
                <div className="text-sm text-muted-foreground">Processing</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">{errorCount}</div>
                <div className="text-sm text-muted-foreground">Errors</div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {files.length > 0 && (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Zap className="h-4 w-4" />
                <span>Credits required: {totalCreditsRequired}</span>
                {user && (
                  <span className={user.creditBalance >= totalCreditsRequired ? "text-green-600" : "text-red-600"}>
                    (Available: {user.creditBalance})
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  onClick={() => setFiles([])}
                  disabled={isProcessing}
                >
                  Clear All
                </Button>
                <Button 
                  onClick={startBatchProcessing}
                  disabled={isProcessing || files.every(f => f.status !== 'waiting') || !user || user.creditBalance < totalCreditsRequired}
                >
                  {isProcessing ? 'Processing...' : 'Start Batch Processing'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* File List */}
      {files.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Upload Queue</CardTitle>
            <CardDescription>
              Track the progress of your batch upload
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {files.map((batchFile) => (
                <div key={batchFile.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {getFileIcon(batchFile.file)}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{batchFile.file.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {(batchFile.file.size / (1024 * 1024)).toFixed(1)} MB
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <Badge variant={getStatusColor(batchFile.status)} className="mb-1">
                          {getStatusIcon(batchFile.status)}
                          <span className="ml-1 capitalize">{batchFile.status}</span>
                        </Badge>
                        <p className="text-xs text-muted-foreground">
                          {batchFile.creditsRequired} credits
                        </p>
                      </div>

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => removeFile(batchFile.id)}
                        disabled={['uploading', 'processing'].includes(batchFile.status)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {batchFile.status !== 'waiting' && (
                    <Progress value={batchFile.progress} className="h-2" />
                  )}

                  {batchFile.error && (
                    <p className="text-sm text-destructive">{batchFile.error}</p>
                  )}

                  <Separator />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}