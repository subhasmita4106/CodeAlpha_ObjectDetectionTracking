import React, { useState, DragEvent, ChangeEvent } from 'react';
import { SystemConfig } from '../types';

interface SettingsViewProps {
  config: SystemConfig;
  setConfig: React.Dispatch<React.SetStateAction<SystemConfig>>;
  setActiveStreamId: (id: 'webcam' | 'local' | 'ip_camera') => void;
  setActiveStreamName: (name: string) => void;
  onImageUploaded: (url: string) => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({
  config,
  setConfig,
  setActiveStreamId,
  setActiveStreamName,
  onImageUploaded,
}) => {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, or WEBP).');
      return;
    }
    setError(null);
    const url = URL.createObjectURL(file);
    setActiveStreamId('local');
    setActiveStreamName(file.name);
    onImageUploaded(url);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
    e.target.value = ''; // allows re-selecting the same file
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  };

  const onDragLeave = () => setDragging(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const useWebcam = () => {
    setActiveStreamId('webcam');
    setActiveStreamName('Integrated Webcam');
  };

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-8">
      <header>
        <h1 className="text-xl font-bold tracking-wide text-white">Settings</h1>
        <p className="text-sm text-slate-400">Input source and detection parameters</p>
      </header>

      {/* Model info */}
      <section className="glass-hud rounded-lg p-4 space-y-2">
        <h2 className="text-sm font-semibold text-cyan-300 uppercase tracking-wider">Detection Model</h2>
        <p className="text-white font-medium">YOLOv8n (ONNX Runtime Web)</p>
        <p className="text-xs text-slate-400">
          Runs in the browser. Detects the 80 COCO object classes only (for example: person, car, dog,
          chair, bottle). It is not a weapon or security-threat detector.
        </p>
      </section>

      {/* Confidence threshold */}
      <section className="glass-hud rounded-lg p-4 space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="text-sm font-semibold text-cyan-300 uppercase tracking-wider">Confidence Threshold</h2>
          <span className="text-white font-mono">{config.confidenceThreshold}%</span>
        </div>
        <input
          type="range"
          min={10}
          max={95}
          step={5}
          value={config.confidenceThreshold}
          onChange={(e) =>
            setConfig((prev) => ({ ...prev, confidenceThreshold: Number(e.target.value) }))
          }
          className="w-full accent-cyan-400"
        />
        <p className="text-xs text-slate-400">
          Detections below this confidence are hidden. Lower values show more objects but more false positives.
        </p>
      </section>

      {/* Input source */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-cyan-300 uppercase tracking-wider">Input Source</h2>

        <button
          type="button"
          onClick={useWebcam}
          className="w-full text-left glass-hud rounded-lg p-4 hover:border-cyan-400/60 transition"
        >
          <p className="text-white font-medium">Integrated Webcam</p>
          <p className="text-xs text-slate-400">Live detection from your default camera.</p>
        </button>

        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`rounded-lg border-2 border-dashed p-8 text-center transition ${
            dragging ? 'border-cyan-400 bg-cyan-400/10' : 'border-slate-600'
          }`}
        >
          <p className="text-white font-medium mb-1">Local File Upload</p>
          <p className="text-xs text-slate-400 mb-4">Drag an image here, or choose one (JPG, PNG, WEBP)</p>
          <label className="inline-block cursor-pointer rounded-md bg-cyan-500/20 px-4 py-2 text-sm text-cyan-200 hover:bg-cyan-500/30">
            Choose image
            <input type="file" accept="image/*" onChange={onInputChange} className="hidden" />
          </label>
          {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
        </div>
      </section>
    </div>
  );
};

export default SettingsView;