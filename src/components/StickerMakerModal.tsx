import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Upload, Camera, RotateCcw, Send, BookmarkPlus, ZoomIn, Sparkles, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export type StickerShape = 'circle' | 'rounded' | 'heart' | 'star' | 'burst';

interface StickerMakerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveSticker: (stickerDataUrl: string, label?: string) => Promise<void>;
  onSaveAndSendSticker: (stickerDataUrl: string, label?: string) => Promise<void>;
  profilePhotoUrl?: string | null;
}

const BORDER_COLORS = [
  { id: 'white', label: 'White', value: '#ffffff' },
  { id: 'cream', label: 'Cream', value: '#fef3c7' },
  { id: 'mint', label: 'Mint', value: '#a7f3d0' },
  { id: 'sky', label: 'Sky', value: '#bae6fd' },
  { id: 'none', label: 'None', value: 'transparent' },
];

const SHAPES: { id: StickerShape; label: string }[] = [
  { id: 'circle', label: 'Circle' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'burst', label: 'Burst' },
];

function drawShapePath(
  ctx: CanvasRenderingContext2D,
  shape: StickerShape,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    const size = radius * 1.85;
    const x = cx - size / 2;
    const y = cy - size / 2;
    const r = radius * 0.36;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + size - r, y);
    ctx.quadraticCurveTo(x + size, y, x + size, y + r);
    ctx.lineTo(x + size, y + size - r);
    ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
    ctx.lineTo(x + r, y + size);
    ctx.quadraticCurveTo(x, y + size, x, y + size - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  } else if (shape === 'heart') {
    const topCurveHeight = radius * 0.3;
    const w = radius * 1.9;
    const h = radius * 1.85;
    const x = cx;
    const y = cy - h * 0.42;
    ctx.moveTo(x, y + topCurveHeight);
    ctx.bezierCurveTo(x, y, x - w / 2, y, x - w / 2, y + topCurveHeight);
    ctx.bezierCurveTo(
      x - w / 2,
      y + (h + topCurveHeight) / 2,
      x,
      y + (h + topCurveHeight) / 1.4,
      x,
      y + h
    );
    ctx.bezierCurveTo(
      x,
      y + (h + topCurveHeight) / 1.4,
      x + w / 2,
      y + (h + topCurveHeight) / 2,
      x + w / 2,
      y + topCurveHeight
    );
    ctx.bezierCurveTo(x + w / 2, y, x, y, x, y + topCurveHeight);
  } else if (shape === 'star') {
    const spikes = 5;
    const outerRadius = radius * 1.05;
    const innerRadius = radius * 0.56;
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.moveTo(cx, cy - outerRadius);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
      rot += step;
    }
    ctx.lineTo(cx, cy - outerRadius);
  } else if (shape === 'burst') {
    const points = 12;
    const outerRadius = radius * 1.02;
    const innerRadius = radius * 0.82;
    for (let i = 0; i < points * 2; i++) {
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

export function StickerMakerModal({
  isOpen,
  onClose,
  onSaveSticker,
  onSaveAndSendSticker,
  profilePhotoUrl,
}: StickerMakerModalProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [shape, setShape] = useState<StickerShape>('circle');
  const [borderColor, setBorderColor] = useState<string>('#ffffff');
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [caption, setCaption] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; startOffsetX: number; startOffsetY: number }>({
    x: 0,
    y: 0,
    startOffsetX: 0,
    startOffsetY: 0,
  });

  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    setIsCameraOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setErrorMsg(null);
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  useEffect(() => {
    if (!imageSrc) {
      setLoadedImage(null);
      return;
    }
    const img = new Image();
    if (!imageSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      setLoadedImage(img);
      setErrorMsg(null);
    };
    img.onerror = () => {
      setErrorMsg('Could not load that image. Please upload a photo from your device or use the camera.');
      setLoadedImage(null);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  const renderStickerToCanvas = useCallback(
    (canvas: HTMLCanvasElement, size: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx || !loadedImage) return;

      canvas.width = size;
      canvas.height = size;
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const hasBorder = borderColor !== 'transparent';
      const borderWidth = hasBorder ? Math.round(size * 0.045) : 0;
      const radius = size * 0.43;

      // Subtle sticker drop shadow
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
      ctx.shadowBlur = size * 0.04;
      ctx.shadowOffsetY = size * 0.015;

      // Draw die-cut outer sticker backing
      if (hasBorder) {
        drawShapePath(ctx, shape, cx, cy, radius);
        ctx.fillStyle = borderColor;
        ctx.fill();
        ctx.lineWidth = borderWidth * 2;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = borderColor;
        ctx.stroke();
      } else {
        drawShapePath(ctx, shape, cx, cy, radius);
        ctx.fillStyle = 'rgba(0,0,0,0.01)';
        ctx.fill();
      }
      ctx.restore();

      // Clip to shape and draw image
      ctx.save();
      drawShapePath(ctx, shape, cx, cy, radius);
      ctx.clip();

      const imgAspect = loadedImage.width / loadedImage.height;
      const baseSize = radius * 2.15;
      let drawW = baseSize;
      let drawH = baseSize;
      if (imgAspect > 1) {
        drawW = baseSize * imgAspect;
      } else {
        drawH = baseSize / imgAspect;
      }

      drawW *= zoom;
      drawH *= zoom;

      const scaleRatio = size / 280;
      const dx = cx - drawW / 2 + offset.x * scaleRatio;
      const dy = cy - drawH / 2 + offset.y * scaleRatio;

      ctx.drawImage(loadedImage, dx, dy, drawW, drawH);
      ctx.restore();

      // Re-stroke clean crisp inner edge of border over image seam
      if (hasBorder) {
        ctx.save();
        drawShapePath(ctx, shape, cx, cy, radius);
        ctx.lineWidth = borderWidth;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = borderColor;
        ctx.stroke();
        ctx.restore();
      }

      // Optional sticker caption
      const trimmed = caption.trim();
      if (trimmed) {
        ctx.save();
        const fontSize = Math.round(size * 0.125);
        ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const textY = size * 0.82;
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, Math.round(size * 0.032));
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(trimmed, cx, textY, size * 0.82);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(trimmed, cx, textY, size * 0.82);
        ctx.restore();
      }
    },
    [loadedImage, shape, borderColor, zoom, offset, caption]
  );

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (!loadedImage) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = 280;
        canvas.height = 280;
        ctx.clearRect(0, 0, 280, 280);
      }
      return;
    }
    renderStickerToCanvas(canvas, 280);
  }, [loadedImage, renderStickerToCanvas]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setImageSrc(reader.result);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openCamera = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setErrorMsg('Camera permission was denied. Please allow camera access or upload a photo.');
      } else {
        setErrorMsg('Camera is unavailable. Try uploading a photo from your device.');
      }
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const tempCanvas = document.createElement('canvas');
    const side = Math.min(video.videoWidth, video.videoHeight);
    tempCanvas.width = 640;
    tempCanvas.height = 640;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;

    const sx = (video.videoWidth - side) / 2;
    const sy = (video.videoHeight - side) / 2;
    // Mirror selfie horizontally so it matches preview
    ctx.translate(640, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, side, side, 0, 0, 640, 640);

    setImageSrc(tempCanvas.toDataURL('image/png'));
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    stopCamera();
  };

  const exportStickerDataUrl = (): string => {
    const offscreen = document.createElement('canvas');
    renderStickerToCanvas(offscreen, 320);

    let dataUrl = offscreen.toDataURL('image/webp', 0.88);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = offscreen.toDataURL('image/png');
    }

    if (dataUrl.length > 360000) {
      renderStickerToCanvas(offscreen, 240);
      dataUrl = offscreen.toDataURL('image/webp', 0.8);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = offscreen.toDataURL('image/png');
      }
    }
    return dataUrl;
  };

  const handleSave = async (andSend: boolean) => {
    if (!loadedImage || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const dataUrl = exportStickerDataUrl();
      if (andSend) {
        await onSaveAndSendSticker(dataUrl, caption.trim() || undefined);
      } else {
        await onSaveSticker(dataUrl, caption.trim() || undefined);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save sticker. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: Math.max(-140, Math.min(140, dragStartRef.current.startOffsetX + dx)),
      y: Math.max(-140, Math.min(140, dragStartRef.current.startOffsetY + dy)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[1000] flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 md:p-4">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          className="w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Sparkles size={18} />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 leading-tight">Create Photo Sticker</h2>
                <p className="text-xs text-slate-500">Pick a picture, crop shape, and send</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
              aria-label="Close sticker maker"
            >
              <X size={20} />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Source Picker Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Upload size={16} />
                <span>Upload Photo</span>
              </button>
              <button
                type="button"
                onClick={isCameraOpen ? stopCamera : openCamera}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  isCameraOpen
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <Camera size={16} />
                <span>{isCameraOpen ? 'Close Camera' : 'Take Photo'}</span>
              </button>
              {profilePhotoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setImageSrc(profilePhotoUrl);
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="col-span-2 sm:col-span-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <img
                    src={profilePhotoUrl}
                    alt="Profile"
                    className="w-5 h-5 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <span>My Photo</span>
                </button>
              )}
            </div>

            {/* Preview / Camera Stage */}
            <div className="flex flex-col items-center">
              {isCameraOpen ? (
                <div className="relative w-[280px] h-[280px] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-inner flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover -scale-x-100"
                  />
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 min-h-[44px] px-5 py-2 rounded-full bg-wa-green text-white font-semibold text-xs shadow-lg hover:bg-wa-teal transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    <Camera size={16} />
                    <span>Capture</span>
                  </button>
                </div>
              ) : (
                <div
                  className="relative w-[280px] h-[280px] rounded-2xl border border-slate-200 overflow-hidden flex items-center justify-center"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                    backgroundColor: '#ffffff',
                  }}
                >
                  {loadedImage ? (
                    <>
                      <canvas
                        ref={previewCanvasRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        className="w-[280px] h-[280px] touch-none cursor-grab active:cursor-grabbing"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setZoom(1);
                          setOffset({ x: 0, y: 0 });
                        }}
                        className="absolute top-2.5 right-2.5 min-w-[36px] min-h-[36px] p-2 rounded-full bg-white/90 text-slate-700 border border-slate-200 shadow-sm hover:bg-white transition-colors"
                        title="Reset position"
                      >
                        <RotateCcw size={14} />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-500 hover:text-slate-800 transition-colors"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-600">
                        <Upload size={24} />
                      </div>
                      <span className="text-sm font-medium text-slate-700">Choose a picture to start</span>
                      <span className="text-xs text-slate-500">Drag to position and pick a shape</span>
                    </button>
                  )}
                </div>
              )}

              {loadedImage && !isCameraOpen && (
                <p className="text-[11px] text-slate-500 mt-2">Drag image to adjust framing</p>
              )}
            </div>

            {/* Controls */}
            {loadedImage && !isCameraOpen && (
              <div className="space-y-4">
                {/* Zoom */}
                <div className="flex items-center gap-3">
                  <ZoomIn size={16} className="text-slate-500 shrink-0" />
                  <input
                    type="range"
                    min="0.8"
                    max="3"
                    step="0.05"
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    className="flex-1 accent-emerald-600 h-2 cursor-pointer"
                    aria-label="Zoom picture"
                  />
                  <span className="text-xs font-medium text-slate-600 tabular-nums w-10 text-right">
                    {zoom.toFixed(1)}x
                  </span>
                </div>

                {/* Shape Selector */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Cutout Shape</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {SHAPES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setShape(s.id)}
                        className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          shape === s.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Border & Text Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Outline</label>
                    <div className="flex items-center gap-2">
                      {BORDER_COLORS.map((c) => {
                        const active = borderColor === c.value;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setBorderColor(c.value)}
                            title={c.label}
                            className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-transform ${
                              active ? 'border-emerald-600 scale-110' : 'border-slate-300'
                            }`}
                            style={{
                              backgroundColor: c.value === 'transparent' ? '#f8fafc' : c.value,
                            }}
                          >
                            {c.value === 'transparent' ? (
                              <span className="text-[10px] font-medium text-slate-500">Off</span>
                            ) : active ? (
                              <Check size={14} className="text-emerald-700" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="sticker-caption" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Sticker Text (Optional)
                    </label>
                    <input
                      id="sticker-caption"
                      type="text"
                      maxLength={24}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="e.g. LOL, HI!"
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:bg-white transition-colors"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={!loadedImage || isSubmitting}
              onClick={() => handleSave(false)}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <BookmarkPlus size={18} />
              <span>Save Sticker</span>
            </button>
            <button
              type="button"
              disabled={!loadedImage || isSubmitting}
              onClick={() => handleSave(true)}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-wa-green hover:bg-wa-teal disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
            >
              <Send size={18} />
              <span>{isSubmitting ? 'Saving...' : 'Save & Send'}</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
