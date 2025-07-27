import React, { useEffect, useRef } from "react";

interface VideoPlayerProps {
  src: string;
  title?: string;
}

export default function VideoPlayer({ src, title }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // Set focus to the video player when it mounts
    if (videoRef.current) {
      videoRef.current.focus();
    }
  }, []);

  return (
    <div className="w-full flex flex-col rounded-lg overflow-hidden border border-gray-800">
      <div className="w-full pb-[56.25%] relative bg-black">
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full"
          controls
          autoPlay
          controlsList="nodownload"
          playsInline
        >
          <source src={src} type="video/mp4" />
          Your browser does not support the video tag.
        </video>
      </div>
      {title && (
        <div className="bg-card p-3">
          <h3 className="text-sm font-medium text-white">{title}</h3>
        </div>
      )}
    </div>
  );
}