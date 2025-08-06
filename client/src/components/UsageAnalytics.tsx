import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  BarChart3, 
  Clock, 
  TrendingUp, 
  Calendar,
  FileText,
  Zap
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { formatDuration } from "@/lib/utils";
import { format, subDays } from "date-fns";

interface AnalyticsData {
  totalTranscriptions: number;
  totalMinutesTranscribed: number;
  totalCreditsUsed: number;
  avgProcessingTime: number;
  recentActivity: {
    date: string;
    transcriptions: number;
    minutesTranscribed: number;
    creditsUsed: number;
  }[];
  accuracyMetrics: {
    estimatedVsActual: {
      avgEstimated: number;
      avgActual: number;
      accuracy: number;
    };
  };
  popularFormats: {
    format: string;
    count: number;
    percentage: number;
  }[];
}

export default function UsageAnalytics() {
  const { user } = useAuth();

  const { data: analytics, isLoading } = useQuery<AnalyticsData>({
    queryKey: ['/api/user/analytics'],
    enabled: !!user,
    retry: 2,
  });

  if (isLoading || !analytics) {
    return (
      <div className="grid gap-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="animate-pulse">
                  <div className="h-4 bg-muted rounded w-3/4 mb-2"></div>
                  <div className="h-8 bg-muted rounded w-1/2"></div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(new Date(), i);
    const activity = analytics.recentActivity.find(
      a => new Date(a.date).toDateString() === date.toDateString()
    );
    return {
      date: format(date, 'MMM d'),
      transcriptions: activity?.transcriptions || 0,
      minutesTranscribed: activity?.minutesTranscribed || 0,
      creditsUsed: activity?.creditsUsed || 0,
    };
  }).reverse();

  const maxTranscriptions = Math.max(...last7Days.map(d => d.transcriptions), 1);

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Transcriptions
            </CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.totalTranscriptions}</div>
            <p className="text-xs text-muted-foreground">
              Lifetime transcriptions processed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Minutes Transcribed
            </CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatDuration(analytics.totalMinutesTranscribed * 60)}
            </div>
            <p className="text-xs text-muted-foreground">
              Total audio/video processed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Credits Used
            </CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.totalCreditsUsed}</div>
            <p className="text-xs text-muted-foreground">
              ${(analytics.totalCreditsUsed * 0.99).toFixed(2)} total spent
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Avg Processing Time
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {analytics.avgProcessingTime ? `${Math.round(analytics.avgProcessingTime)}s` : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">
              Per minute of audio
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Activity Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Recent Activity (7 days)
            </CardTitle>
            <CardDescription>
              Daily transcription activity
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {last7Days.map((day, index) => (
                <div key={index} className="flex items-center space-x-2">
                  <div className="w-12 text-sm text-muted-foreground">
                    {day.date}
                  </div>
                  <div className="flex-1">
                    <Progress 
                      value={(day.transcriptions / maxTranscriptions) * 100} 
                      className="h-2" 
                    />
                  </div>
                  <div className="w-8 text-sm font-medium">
                    {day.transcriptions}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Accuracy Metrics */}
        <Card>
          <CardHeader>
            <CardTitle>Duration Estimation Accuracy</CardTitle>
            <CardDescription>
              How accurate are our pre-processing estimates?
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm">Estimated Duration (avg)</span>
              <span className="font-medium">
                {formatDuration(analytics.accuracyMetrics.estimatedVsActual.avgEstimated * 60)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Actual Duration (avg)</span>
              <span className="font-medium">
                {formatDuration(analytics.accuracyMetrics.estimatedVsActual.avgActual * 60)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Accuracy</span>
              <Badge variant={
                analytics.accuracyMetrics.estimatedVsActual.accuracy > 80 
                  ? "default" 
                  : analytics.accuracyMetrics.estimatedVsActual.accuracy > 60 
                    ? "secondary" 
                    : "destructive"
              }>
                {analytics.accuracyMetrics.estimatedVsActual.accuracy.toFixed(1)}%
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Popular Formats */}
        <Card>
          <CardHeader>
            <CardTitle>Popular Export Formats</CardTitle>
            <CardDescription>
              Most downloaded caption formats
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {analytics.popularFormats.map((format, index) => (
                <div key={index} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-primary rounded-full" />
                    <span className="font-medium">{format.format.toUpperCase()}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-muted-foreground">
                      {format.count} downloads
                    </span>
                    <Badge variant="outline">
                      {format.percentage.toFixed(1)}%
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Weekly Summary */}
        <Card>
          <CardHeader>
            <CardTitle>This Week Summary</CardTitle>
            <CardDescription>
              Your transcription activity this week
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm">Transcriptions</span>
              <span className="font-medium">
                {last7Days.reduce((sum, day) => sum + day.transcriptions, 0)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Minutes Processed</span>
              <span className="font-medium">
                {formatDuration(last7Days.reduce((sum, day) => sum + day.minutesTranscribed, 0) * 60)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Credits Spent</span>
              <span className="font-medium">
                {last7Days.reduce((sum, day) => sum + day.creditsUsed, 0)} credits
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Cost</span>
              <span className="font-medium text-primary">
                ${(last7Days.reduce((sum, day) => sum + day.creditsUsed, 0) * 0.99).toFixed(2)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}