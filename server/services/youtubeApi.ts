import fetch from "node-fetch";
import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import { v4 as uuidv4 } from "uuid";

const RAPID_API_KEY = process.env.RAPID_API_KEY;
const RAPID_API_HOST = "youtube-video-mp3-downloader-api.p.rapidapi.com";

interface VideoMetadata {
  title?: string;
  duration?: number;
  author?: string;
  filePath: string;
}

interface MediaItem {
  type: string;
  url: string;
  ext: string;
}

/**
 * Check if a URL is a YouTube URL
 */
export function isYouTubeUrl(url: string): boolean {
  const youtubePatterns = [
    /^https?:\/\/(www\.)?youtube\.com\/watch\?v=/,
    /^https?:\/\/(www\.)?youtu\.be\//,
    /^https?:\/\/(www\.)?youtube\.com\/embed\//,
    /^https?:\/\/(www\.)?youtube\.com\/v\//,
    /^https?:\/\/(www\.)?m\.youtube\.com\/watch\?v=/
  ];
  
  return youtubePatterns.some(pattern => pattern.test(url));
}

/**
 * Download audio from YouTube URL using the external API
 */
export async function downloadYouTubeAudio(url: string): Promise<VideoMetadata> {
  if (!RAPID_API_KEY) {
    throw new Error('RAPID_API_KEY environment variable is required for YouTube downloads');
  }

  try {
    console.log(`Attempting to download YouTube video using external API: ${url}`);
    
    // Step 1: Get video information and download links from the external API
    const apiUrl = `https://${RAPID_API_HOST}/download?url=${encodeURIComponent(url)}`;
    
    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'x-rapidapi-host': RAPID_API_HOST,
        'x-rapidapi-key': RAPID_API_KEY,
      }
    });

    if (!response.ok) {
      throw new Error(`External API request failed: ${response.status} ${response.statusText}`);
    }

    const apiResponse = await response.json() as any;
    console.log('Response received from YouTube external API');

    // Step 2: Extract media items from the "medias" key
    if (!apiResponse.medias || !Array.isArray(apiResponse.medias)) {
      throw new Error('No media items found in API response');
    }

    const medias: MediaItem[] = apiResponse.medias;
    console.log(`Found ${medias.length} media items`);

    // Step 3: Find audio items
    const audioItems = medias.filter(media => 
      media.type === 'audio' && media.url && media.ext
    );

    if (audioItems.length === 0) {
      throw new Error('No audio items found in the response');
    }

    console.log(`Found ${audioItems.length} audio items`);

    // Step 4: Prefer m4a format, otherwise use any available audio format
    let selectedAudio = audioItems.find(audio => audio.ext === 'm4a');
    if (!selectedAudio) {
      selectedAudio = audioItems[0]; // Use first available audio format
    }

    console.log(`Selected audio format: ${selectedAudio.ext}`);

    // Step 5: Download the audio file
    const fileId = uuidv4();
    const uploadsDir = path.join(process.cwd(), 'uploads');
    
    // Ensure uploads directory exists
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    
    const outputPath = path.join(uploadsDir, `${fileId}.${selectedAudio.ext}`);

    console.log(`Downloading audio from: ${selectedAudio.url.substring(0, 50)}...`);
    
    const audioResponse = await fetch(selectedAudio.url);
    
    if (!audioResponse.ok) {
      throw new Error(`Failed to download audio file: ${audioResponse.statusText}`);
    }

    if (!audioResponse.body) {
      throw new Error('Audio response body is null');
    }

    // Save the file
    const fileStream = fs.createWriteStream(outputPath);
    await pipeline(audioResponse.body, fileStream);

    console.log(`Audio file saved to ${outputPath}`);

    // Return metadata
    return {
      title: apiResponse.title || "YouTube Video",
      duration: apiResponse.duration,
      author: apiResponse.author || apiResponse.channel,
      filePath: outputPath
    };

  } catch (error) {
    console.error('Error downloading YouTube audio via external API:', error);
    throw error;
  }
}