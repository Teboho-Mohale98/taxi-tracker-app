import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';
import { parseLicenceDisc, type LicenceDisc } from '../utils/licenceDisc';

const PHOTO_MAX = 3000; // longest side in pixels, so big photos do not run a phone out of memory
// The reader only copes with about 4 degrees of tilt (or quarter turns), so the
// picture is straightened by each of these in turn. The camera tries one per frame.
const CAMERA_TILTS = [0, 7, -7, 14, -14, 21, -21];
const PHOTO_TILTS = [...CAMERA_TILTS, 28, -28, 35, -35, 42, -42];
const NOT_A_DISC = 'That barcode is not from a vehicle licence disc.';
const NOT_LOADED = 'The scanner could not load. Check your internet connection, then close this and try again.';

function cameraProblem(err: unknown): string {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError') return 'The camera is blocked. Allow it for this site in your browser settings, or use a photo of the disc.';
  if (name === 'NotFoundError') return 'No camera was found. Use a photo of the disc instead.';
  return 'The camera could not start. Use a photo of the disc instead.';
}

function grab(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement, tilt: number): ImageData {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.translate(width / 2, height / 2);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.drawImage(source, -width / 2, -height / 2, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/** Reads a vehicle licence disc with the camera or from a photo. */
export function DiscScanner({ onScan, onClose }: { onScan: (disc: LicenceDisc) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const finished = useRef(false);
  const latest = useRef(onScan);
  const [camera, setCamera] = useState<'starting' | 'on' | 'off'>('starting');
  const [problem, setProblem] = useState('');
  const [hasTorch, setHasTorch] = useState(false);
  const [torch, setTorch] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => { latest.current = onScan; });

  /** Hands over the first disc found. Returns false when there was none. */
  const accept = (texts: string[]): boolean => {
    const disc = texts.map(parseLicenceDisc).find(d => d !== null);
    if (!disc) return false;
    if (!finished.current) {
      finished.current = true;
      latest.current(disc);
    }
    return true;
  };

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    finished.current = false;

    const run = async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('No camera support');
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        // Closed while the permission question was still open.
        if (stopped) return stream.getTracks().forEach(t => t.stop());
        track.current = stream.getVideoTracks()[0];
        setHasTorch('torch' in (track.current.getCapabilities?.() ?? {}));
        video.current!.srcObject = stream;
        await video.current!.play();
        if (stopped) return;
        setCamera('on');
      } catch (err) {
        stream?.getTracks().forEach(t => t.stop());
        if (stopped) return;
        setCamera('off');
        setProblem(cameraProblem(err));
        return;
      }

      try {
        const { readPdf417 } = await import('../utils/barcode');
        const canvas = document.createElement('canvas');
        for (let frame = 0; !stopped && !finished.current; frame++) {
          const v = video.current;
          if (v && v.videoWidth > 0) {
            const texts = await readPdf417(grab(v, v.videoWidth, v.videoHeight, canvas, CAMERA_TILTS[frame % CAMERA_TILTS.length]));
            if (stopped || accept(texts)) return;
            if (texts.length) setProblem(NOT_A_DISC);
          }
          await new Promise(resolve => setTimeout(resolve, 60));
        }
      } catch (err) {
        console.error('Disc scanner failed', err);
        if (!stopped) setProblem(NOT_LOADED);
      }
    };
    run();

    return () => {
      stopped = true;
      finished.current = true; // a photo still being read must not reopen a closed form
      stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  const toggleTorch = async () => {
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setHasTorch(false);
    }
  };

  const readPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same photo can be chosen again
    if (!file) return;
    setReading(true);
    setProblem('');
    try {
      const picture = await createImageBitmap(file).catch(() => null);
      if (!picture) return setProblem('That file could not be opened as a photo.');
      const scale = Math.min(1, PHOTO_MAX / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      const { readPdf417 } = await import('../utils/barcode');
      let otherBarcode = false;
      for (const tilt of PHOTO_TILTS) {
        if (finished.current) return;
        const texts = await readPdf417(grab(picture, Math.round(picture.width * scale), Math.round(picture.height * scale), canvas, tilt));
        if (accept(texts)) return;
        if (texts.length) otherBarcode = true;
      }
      setProblem(otherBarcode ? NOT_A_DISC : 'No barcode could be read in that photo. Take it closer, in good light and without glare.');
    } catch (err) {
      console.error('Disc photo failed', err);
      setProblem(NOT_LOADED);
    } finally {
      setReading(false);
    }
  };

  return (
    <Modal title="Scan licence disc" onClose={onClose}>
      <div className="modal-body">
        {camera !== 'off' && (
          <div className="scan-view">
            <video ref={video} muted playsInline />
            {camera === 'starting' ? <span>Starting camera…</span> : <div className="scan-frame" />}
          </div>
        )}
        {problem && <div className="form-error" role="alert">{problem}</div>}
        <p className="scan-hint">Hold the barcode on the disc inside the frame. Keep it flat and close enough to look sharp. If the windscreen reflects, try from the inside.</p>
        <div className="scan-actions">
          {hasTorch && camera === 'on' && <button type="button" className="btn btn-secondary" aria-pressed={torch} onClick={toggleTorch}>🔦 {torch ? 'Light off' : 'Light on'}</button>}
          <label className="btn btn-secondary scan-photo">
            {reading ? 'Reading photo…' : '🖼️ Use a photo'}
            <input type="file" accept="image/*" onChange={readPhoto} disabled={reading} />
          </label>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
