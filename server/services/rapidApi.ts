import fetch from "node-fetch";
import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";

const RAPID_API_KEY = process.env.RAPID_API_KEY;
const RAPID_API_HOST = "social-download-all-in-one.p.rapidapi.com";

interface VideoMetadata {
  title?: string;
  duration?: number;
  author?: string;
}

interface MediaItem {
  url: string;
  quality?: string;
  extension: string;
  type: string; // 'audio' or 'video'
}

interface SocialDownloadResponse {
  url: string;
  source: string; // 'youtube', 'vimeo', 'tiktok', etc.
  author?: string;
  title?: string;
  thumbnail?: string;
  duration?: number;
  medias: MediaItem[];
}

/**
 * Download audio from a video URL using RapidAPI's Social Download All in One service
 */
export async function downloadAudioFromUrl(
  url: string,
  outputPath: string,
): Promise<VideoMetadata | null> {
  try {
    if (!RAPID_API_KEY) {
      throw new Error("RAPID_API_KEY environment variable is required");
    }

    console.log(`[RapidAPI] Processing URL: ${url}`);

    // Step 1: Call the Social Download All in One API
    const response = await fetch(`https://${RAPID_API_HOST}/v1/social/autolink`, {
      method: "POST",
      headers: {
        "x-rapidapi-key": RAPID_API_KEY,
        "x-rapidapi-host": RAPID_API_HOST,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[RapidAPI] API Error: ${response.status} ${response.statusText}`, errorText);
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }

    const apiResponse: SocialDownloadResponse = await response.json();
    console.log(`[RapidAPI] Successfully received response for ${apiResponse.source} video`);

    // Step 2: Validate response structure
    if (!apiResponse.medias || !Array.isArray(apiResponse.medias)) {
      console.error("[RapidAPI] Invalid response structure - no medias array found");
      throw new Error("Invalid API response: missing medias array");
    }

    console.log(`[RapidAPI] Found ${apiResponse.medias.length} media options`);

    // Step 3: Log the medias array for debugging
    console.log(`[RapidAPI] Available medias:`, JSON.stringify(apiResponse.medias.map(m => ({
      type: m.type,
      extension: m.extension,
      quality: m.quality,
      hasUrl: !!m.url
    })), null, 2));

    // Step 4: Find audio media items with flexible matching
    let audioItems = apiResponse.medias.filter(
      (media: MediaItem) => 
        media.type && 
        media.type.toLowerCase().includes('audio') && 
        media.url
    );

    console.log(`[RapidAPI] Found ${audioItems.length} audio-type options`);

    // Step 5: Select the best audio format
    let selectedAudio: MediaItem;

    if (audioItems.length > 0) {
      // Prefer MP3, then M4A, then any other audio format
      selectedAudio = audioItems.find(audio => audio.extension && audio.extension.toLowerCase() === 'mp3') ||
                     audioItems.find(audio => audio.extension && audio.extension.toLowerCase() === 'm4a') ||
                     audioItems.find(audio => audio.extension && audio.extension.toLowerCase().includes('audio')) ||
                     audioItems[0];
      
      console.log(`[RapidAPI] Selected audio format: ${selectedAudio.extension || 'unknown'} (type: ${selectedAudio.type})`);
    } else {
      console.log("[RapidAPI] No audio-type options found, looking for video with audio");
      
      // Fallback: Find video formats that likely contain audio
      const videoItems = apiResponse.medias.filter(
        (media: MediaItem) => 
          media.type && 
          (media.type.toLowerCase().includes('video') || media.type.toLowerCase().includes('mp4')) && 
          media.url
      );

      if (videoItems.length > 0) {
        // Sort by quality (prefer lower quality for faster download when extracting audio)
        const sortedVideoItems = videoItems.sort((a, b) => {
          if (a.quality && b.quality) {
            const qualityA = parseInt(a.quality.replace('p', '')) || 720;
            const qualityB = parseInt(b.quality.replace('p', '')) || 720;
            return qualityA - qualityB; // Ascending order (lower quality first)
          }
          return 0;
        });

        selectedAudio = sortedVideoItems[0];
        console.log(`[RapidAPI] Using video format for audio extraction: ${selectedAudio.extension || 'unknown'} (${selectedAudio.quality || 'unknown quality'})`);
      } else {
        console.log("[RapidAPI] No video options found, using first available media");
        
        // Final fallback: Use the first available media with a valid URL
        const availableItems = apiResponse.medias.filter(media => media.url);
        
        if (availableItems.length === 0) {
          console.error("[RapidAPI] No media items with valid URLs found");
          throw new Error("No downloadable media found in the response");
        }
        
        selectedAudio = availableItems[0];
        console.log(`[RapidAPI] Using first available media: ${selectedAudio.extension || 'unknown'} (type: ${selectedAudio.type})`);
      }
    }

    console.log(`[RapidAPI] Selected format: ${selectedAudio.extension || 'unknown'} (type: ${selectedAudio.type})`);

    // Step 6: Download the selected media file
    if (!outputPath) {
      // If no output path provided, just return metadata for estimation
      return {
        title: apiResponse.title || "Unknown Video",
        duration: apiResponse.duration,
        author: apiResponse.author,
      };
    }

    console.log(`[RapidAPI] Downloading from: ${selectedAudio.url.substring(0, 50)}...`);

    const downloadResponse = await fetch(selectedAudio.url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'audio/*,*/*;q=0.9',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'identity',
        'Range': 'bytes=0-',
        'Referer': url, // Use the original video URL as referer
      },
    });

    if (!downloadResponse.ok) {
      console.error(`[RapidAPI] Download failed with status: ${downloadResponse.status} ${downloadResponse.statusText}`);
      throw new Error(`Failed to download media file: ${downloadResponse.statusText}`);
    }

    if (!downloadResponse.body) {
      throw new Error("Download response body is null");
    }

    // Step 7: Save the file
    const parentDir = path.dirname(outputPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }

    const fileStream = fs.createWriteStream(outputPath);
    await pipeline(downloadResponse.body, fileStream);

    console.log(`[RapidAPI] Successfully saved media to: ${outputPath}`);

    // Step 8: Return metadata
    return {
      title: apiResponse.title || "Video Transcription",
      duration: apiResponse.duration,
      author: apiResponse.author,
    };

  } catch (error) {
    console.error("[RapidAPI] Error downloading media:", error);
    
    // Clean up partial download if it exists
    if (outputPath && fs.existsSync(outputPath)) {
      try {
        fs.unlinkSync(outputPath);
        console.log("[RapidAPI] Cleaned up partial download");
      } catch (cleanupError) {
        console.error("[RapidAPI] Error cleaning up partial download:", cleanupError);
      }
    }
    
    throw error;
  }
}

/**
 * Test function to validate that a URL is supported by the service
 */
export async function validateUrl(url: string): Promise<{ supported: boolean; source?: string }> {
  try {
    if (!RAPID_API_KEY) {
      throw new Error("RAPID_API_KEY environment variable is required");
    }

    const response = await fetch(`https://${RAPID_API_HOST}/v1/social/autolink`, {
      method: "POST",
      headers: {
        "x-rapidapi-key": RAPID_API_KEY,
        "x-rapidapi-host": RAPID_API_HOST,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url }),
    });

    if (!response.ok) {
      return { supported: false };
    }

    const apiResponse: SocialDownloadResponse = await response.json();
    
    return {
      supported: !!(apiResponse.medias && apiResponse.medias.length > 0),
      source: apiResponse.source,
    };

  } catch (error) {
    console.error("[RapidAPI] Error validating URL:", error);
    return { supported: false };
  }
}