import React, { useEffect, useRef, useState } from "react";
import { requiresAuthenticatedImageFetch } from "../services/api";
import { acquireImage } from "../services/imageLoader";
const facePositionCache = new Map();
const MAX_POSITION_CACHE_ENTRIES = 512;

function cachePosition(src, position) {
  facePositionCache.delete(src);
  facePositionCache.set(src, position);
  if(facePositionCache.size > MAX_POSITION_CACHE_ENTRIES){
    facePositionCache.delete(facePositionCache.keys().next().value);
  }
}

function getFallbackPosition(image) {
  const { naturalWidth, naturalHeight } = image;

  if(!naturalWidth || !naturalHeight){
    return "50% 35%";
  }

  const ratio = naturalHeight / naturalWidth;

  if(ratio > 1.18){
    return "50% 0%";
  }

  if(ratio > 0.95){
    return "50% 12%";
  }

  return "50% 32%";
}

function getFacePosition(face, image) {
  const box = face.boundingBox;
  const x = ((box.x + box.width / 2) / image.naturalWidth) * 100;
  const y = ((box.y + box.height / 2) / image.naturalHeight) * 100;

  return `${Math.min(92, Math.max(8, x)).toFixed(1)}% ${Math.min(92, Math.max(8, y)).toFixed(1)}%`;
}

function SmartImage({ src, alt, className = "", style, loading = "lazy", decoding = "async", detectFaces = true, onLoad, onError, onBlobReady, onPositionReady, ...props }) {
  const [objectPosition, setObjectPosition] = useState(facePositionCache.get(src) || "50% 35%");
  const [authenticatedImage, setAuthenticatedImage] = useState({src:"", url:""});
  const [visibleAuthenticatedSrc, setVisibleAuthenticatedSrc] = useState("");
  const imageRef = useRef(null);
  const onBlobReadyRef = useRef(onBlobReady);
  const onErrorRef = useRef(onError);

  useEffect(()=>{
    onBlobReadyRef.current = onBlobReady;
    onErrorRef.current = onError;
  }, [onBlobReady, onError]);

  useEffect(()=>{
    if(!requiresAuthenticatedImageFetch(src) || loading === "eager"){
      return () => {};
    }

    const image = imageRef.current;

    if(!image || !("IntersectionObserver" in window)){
      const fallbackId = window.setTimeout(()=>setVisibleAuthenticatedSrc(src), 0);
      return () => window.clearTimeout(fallbackId);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if(entry.isIntersecting){
        setVisibleAuthenticatedSrc(src);
        observer.disconnect();
      }
    }, {
      rootMargin:"420px 0px"
    });

    observer.observe(image);

    return () => observer.disconnect();
  }, [loading, src]);

  useEffect(()=>{
    let active = true;

    if(!requiresAuthenticatedImageFetch(src) || (loading !== "eager" && visibleAuthenticatedSrc !== src)){
      return () => {};
    }

    const request = acquireImage(src, {priority:loading === "eager"});
    request.promise
      .then(({url, blob})=>{
        if(active){
          onBlobReadyRef.current?.(blob);
          setAuthenticatedImage({src, url});
        }
      })
      .catch(error=>{
        if(active){
          setAuthenticatedImage({src, url:""});
          onErrorRef.current?.(error);
        }
      });

    return () => {
      active = false;

      request.release();
    };
  }, [loading, src, visibleAuthenticatedSrc]);

  const resolvedSrc = requiresAuthenticatedImageFetch(src)
    ? (authenticatedImage.src === src ? authenticatedImage.url : "")
    : src;

  const handleLoad = async (event) => {
    const image = event.currentTarget;
    const fallbackPosition = getFallbackPosition(image);

    onLoad?.(event);

    if(facePositionCache.has(src)){
      const cachedPosition = facePositionCache.get(src);
      setObjectPosition(cachedPosition);
      onPositionReady?.(cachedPosition);
      return;
    }

    setObjectPosition(fallbackPosition);

    try{
      if(!detectFaces || !("FaceDetector" in window)){
        cachePosition(src, fallbackPosition);
        onPositionReady?.(fallbackPosition);
        return;
      }

      const detector = new window.FaceDetector({
        fastMode:true,
        maxDetectedFaces:6
      });
      const faces = await detector.detect(image);

      if(!faces.length){
        cachePosition(src, fallbackPosition);
        onPositionReady?.(fallbackPosition);
        return;
      }

      const mainFace = faces.reduce((largest, face) => {
        const largestArea = largest.boundingBox.width * largest.boundingBox.height;
        const faceArea = face.boundingBox.width * face.boundingBox.height;
        return faceArea > largestArea ? face : largest;
      }, faces[0]);
      const detectedPosition = getFacePosition(mainFace, image);

      cachePosition(src, detectedPosition);
      setObjectPosition(detectedPosition);
      onPositionReady?.(detectedPosition);
    }catch{
      cachePosition(src, fallbackPosition);
      setObjectPosition(fallbackPosition);
      onPositionReady?.(fallbackPosition);
    }
  };

  return (
    <img
      ref={imageRef}
      src={resolvedSrc || undefined}
      alt={alt}
      loading={loading}
      decoding={decoding}
      className={`smart-image ${className}`.trim()}
      style={{
        ...style,
        objectPosition
      }}
      onLoad={handleLoad}
      onError={onError}
      {...props}
    />
  );
}

export default SmartImage;
