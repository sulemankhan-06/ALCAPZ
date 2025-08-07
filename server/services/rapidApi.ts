import fetch from "node-fetch";
import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import https from "https";
import FormData from "form-data";

const RAPID_API_KEY =
  process.env.RAPID_API_KEY ||
  "ade14f5d8dmshb4ebb0bb57332e8p1b9b0cjsn760076d2f7f8";
const RAPID_API_HOST = "social-download-all-in-one.p.rapidapi.com";

interface VideoMetadata {
  title?: string;
  duration?: number;
  author?: string;
}

/**
 * Download and transcribe audio directly from URL using RapidAPI + AssemblyAI
 * This function streams the file directly to AssemblyAI without saving locally
 */
export async function downloadAndTranscribeFromUrl(
  url: string,
): Promise<{ transcriptionId: string; metadata: VideoMetadata }> {
  try {
    console.log(`Processing URL: ${url} for direct transcription`);

    // Step 1: Get video information and download links using RapidAPI
    const options = {
      method: "POST",
      hostname: "social-download-all-in-one.p.rapidapi.com",
      path: "/v1/social/autolink",
      headers: {
        "x-rapidapi-key": RAPID_API_KEY,
        "x-rapidapi-host": RAPID_API_HOST,
        "Content-Type": "application/json",
      },
    };

    const apiResponse = await new Promise<any>((resolve, reject) => {
      const req = https.request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => { chunks.push(chunk); });
        res.on("end", () => {
          const body = Buffer.concat(chunks);
          try { resolve(JSON.parse(body.toString())); }
          catch (error) { reject(new Error(`Failed to parse RapidAPI response: ${error}`)); }
        });
        res.on("error", (error) => { reject(error); });
      });
      req.on("error", (error) => { reject(error); });
      req.write(JSON.stringify({ url }));
      req.end();
    });

    console.log("Response received from RapidAPI");

    // Log the full response structure for debugging
    console.log("Full API Response structure:", {
      hasMedias: !!apiResponse.medias,
      mediasLength: apiResponse.medias?.length || 0,
      hasLinks: !!apiResponse.links,
      linksLength: apiResponse.links?.length || 0,
      hasResult: !!apiResponse.result,
      resultType: typeof apiResponse.result,
      source: apiResponse.source,
      title: apiResponse.title
    });

    // Step 2: Select the best media for transcription
    let medias = [];
    if (apiResponse.medias && Array.isArray(apiResponse.medias)) {
      medias = apiResponse.medias;
      console.log("Using medias array with", medias.length, "items");
    } else if (apiResponse.links && Array.isArray(apiResponse.links)) {
      medias = apiResponse.links;
      console.log("Using links array with", medias.length, "items");
    } else if (apiResponse.result && Array.isArray(apiResponse.result)) {
      medias = apiResponse.result;
      console.log("Using result array with", medias.length, "items");
    } else if (apiResponse.result && typeof apiResponse.result === 'object') {
      // Handle case where result is an object with formats or other properties
      if (apiResponse.result.formats && Array.isArray(apiResponse.result.formats)) {
        medias = apiResponse.result.formats;
        console.log("Using result.formats array with", medias.length, "items");
      } else if (apiResponse.result.url) {
        // Single URL in result
        medias = [apiResponse.result];
        console.log("Using single URL from result");
      }
    }

    console.log("Available media items:", medias.map((m: any) => ({
      type: m.type,
      url: m.url ? m.url.substring(0, 50) + '...' : 'no url',
      extension: m.extension,
      formatId: m.formatId,
      quality: m.quality
    })));

    // Prefer audio files, then video with audio
    let selectedMedia = null;
    const audioCandidates = medias.filter((media: any) =>
      media.url &&
      typeof media.url === "string" &&
      (media.type && media.type.toLowerCase().includes("audio")) ||
      (media.mimeType && media.mimeType.toLowerCase().includes("audio")) ||
      (media.extension && ["mp3", "m4a", "aac", "wav", "flac"].includes(media.extension.toLowerCase()))
    );

    console.log("Audio candidates found:", audioCandidates.length);

    if (audioCandidates.length > 0) {
      selectedMedia = audioCandidates[0];
      console.log("Selected audio media:", selectedMedia.type || selectedMedia.extension);
    } else {
      const videoCandidates = medias.filter((media: any) =>
        media.url &&
        typeof media.url === "string" &&
        (media.type && media.type.toLowerCase().includes("video")) ||
        (media.mimeType && media.mimeType.toLowerCase().includes("video")) ||
        (media.extension && ["mp4", "mov", "webm", "avi"].includes(media.extension.toLowerCase()))
      );

      console.log("Video candidates found:", videoCandidates.length);

      if (videoCandidates.length > 0) {
        selectedMedia = videoCandidates[0];
        console.log("Selected video media:", selectedMedia.type || selectedMedia.extension);
      }
    }

    // Final fallback: any valid media URL
    if (!selectedMedia && medias.length > 0) {
      selectedMedia = medias.find((media: any) => media.url && typeof media.url === "string");
      console.log("Using fallback media:", selectedMedia ? "found" : "not found");
    }

    if (!selectedMedia) {
      console.error("No suitable audio or video file found in medias array. Full medias array:", JSON.stringify(medias, null, 2));
      throw new Error("No suitable audio or video file found in the provided URL.");
    }

    console.log("Selected media for transcription:", {
      type: selectedMedia.type,
      url: selectedMedia.url.substring(0, 100) + '...',
      extension: selectedMedia.extension,
      formatId: selectedMedia.formatId
    });

    // Step 3: Stream directly to AssemblyAI
    console.log("Streaming file directly to AssemblyAI...");
    
    const transcriptionId = await streamToAssemblyAI(selectedMedia.url);
    
    const metadata: VideoMetadata = {
      title: apiResponse.title || selectedMedia.title || "Video Transcription",
      duration: apiResponse.duration || selectedMedia.duration,
      author: apiResponse.author || selectedMedia.author,
    };

    return { transcriptionId, metadata };
  } catch (error) {
    console.error("Error in direct transcription:", error);
    throw error;
  }
}

/**
 * Stream a file directly from URL to AssemblyAI without saving locally
 */
async function streamToAssemblyAI(fileUrl: string): Promise<string> {
  const ASSEMBLY_AI_API_KEY = process.env.ASSEMBLY_AI_API_KEY;
  const ASSEMBLY_AI_API_URL = "https://api.assemblyai.com/v2";

  if (!ASSEMBLY_AI_API_KEY) {
    throw new Error("AssemblyAI API key is missing. Please set the ASSEMBLY_AI_API_KEY environment variable.");
  }

  try {
    // Step 1: Get the file stream from the URL with proper headers
    console.log("Fetching file from URL for streaming...");
    const fileResponse = await fetch(fileUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'audio/*, video/*, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'video',
        'Sec-Fetch-Mode': 'no-cors',
        'Sec-Fetch-Site': 'cross-site',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });
    
    if (!fileResponse.ok) {
      throw new Error(`Failed to fetch file: ${fileResponse.statusText}`);
    }

    if (!fileResponse.body) {
      throw new Error("File response body is null");
    }

    // Step 2: Upload directly to AssemblyAI
    console.log("Uploading file stream to AssemblyAI...");
    const uploadResponse = await fetch(`${ASSEMBLY_AI_API_URL}/upload`, {
      method: "POST",
      headers: {
        "authorization": ASSEMBLY_AI_API_KEY,
        "content-type": "application/octet-stream",
      },
      body: fileResponse.body, // Stream directly
    });

    if (!uploadResponse.ok) {
      throw new Error(`Failed to upload to AssemblyAI: ${uploadResponse.statusText}`);
    }

    const uploadData = await uploadResponse.json();
    const uploadUrl = uploadData.upload_url;
    console.log("File uploaded successfully to AssemblyAI");

    // Step 3: Submit transcription request
    console.log("Submitting transcription request...");
    const transcriptionResponse = await fetch(`${ASSEMBLY_AI_API_URL}/transcript`, {
      method: "POST",
      headers: {
        "authorization": ASSEMBLY_AI_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        audio_url: uploadUrl,
        language_detection: true,
        punctuate: true,
        format_text: true,
      }),
    });

    if (!transcriptionResponse.ok) {
      const errorDetails = await transcriptionResponse.text();
      throw new Error(`Failed to submit transcription: ${transcriptionResponse.statusText} - ${errorDetails}`);
    }

    const transcriptionData = await transcriptionResponse.json();
    console.log("Transcription request submitted successfully");
    
    return transcriptionData.id;
  } catch (error) {
    console.error("Error streaming to AssemblyAI:", error);
    throw error;
  }
}

// Keep the old function for backward compatibility if needed
export async function downloadAudioFromUrl(
  url: string,
  outputPath: string,
): Promise<VideoMetadata | null> {
  // This function is kept for backward compatibility
  // but the new downloadAndTranscribeFromUrl should be used instead
  console.warn("downloadAudioFromUrl is deprecated. Use downloadAndTranscribeFromUrl instead.");
  
  try {
    const result = await downloadAndTranscribeFromUrl(url);
    
    // Create a dummy file for backward compatibility
    fs.writeFileSync(outputPath, "dummy");
    
    return result.metadata;
  } catch (error) {
    console.error("Error in downloadAudioFromUrl:", error);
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

    const options = {
      method: "POST",
      hostname: "social-download-all-in-one.p.rapidapi.com",
      path: "/v1/social/autolink",
      headers: {
        "x-rapidapi-key": RAPID_API_KEY,
        "x-rapidapi-host": RAPID_API_HOST,
        "Content-Type": "application/json",
      },
    };

    const apiResponse = await new Promise<any>((resolve, reject) => {
      const req = https.request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => { chunks.push(chunk); });
        res.on("end", () => {
          const body = Buffer.concat(chunks);
          try { resolve(JSON.parse(body.toString())); }
          catch (error) { reject(new Error(`Failed to parse RapidAPI response: ${error}`)); }
        });
        res.on("error", (error) => { reject(error); });
      });
      req.on("error", (error) => { reject(error); });
      req.write(JSON.stringify({ url }));
      req.end();
    });
    
    // Check for available media in multiple formats
    let hasMedia = false;
    if (apiResponse.medias && Array.isArray(apiResponse.medias) && apiResponse.medias.length > 0) {
      hasMedia = true;
    } else if (apiResponse.links && Array.isArray(apiResponse.links) && apiResponse.links.length > 0) {
      hasMedia = true;
    } else if (apiResponse.result && Array.isArray(apiResponse.result) && apiResponse.result.length > 0) {
      hasMedia = true;
    } else if (apiResponse.result && typeof apiResponse.result === 'object' && apiResponse.result.url) {
      hasMedia = true;
    }
    
    return {
      supported: hasMedia,
      source: apiResponse.source,
    };

  } catch (error) {
    console.error("[RapidAPI] Error validating URL:", error);
    return { supported: false };
  }
}