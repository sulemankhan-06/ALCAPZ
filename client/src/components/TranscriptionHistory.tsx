import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Calendar, 
  Clock, 
  Download, 
  ExternalLink, 
  FileText, 
  History, 
  Play,
  Trash2
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { formatDuration } from "@/lib/utils";

interface Transcription {
  id: string;
  title: string;
  sourceUrl: string;
  status: "processing" | "completed" | "failed";
  progress: number;
  duration?: number;
  creditsUsed?: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  srtContent?: string;
  vttContent?: string;
  error?: string;
}

export default function TranscriptionHistory() {
  const { user } = useAuth();

  const { data: transcriptions = [], isLoading, error } = useQuery<Transcription[]>({
    queryKey: ['/api/user/transcriptions'],
    enabled: !!user,
    refetchInterval: 10000, // Refresh every 10 seconds for processing status
    retry: 2,
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "default";
      case "processing":
        return "secondary";
      case "failed":
        return "destructive";
      default:
        return "outline";
    }
  };

  const handleDownload = (transcription: Transcription, format: 'srt' | 'vtt') => {
    const content = format === 'srt' ? transcription.srtContent : transcription.vttContent;
    if (!content) return;

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${transcription.title?.replace(/[^a-z0-9]/gi, '_') || 'transcription'}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Transcription History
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

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Transcription History
          </div>
          <Badge variant="outline">
            {transcriptions.length} total
          </Badge>
        </CardTitle>
        <CardDescription>
          Your transcriptions are automatically deleted after 7 days
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px]">
          {error ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">Unable to load transcriptions</p>
            </div>
          ) : transcriptions.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No transcriptions yet</p>
              <p className="text-sm text-muted-foreground">
                Upload a video or paste a URL to get started
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {transcriptions.map((transcription) => (
                <div key={transcription.id} className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium line-clamp-1">
                          {transcription.title || "Untitled"}
                        </h4>
                        <Badge variant={getStatusColor(transcription.status)}>
                          {transcription.status}
                        </Badge>
                      </div>
                      
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {format(new Date(transcription.createdAt), 'MMM d, yyyy')}
                        </div>
                        
                        {transcription.duration && (
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDuration(transcription.duration)}
                          </div>
                        )}
                        
                        {transcription.creditsUsed && (
                          <div className="flex items-center gap-1 text-primary">
                            <span className="text-xs">💳</span>
                            {transcription.creditsUsed} credits
                          </div>
                        )}
                      </div>

                      {transcription.status === "processing" && (
                        <div className="w-full bg-muted rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full transition-all"
                            style={{ width: `${transcription.progress}%` }}
                          />
                        </div>
                      )}

                      {transcription.error && (
                        <p className="text-sm text-destructive">{transcription.error}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 ml-4">
                      {transcription.status === "completed" && (
                        <>
                          {transcription.srtContent && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDownload(transcription, 'srt')}
                            >
                              <Download className="h-3 w-3 mr-1" />
                              SRT
                            </Button>
                          )}
                          {transcription.vttContent && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDownload(transcription, 'vtt')}
                            >
                              <Download className="h-3 w-3 mr-1" />
                              VTT
                            </Button>
                          )}
                        </>
                      )}
                      
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          // TODO: Implement delete functionality
                          console.log('Delete transcription:', transcription.id);
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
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