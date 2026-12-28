import { useCallback, useEffect, useRef, useState } from "react";
import { getDeviceProfile } from "../settings";
import "./ClickSpark.css";

const ClickSpark = ({
  disabled = false,
  sparkColor = "#fff",
  sparkSize = 10,
  sparkRadius = 15,
  sparkCount = 8,
  duration = 400,
  easing = "ease-out",
  extraScale = 1,
  children
}) => {
  const canvasRef = useRef(null);
  const sparksRef = useRef([]);
  const requestDraw = useRef(null);
  const reduceMotionRef = useRef(false);
  const [mobile, setMobile] = useState(() => getDeviceProfile() === "mobile");
  const sparkDisabled = disabled || mobile;

  useEffect(() => {
    const updateDeviceProfile = () => {
      setMobile(getDeviceProfile() === "mobile");
    };

    updateDeviceProfile();
    window.addEventListener("resize", updateDeviceProfile);
    window.addEventListener("orientationchange", updateDeviceProfile);

    return () => {
      window.removeEventListener("resize", updateDeviceProfile);
      window.removeEventListener("orientationchange", updateDeviceProfile);
    };
  }, []);

  useEffect(() => {
    if(sparkDisabled){
      sparksRef.current = [];
      return undefined;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => {
      reduceMotionRef.current = mediaQuery.matches;
      if(mediaQuery.matches){
        sparksRef.current = [];
      }
    };

    updateMotionPreference();
    mediaQuery.addEventListener("change", updateMotionPreference);

    return () => {
      mediaQuery.removeEventListener("change", updateMotionPreference);
    };
  }, [sparkDisabled]);

  useEffect(() => {
    if(sparkDisabled){
      return undefined;
    }

    const canvas = canvasRef.current;
    if(!canvas){
      return undefined;
    }

    let resizeTimeout;

    const resizeCanvas = () => {
      const width = window.innerWidth || document.documentElement.clientWidth || 1;
      const height = window.innerHeight || document.documentElement.clientHeight || 1;
      const pixelRatio = window.devicePixelRatio || 1;
      const nextWidth = Math.max(1, Math.round(width * pixelRatio));
      const nextHeight = Math.max(1, Math.round(height * pixelRatio));

      if(canvas.width !== nextWidth || canvas.height !== nextHeight){
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }

      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    const handleResize = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = window.setTimeout(resizeCanvas, 100);
    };

    resizeCanvas();
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      clearTimeout(resizeTimeout);
    };
  }, [sparkDisabled]);

  const easeFunc = useCallback(
    (time) => {
      switch(easing){
        case "linear":
          return time;
        case "ease-in":
          return time * time;
        case "ease-in-out":
          return time < 0.5 ? 2 * time * time : -1 + (4 - 2 * time) * time;
        default:
          return time * (2 - time);
      }
    },
    [easing]
  );

  useEffect(() => {
    if(sparkDisabled){
      return undefined;
    }

    const canvas = canvasRef.current;
    if(!canvas){
      return undefined;
    }

    const context = canvas.getContext("2d");
    let animationId;

    const draw = (timestamp) => {
      context.clearRect(0, 0, canvas.width, canvas.height);

      if(!reduceMotionRef.current){
        const pixelRatio = window.devicePixelRatio || 1;

        sparksRef.current = sparksRef.current.filter((spark) => {
          const elapsed = timestamp - spark.startTime;
          if(elapsed >= duration){
            return false;
          }

          const progress = elapsed / duration;
          const eased = easeFunc(progress);
          const distance = eased * sparkRadius * extraScale * pixelRatio;
          const lineLength = sparkSize * (1 - eased) * pixelRatio;
          const x1 = spark.x + distance * Math.cos(spark.angle);
          const y1 = spark.y + distance * Math.sin(spark.angle);
          const x2 = spark.x + (distance + lineLength) * Math.cos(spark.angle);
          const y2 = spark.y + (distance + lineLength) * Math.sin(spark.angle);

          context.strokeStyle = sparkColor;
          context.lineWidth = 2 * pixelRatio;
          context.lineCap = "round";
          context.beginPath();
          context.moveTo(x1, y1);
          context.lineTo(x2, y2);
          context.stroke();

          return true;
        });
      }

      animationId = sparksRef.current.length ? requestAnimationFrame(draw) : null;
    };

    requestDraw.current = ()=>{
      if(!animationId){ animationId = requestAnimationFrame(draw); }
    };

    return () => {
      requestDraw.current = null;
      cancelAnimationFrame(animationId);
      context.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [sparkDisabled, sparkColor, sparkSize, sparkRadius, duration, easeFunc, extraScale]);

  const createSpark = useCallback((clientX, clientY) => {
    const canvas = canvasRef.current;
    if(sparkDisabled || !canvas || reduceMotionRef.current){
      return;
    }

    const pixelRatio = window.devicePixelRatio || 1;
    const x = clientX * pixelRatio;
    const y = clientY * pixelRatio;
    const now = performance.now();

    const newSparks = Array.from({ length:sparkCount }, (_, index) => ({
      x,
      y,
      angle:(2 * Math.PI * index) / sparkCount,
      startTime:now
    }));

    sparksRef.current.push(...newSparks);
    requestDraw.current?.();
  }, [sparkDisabled, sparkCount]);

  useEffect(() => {
    if(sparkDisabled){
      return undefined;
    }

    const handlePointerDown = (event) => {
      if(event.button && event.button !== 0){
        return;
      }

      if(event.pointerType && event.isPrimary === false){
        return;
      }

      createSpark(event.clientX, event.clientY);
    };

    window.addEventListener("pointerdown", handlePointerDown, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [sparkDisabled, createSpark]);

  return (
    <div className="click-spark">
      {!sparkDisabled && <canvas ref={canvasRef} className="click-spark-canvas" aria-hidden="true" />}
      {children}
    </div>
  );
};

export default ClickSpark;
