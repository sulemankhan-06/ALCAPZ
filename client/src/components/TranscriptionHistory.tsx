import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { 
  Calendar, 
  Clock, 
  Download, 
  ExternalLink, 
  FileText, 
  History, 
  Play,
  Trash2,
  Search,
  Filter,
  FileDown
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { formatDuration } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { useState, useMemo } from "react";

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
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // State for search and filtering
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('newest');
  
  // State for delete confirmation dialog
  const [transcriptionToDelete, setTranscriptionToDelete] = useState<Transcription | null>(null);

  const { data: transcriptions = [], isLoading, error } = useQuery<Transcription[]>({
    queryKey: ['/api/user/transcriptions'],
    enabled: !!user,
    refetchInterval: 10000, // Refresh every 10 seconds for processing status
    retry: 2,
  });

  // Delete transcription mutation
  const deleteTranscriptionMutation = useMutation({
    mutationFn: async (transcriptionId: string) => {
      const response = await apiRequest('DELETE', `/api/transcriptions/${transcriptionId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/user/transcriptions'] });
      toast({
        title: "Success",
        description: "Transcription deleted successfully",
      });
      setTranscriptionToDelete(null);
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete transcription",
      });
    },
  });

  // Filter and sort transcriptions
  const filteredAndSortedTranscriptions = useMemo(() => {
    let filtered = transcriptions.filter((transcription) => {
      // Search filter
      const matchesSearch = searchTerm === '' || 
        transcription.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        transcription.sourceUrl.toLowerCase().includes(searchTerm.toLowerCase());
      
      // Status filter
      const matchesStatus = statusFilter === 'all' || transcription.status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });

    // Sort transcriptions
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'title':
          return a.title.localeCompare(b.title);
        case 'duration':
          return (b.duration || 0) - (a.duration || 0);
        case 'credits':
          return (b.creditsUsed || 0) - (a.creditsUsed || 0);
        default:
          return 0;
      }
    });

    return filtered;
  }, [transcriptions, searchTerm, statusFilter, sortBy]);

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

  const handleDownload = (transcription: Transcription, format: 'srt' | 'vtt' | 'txt') => {
    let content = '';
    let mimeType = 'text/plain';
    
    switch (format) {
      case 'srt':
        content = transcription.srtContent || '';
        break;
      case 'vtt':
        content = transcription.vttContent || '';
        mimeType = 'text/vtt';
        break;
      case 'txt':
        // Convert SRT to plain text by removing timestamps
        if (transcription.srtContent) {
          content = transcription.srtContent
            .replace(/^\d+$/gm, '') // Remove sequence numbers
            .replace(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/gm, '') // Remove timestamps
            .replace(/^\s*[\r\n]/gm, '') // Remove empty lines
            .trim();
        }
        break;
    }
    
    if (!content) return;

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${transcription.title?.replace(/[^a-z0-9]/gi, '_') || 'transcription'}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDeleteConfirm = () => {
    if (transcriptionToDelete) {
      deleteTranscriptionMutation.mutate(transcriptionToDelete.id);
    }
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
            {filteredAndSortedTranscriptions.length} of {transcriptions.length}
          </Badge>
        </CardTitle>
        <CardDescription>
          Your transcriptions are automatically deleted after 7 days
        </CardDescription>
        
        {/* Search and Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-4 pt-4">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search transcriptions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
          
          <div className="flex gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32">
                <Filter className="h-4 w-4 mr-1" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="processing">Processing</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
            
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest</SelectItem>
                <SelectItem value="oldest">Oldest</SelectItem>
                <SelectItem value="title">Title A-Z</SelectItem>
                <SelectItem value="duration">Duration</SelectItem>
                <SelectItem value="credits">Credits Used</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px]">
          {error ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">Unable to load transcriptions</p>
            </div>
          ) : filteredAndSortedTranscriptions.length === 0 ? (
            searchTerm || statusFilter !== 'all' ? (
              <div className="text-center py-8">
                <Search className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No transcriptions match your search</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('all');
                  }}
                  className="mt-2"
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="text-center py-8">
                <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No transcriptions yet</p>
                <p className="text-sm text-muted-foreground">
                  Upload a video or paste a URL to get started
                </p>
              </div>
            )
          ) : (
            <div className="space-y-4">
              {filteredAndSortedTranscriptions.map((transcription) => (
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
                          {transcription.srtContent && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDownload(transcription, 'txt')}
                            >
                              <FileDown className="h-3 w-3 mr-1" />
                              TXT
                            </Button>
                          )}
                        </>
                      )}
                      
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setTranscriptionToDelete(transcription)}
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
      
      {/* Delete Confirmation Dialog */}
      <Dialog open={!!transcriptionToDelete} onOpenChange={() => setTranscriptionToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Transcription</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{transcriptionToDelete?.title}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTranscriptionToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={deleteTranscriptionMutation.isPending}
            >
              {deleteTranscriptionMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}