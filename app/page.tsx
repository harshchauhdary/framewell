'use client';
import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  useMemo,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ScanFace,
  ShieldCheck,
  ArrowUpFromLine,
  ArrowRight,
  Check,
  ChevronRight,
  Crop,
  RotateCcw,
  RotateCw,
  WandSparkles,
  ImagePlus,
  Download,
  SlidersHorizontal,
  Palette,
  Move,
  Info,
  ExternalLink,
  CircleHelp,
  X,
  LoaderCircle,
  LockKeyhole,
  Image as ImageIcon,
  Ruler,
  Printer,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from '@/components/ui/combobox';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  presets,
  countries,
  ratio,
  headRatio,
  outputSize,
  REVIEWED,
} from '@/lib/presets';
import {
  autoFrame,
  baseScale,
  cropInside,
  drawPhoto,
  initialTransform,
  inversePoint,
  projectPoint,
  rotate,
  sheetLayout,
  type Face,
  type Transform,
} from '@/lib/geometry';

type LoadedPhoto = {
  canvas: HTMLCanvasElement;
  name: string;
  width: number;
  height: number;
};
const colors = [
  { name: 'White', value: '#ffffff' },
  { name: 'Light grey', value: '#e6e6e6' },
  { name: 'Cream', value: '#f5f0e5' },
  { name: 'Light blue', value: '#d6e7f2' },
];
function Range({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix = '',
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
  suffix?: string;
  disabled?: boolean;
}) {
  return (
    <div className="range-control">
      <div className="range-label">
        <span>{label}</span>
        <output>
          {Math.round(value * 10) / 10}
          {suffix}
        </output>
      </div>
      <Slider
        aria-label={label}
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      />
    </div>
  );
}
export default function Home() {
  const [presetId, setPresetId] = useState('us-passport');
  const [custom, setCustom] = useState({
    width: 35,
    height: 45,
    min: 29,
    max: 34,
  });
  const preset = useMemo(() => {
    const p = presets.find((p) => p.id === presetId)!;
    return p.id === 'custom'
      ? {
          ...p,
          width: custom.width,
          height: custom.height,
          head: [custom.min, custom.max] as [number, number],
        }
      : p;
  }, [presetId, custom]);
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const [transform, setTransform] = useState<Transform>(initialTransform);
  const [face, setFace] = useState<Face | null>(null);
  const [faceState, setFaceState] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [guides, setGuides] = useState(true);
  const [cutout, setCutout] = useState<HTMLCanvasElement | null>(null);
  const [bg, setBg] = useState('original');
  const [tab, setTab] = useState('crop');
  const [help, setHelp] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat] = useState('jpeg');
  const [exportMode, setExportMode] = useState('single');
  const [markMode, setMarkMode] = useState<'crown' | 'chin' | null>(null);
  const [markedCrown, setMarkedCrown] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [manualMarks, setManualMarks] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null),
    preview = useRef<HTMLCanvasElement>(null);
  const job = useRef(0),
    busyRef = useRef(false),
    latestPreset = useRef(preset);
  useEffect(() => {
    latestPreset.current = preset;
  }, [preset]);
  const pan = useRef<{ x: number; y: number; t: Transform } | null>(null);
  const aspect = ratio(preset),
    [outW, outH] = outputSize(preset);
  const layout = sheetLayout(preset.width, preset.height);
  const selectedDocs = presets.filter((p) => p.country === preset.country);
  const disabled = !photo || !!busy;
  const projected =
    photo && face
      ? {
          crown: projectPoint(
            face.crown,
            transform,
            photo.width,
            photo.height,
            aspect,
          ),
          chin: projectPoint(
            face.chin,
            transform,
            photo.width,
            photo.height,
            aspect,
          ),
        }
      : null;
  const measured = projected
    ? (projected.chin.y - projected.crown.y) * preset.height
    : null;
  const headOK =
    measured !== null && preset.head
      ? measured >= preset.head[0] && measured <= preset.head[1]
      : null;
  const inside = photo
    ? cropInside(transform, photo.width, photo.height, aspect)
    : true;
  const sampling = photo
    ? Math.max(outW / photo.width, outH / photo.height) * transform.zoom
    : 1;
  const update = (v: Partial<Transform>) =>
    setTransform((t) => ({ ...t, ...v }));

  useEffect(() => {
    if (photo && preview.current)
      drawPhoto(
        preview.current,
        bg === 'original' ? photo.canvas : (cutout ?? photo.canvas),
        photo.width,
        photo.height,
        transform,
        bg === 'original' ? '#ffffff' : bg,
      );
  }, [photo, transform, cutout, bg, aspect]);
  useEffect(
    () => () => {
      job.current++;
    },
    [],
  );

  function choosePreset(id: string) {
    const next = presets.find((p) => p.id === id)!;
    setPresetId(id);
    setBg('original');
    setExportMode('single');
    setExportOpen(false);
    if (photo && face)
      setTransform(autoFrame(face, photo.width, photo.height, next));
    else setTransform(initialTransform);
    setMessage('');
  }
  async function detect(p: LoadedPhoto, token: number) {
    setBusy('Finding your face…');
    setFaceState('Finding facial landmarks on your device');
    try {
      const { detectFace } = await import('@/lib/vision');
      if (token !== job.current) return;
      const result = await detectFace(p.canvas);
      if (token !== job.current) return;
      if (result.count !== 1 || !result.face) {
        setFaceState(
          result.count > 1
            ? 'Multiple faces found. Choose a photo with only you.'
            : 'No face found. Use the controls or mark your head manually.',
        );
        return;
      }
      setFace(result.face);
      setTransform(
        autoFrame(result.face, p.width, p.height, latestPreset.current),
      );
      setFaceState('Face found · framing estimated');
      setManualMarks(false);
    } catch {
      if (token === job.current)
        setFaceState(
          'Automatic detection is unavailable. You can still crop and mark your head manually.',
        );
    } finally {
      if (token === job.current) {
        setBusy('');
        busyRef.current = false;
      }
    }
  }
  async function loadFile(file?: File) {
    if (!file || busyRef.current) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage(
        'Choose a JPG, PNG or WebP image. For HEIC, export the photo as JPG first.',
      );
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setMessage('This photo is over 25 MB. Please choose a smaller copy.');
      return;
    }
    const token = ++job.current;
    busyRef.current = true;
    setBusy('Opening your photo…');
    setMessage('');
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      if (bitmap.width * bitmap.height > 80000000) {
        bitmap.close();
        throw new Error('Please choose a photo smaller than 80 megapixels.');
      }
      const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas
        .getContext('2d')!
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const p = {
        canvas,
        name: file.name,
        width: canvas.width,
        height: canvas.height,
      };
      setPhoto(p);
      setFace(null);
      setCutout(null);
      setBg('original');
      setTransform(initialTransform);
      setMarkMode(null);
      setManualMarks(false);
      await detect(p, token);
    } catch (e) {
      if (token === job.current) {
        setMessage(
          e instanceof Error
            ? e.message
            : 'Could not open this image. Try a JPG or PNG.',
        );
        setBusy('');
        busyRef.current = false;
      }
    }
  }
  async function changeBackground(value: string) {
    if (!photo || busyRef.current) return;
    if (value === 'original' || cutout) {
      setBg(value);
      return;
    }
    const token = job.current;
    busyRef.current = true;
    setBusy('Separating the background…');
    setMessage('');
    try {
      const { removeBackground } = await import('@/lib/vision');
      if (token !== job.current) return;
      const result = await removeBackground(photo.canvas);
      if (token === job.current) {
        setCutout(result);
        setBg(value);
      }
    } catch {
      if (token === job.current)
        setMessage(
          'Background removal could not run in this browser. Try a current version of Chrome, Edge or Safari. Your original photo is unchanged.',
        );
    } finally {
      if (token === job.current) {
        setBusy('');
        busyRef.current = false;
      }
    }
  }
  function beginPan(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (disabled || !photo) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (markMode) {
      const point = inversePoint(
        {
          x: (e.clientX - rect.left) / rect.width,
          y: (e.clientY - rect.top) / rect.height,
        },
        transform,
        photo.width,
        photo.height,
        aspect,
      );
      if (markMode === 'crown') {
        setMarkedCrown(point);
        setMarkMode('chin');
      } else if (markedCrown) {
        const top = projectPoint(
            markedCrown,
            transform,
            photo.width,
            photo.height,
            aspect,
          ),
          bottom = projectPoint(
            point,
            transform,
            photo.width,
            photo.height,
            aspect,
          );
        if (bottom.y - top.y < 0.05) {
          setMessage('Mark the chin below the crown.');
          return;
        }
        const eyeMid = {
          x: (markedCrown.x + point.x) / 2,
          y: markedCrown.y + (point.y - markedCrown.y) * 0.45,
        };
        const eyeOffset = rotate({ x: 30, y: 0 }, -transform.angle);
        setFace({
          crown: markedCrown,
          chin: point,
          leftEye: { x: eyeMid.x - eyeOffset.x, y: eyeMid.y - eyeOffset.y },
          rightEye: { x: eyeMid.x + eyeOffset.x, y: eyeMid.y + eyeOffset.y },
        });
        setManualMarks(true);
        setMarkMode(null);
        setFaceState('Head size measured from your marks');
        setMessage(
          'Crown and chin updated. Use Auto-frame to fit the selected size.',
        );
      }
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    pan.current = { x: e.clientX, y: e.clientY, t: transform };
  }
  function movePan(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!pan.current || !photo) return;
    const rect = e.currentTarget.getBoundingClientRect(),
      scale =
        baseScale(photo.width, photo.height, aspect) *
        pan.current.t.zoom *
        rect.height;
    const d = rotate(
      {
        x: (e.clientX - pan.current.x) / scale,
        y: (e.clientY - pan.current.y) / scale,
      },
      -pan.current.t.angle,
    );
    setTransform({
      ...pan.current.t,
      x: pan.current.t.x - d.x / photo.width,
      y: pan.current.t.y - d.y / photo.height,
    });
  }
  async function cancelWork() {
    job.current++;
    setBusy('');
    busyRef.current = false;
    setFaceState('Automatic processing cancelled. Manual controls are ready.');
    const { cancelProcessing } = await import('@/lib/vision');
    cancelProcessing();
  }
  function reset() {
    setTransform(initialTransform);
    setBg('original');
    setMarkMode(null);
    setMessage('Edits reset. Your original photo is preserved.');
  }
  async function download() {
    if (!photo) return;
    busyRef.current = true;
    setBusy('Preparing your download…');
    setMessage('');
    try {
      const { exportPhoto } = await import('@/lib/export');
      await exportPhoto({
        photo,
        source: bg === 'original' ? photo.canvas : (cutout ?? photo.canvas),
        transform,
        preset,
        background: bg === 'original' ? '#ffffff' : bg,
        format: format as 'jpeg' | 'png',
        sheet: exportMode === 'sheet',
      });
      setExportOpen(false);
      setMessage('Your photo is ready. The download has started.');
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : 'Could not create the download. Please try again.',
      );
    } finally {
      setBusy('');
      busyRef.current = false;
    }
  }
  const gTop = projected?.crown.y ?? 0.45 - headRatio(preset) / 2,
    gBottom = projected?.chin.y ?? 0.45 + headRatio(preset) / 2;

  return (
    <div className="studio-app">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Framewell home">
          <span className="brand-icon">
            <ScanFace size={23} />
          </span>
          framewell<span className="brand-dot">.</span>
        </Link>
        <span className="header-caption">PASSPORT PHOTO STUDIO</span>
        <div className="header-actions">
          <span className="privacy-badge">
            <span />
            On your device. Always.
          </span>
          <button
            className="icon-button"
            aria-label="Photo tips and privacy"
            onClick={() => setHelp(true)}
          >
            <CircleHelp size={20} />
          </button>
        </div>
      </header>
      <main>
        <div className="workspace-heading">
          <div>
            <div className="eyebrow">
              A LITTLE PREP. A WORLD OF POSSIBILITIES.
            </div>
            <h1>Your photo. Ready for what’s next.</h1>
            <p>Passport, visa or ID. The right fit, without the fuss.</p>
          </div>
          <span className="free-label">
            <CheckCircle2 size={16} /> Free to use. No ads.
          </span>
        </div>
        <nav className="steps" aria-label="Photo workflow">
          <div className="step active">
            <span className="step-number">1</span>
            <strong>Choose your document</strong>
            <span className="step-description">Find the right dimensions</span>
          </div>
          <ChevronRight className="step-chevron" />
          <div className={`step ${photo ? 'active' : ''}`}>
            <span className="step-number">2</span>
            <strong>Make it picture-ready</strong>
            <span className="step-description">Add and adjust your photo</span>
          </div>
          <ChevronRight className="step-chevron" />
          <div className="step">
            <span className="step-number">3</span>
            <strong>Download & go</strong>
            <span className="step-description">
              Digital photo or print sheet
            </span>
          </div>
        </nav>
        <div className="editor-grid">
          <aside className="document-panel">
            <div className="panel-title">
              <span className="small-icon">
                <ScanFace size={18} />
              </span>
              <h2>Document details</h2>
            </div>
            <label className="field-label" htmlFor="country">
              Country / region
            </label>
            <Combobox
              items={countries}
              value={preset.country}
              onValueChange={(v) => {
                if (v) choosePreset(presets.find((p) => p.country === v)!.id);
              }}
            >
              <ComboboxInput
                id="country"
                className="country-input"
                placeholder="Find your country"
                disabled={!!busy}
              />
              <ComboboxContent>
                <ComboboxEmpty>
                  No matching country. Choose Custom size.
                </ComboboxEmpty>
                <ComboboxList>
                  {(country: string) => (
                    <ComboboxItem key={country} value={country}>
                      {presets.find((p) => p.country === country)?.flag}{' '}
                      {country}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            <label
              className="field-label"
              id="document-label"
              htmlFor="document-type"
            >
              Document type
            </label>
            <Select
              value={preset.id}
              onValueChange={(v) => {
                if (v) choosePreset(v);
              }}
              disabled={!!busy}
            >
              <SelectTrigger
                id="document-type"
                aria-labelledby="document-label"
                className="document-select"
              >
                <SelectValue>{preset.document}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {selectedDocs.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.document}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {preset.id === 'custom' && (
              <div className="custom-fields">
                {(
                  [
                    { key: 'width', label: 'Width (mm)', max: 100 },
                    { key: 'height', label: 'Height (mm)', max: 100 },
                    { key: 'min', label: 'Head min (mm)', max: custom.max },
                    { key: 'max', label: 'Head max (mm)', max: custom.height },
                  ] as const
                ).map((f) => (
                  <label key={f.key}>
                    {f.label}
                    <input
                      type="number"
                      min={f.key === 'max' ? custom.min : 1}
                      max={f.max}
                      value={custom[f.key]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val > 0 && val <= f.max)
                          setCustom((c) => {
                            const next = { ...c, [f.key]: val };
                            next.max = Math.min(next.max, next.height);
                            next.min = Math.min(next.min, next.max);
                            return next;
                          });
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="spec-card">
              <div className="spec-card-header">
                <span>{preset.flag}</span>
                <div>
                  <strong>{preset.country}</strong>
                  <span>{preset.document}</span>
                </div>
              </div>
              <div className="dimension-display">
                <span>{preset.digitalOnly ? outW : preset.width}</span>
                <span className="times">×</span>
                <span>{preset.digitalOnly ? outH : preset.height}</span>
                <small>{preset.digitalOnly ? 'px' : 'mm'}</small>
              </div>
              <div className="spec-divider" />
              <dl>
                <div>
                  <dt>Head height</dt>
                  <dd>
                    {preset.head
                      ? `${+preset.head[0].toFixed(1)}–${+preset.head[1].toFixed(1)} mm`
                      : 'Visual guide only'}
                  </dd>
                </div>
                <div>
                  <dt>Head / photo ratio</dt>
                  <dd>
                    {preset.head
                      ? `${Math.round((preset.head[0] / preset.height) * 100)}–${Math.round((preset.head[1] / preset.height) * 100)}%`
                      : 'Not specified'}
                  </dd>
                </div>
                <div>
                  <dt>Background</dt>
                  <dd>{preset.background}</dd>
                </div>
                <div>
                  <dt>Export size</dt>
                  <dd>
                    {outW} × {outH} px
                  </dd>
                </div>
              </dl>
              {preset.source && (
                <a
                  className="source-link"
                  href={preset.source}
                  target="_blank"
                  rel="noreferrer"
                >
                  Official requirements <ExternalLink size={13} />
                </a>
              )}
            </div>
            <div className="document-note">
              <Info size={16} />
              <p>{preset.note}</p>
            </div>
            <div className="local-note">
              <ShieldCheck size={21} />
              <div>
                <strong>Your photo stays yours.</strong>
                <p>Opened, edited and exported here. Never uploaded.</p>
              </div>
            </div>
          </aside>
          <section className="canvas-panel" aria-label="Photo workspace">
            <div className="canvas-toolbar">
              <div>
                <span className="status-dot" />{' '}
                {photo ? 'Your photo' : 'Photo workspace'}
              </div>
              {photo ? (
                <button
                  disabled={!!busy}
                  onClick={() => fileInput.current?.click()}
                  className="text-button"
                >
                  <ImagePlus size={15} />
                  Replace photo
                </button>
              ) : (
                <span className="canvas-label">
                  YOUR NEXT ADVENTURE STARTS HERE
                </span>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Choose your photo"
              onChange={(e) => {
                void loadFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div
              className={`canvas-stage ${dragging ? 'dragging' : ''} ${photo ? 'has-photo' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void loadFile(e.dataTransfer.files[0]);
              }}
            >
              {!photo ? (
                <div className="upload-area">
                  <div className="upload-corners">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="upload-icon">
                    <ImagePlus size={33} strokeWidth={1.4} />
                    <span className="upload-plus">+</span>
                  </div>
                  <h2>A good photo starts here.</h2>
                  <p>
                    Drop your photo in, and we’ll find
                    <br />
                    the right frame for you.
                  </p>
                  <button
                    className="primary-button upload-button"
                    disabled={!!busy}
                    onClick={() => fileInput.current?.click()}
                  >
                    <ArrowUpFromLine size={17} />
                    Choose a photo
                    <ArrowRight size={16} />
                  </button>
                  <small>JPG, PNG or WebP · up to 25 MB</small>
                  <div className="upload-private">
                    <LockKeyhole size={12} /> Your photo never leaves this
                    device
                  </div>
                </div>
              ) : (
                <div className="photo-surround">
                  <div className="photo-dimension top">
                    {preset.digitalOnly ? `${outW} px` : `${preset.width} mm`}
                  </div>
                  <div
                    className={`photo-frame ${markMode ? 'marking' : ''}`}
                    style={{
                      aspectRatio: aspect,
                      width: `min(100%, ${Math.min(430, 410 * aspect)}px)`,
                    }}
                  >
                    <canvas
                      ref={preview}
                      width={Math.round(800 * aspect)}
                      height={800}
                      aria-label={
                        markMode
                          ? `Click the ${markMode} of your head`
                          : 'Photo preview. Drag to move; use arrow keys for fine adjustment.'
                      }
                      tabIndex={0}
                      onPointerDown={beginPan}
                      onPointerMove={movePan}
                      onPointerUp={() => {
                        pan.current = null;
                      }}
                      onPointerCancel={() => {
                        pan.current = null;
                      }}
                      onKeyDown={(e) => {
                        if (disabled) return;
                        const delta = e.shiftKey ? 0.02 : 0.003;
                        if (
                          [
                            'ArrowLeft',
                            'ArrowRight',
                            'ArrowUp',
                            'ArrowDown',
                          ].includes(e.key)
                        ) {
                          e.preventDefault();
                          setTransform((t) => ({
                            ...t,
                            x:
                              t.x +
                              (e.key === 'ArrowLeft'
                                ? delta
                                : e.key === 'ArrowRight'
                                  ? -delta
                                  : 0),
                            y:
                              t.y +
                              (e.key === 'ArrowUp'
                                ? delta
                                : e.key === 'ArrowDown'
                                  ? -delta
                                  : 0),
                          }));
                        }
                      }}
                    />
                    {guides && (
                      <div className="guides" aria-hidden="true">
                        <div className="center-guide" />
                        <div
                          className="head-oval"
                          style={{
                            top: `${gTop * 100}%`,
                            height: `${(gBottom - gTop) * 100}%`,
                          }}
                        />
                        <div
                          className="head-line"
                          style={{ top: `${gTop * 100}%` }}
                        >
                          <span>Crown</span>
                        </div>
                        <div
                          className="head-line"
                          style={{ top: `${gBottom * 100}%` }}
                        >
                          <span>Chin</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="photo-dimension bottom">
                    {markMode ? (
                      `Click the ${markMode} of your head`
                    ) : (
                      <>
                        {' '}
                        <Move size={13} /> Drag to reposition · arrow keys for
                        precision
                      </>
                    )}
                  </div>
                </div>
              )}
              {busy && (
                <output className="processing-overlay">
                  <LoaderCircle className="spinning" size={27} />
                  <strong>{busy}</strong>
                  <span>Processing on your device</span>
                  {photo && (
                    <button
                      className="cancel-processing"
                      onClick={() => void cancelWork()}
                    >
                      Continue manually
                    </button>
                  )}
                </output>
              )}
            </div>
            <div className="canvas-bottom">
              <span>
                {photo ? (
                  <>
                    <ImageIcon size={14} />
                    <span className="filename">{photo.name}</span>
                  </>
                ) : (
                  <>
                    <ScanFace size={15} />
                    Face the camera. Keep a neutral expression.
                  </>
                )}
              </span>
              <span>
                {photo ? (
                  `${photo.width} × ${photo.height}`
                ) : (
                  <>
                    <span className="mini-dot" /> Original quality
                  </>
                )}
              </span>
            </div>
            {photo && (
              <div className="photo-feedback" aria-live="polite">
                <span>
                  <ScanFace size={14} />
                  {faceState}
                </span>
                {!inside && (
                  <p className="warning-text">
                    The crop extends beyond your photo. Zoom in or move the
                    photo to avoid blank edges.
                  </p>
                )}
                {sampling > 1.05 && (
                  <p className="warning-text">
                    This crop needs upscaling. Use a higher-resolution photo for
                    a sharper result.
                  </p>
                )}
              </div>
            )}
          </section>
          <aside className="adjust-panel">
            <div className="panel-title">
              <span className="small-icon">
                <SlidersHorizontal size={17} />
              </span>
              <h2>Finishing touches</h2>
            </div>
            <Tabs value={tab} onValueChange={(v) => setTab(v as string)}>
              <TabsList className="edit-tabs">
                <TabsTrigger value="crop">
                  <Crop size={15} />
                  Frame
                </TabsTrigger>
                <TabsTrigger value="background">
                  <Palette size={15} />
                  Background
                </TabsTrigger>
              </TabsList>
              <TabsContent value="crop">
                <button
                  className="auto-button"
                  disabled={disabled}
                  onClick={() => {
                    if (photo && face) {
                      setTransform(
                        autoFrame(face, photo.width, photo.height, preset),
                      );
                      setMessage(
                        'Photo framed. Check the crown and chin guides.',
                      );
                    } else if (photo) {
                      busyRef.current = true;
                      void detect(photo, job.current);
                    }
                  }}
                >
                  <WandSparkles size={17} />
                  Auto-frame photo<span>LOCAL AI</span>
                </button>
                <p className="control-hint">
                  Centres your face and aligns your eyes.
                </p>
                <fieldset disabled={disabled} className="adjust-controls">
                  <Range
                    label="Zoom"
                    min={Math.min(0.1, transform.zoom)}
                    max={Math.max(5, transform.zoom)}
                    step={0.01}
                    value={transform.zoom}
                    onChange={(v) => update({ zoom: v })}
                    suffix="×"
                    disabled={disabled}
                  />
                  <Range
                    label="Straighten"
                    min={-180}
                    max={180}
                    step={0.1}
                    value={transform.angle}
                    onChange={(v) => update({ angle: v })}
                    suffix="°"
                    disabled={disabled}
                  />
                  <div className="rotate-buttons">
                    <button
                      onClick={() =>
                        update({
                          angle: ((transform.angle - 90 + 540) % 360) - 180,
                        })
                      }
                    >
                      <RotateCcw size={16} />
                      Rotate left
                    </button>
                    <button
                      onClick={() =>
                        update({
                          angle: ((transform.angle + 90 + 540) % 360) - 180,
                        })
                      }
                    >
                      <RotateCw size={16} />
                      Rotate right
                    </button>
                  </div>
                  <div className="toggle-row">
                    <label htmlFor="show-guides">Show face guides</label>
                    <Switch
                      id="show-guides"
                      checked={guides}
                      onCheckedChange={setGuides}
                    />
                  </div>
                  <button
                    className="mark-button"
                    onClick={() => {
                      setMarkMode(markMode ? null : 'crown');
                      setGuides(false);
                    }}
                  >
                    <Ruler size={15} />
                    {markMode ? 'Cancel marking' : 'Mark crown & chin manually'}
                  </button>
                </fieldset>
                <div className="head-readout">
                  <div>
                    <span>Head size {manualMarks ? '' : '(estimated)'}</span>
                    <strong>
                      {measured !== null ? `${measured.toFixed(1)} mm` : '—'}
                    </strong>
                  </div>
                  <p>
                    {headOK === true ? (
                      <>
                        <Check size={13} /> Within the selected range
                      </>
                    ) : headOK === false ? (
                      <>
                        <Info size={13} /> Adjust zoom to match the range
                      </>
                    ) : (
                      'Add a photo to check your framing'
                    )}
                  </p>
                </div>
              </TabsContent>
              <TabsContent value="background">
                <p className="background-intro">
                  Keep the original or choose a clean background.
                </p>
                <button
                  className={`original-bg ${bg === 'original' ? 'selected' : ''}`}
                  disabled={disabled}
                  onClick={() => void changeBackground('original')}
                >
                  <ImageIcon size={17} />
                  Keep original{bg === 'original' && <Check size={15} />}
                </button>
                <div className="color-options">
                  {colors.map((c) => (
                    <button
                      className={bg === c.value ? 'selected' : ''}
                      key={c.value}
                      disabled={disabled}
                      onClick={() => void changeBackground(c.value)}
                    >
                      <span style={{ background: c.value }}>
                        {bg === c.value && <Check size={15} />}
                      </span>
                      {c.name}
                    </button>
                  ))}
                </div>
                <label className="custom-color">
                  Custom colour
                  <input
                    type="color"
                    aria-label="Custom background colour"
                    value={bg === 'original' ? '#ffffff' : bg}
                    disabled={disabled}
                    onChange={(e) => void changeBackground(e.target.value)}
                  />
                </label>
                <div className="background-advice">
                  <Info size={16} />
                  <p>
                    {preset.noEdits
                      ? 'This document requires an unaltered photo. Replacing the background can make it unsuitable for submission. Use the original background for your application.'
                      : 'Check your issuing authority’s editing rules before replacing the background. Inspect hair and clothing edges after removal.'}
                  </p>
                </div>
                <p className="control-hint">
                  Only the background changes. No face retouching or beauty
                  filters.
                </p>
              </TabsContent>
            </Tabs>
            <div className="adjust-bottom">
              <button
                className="reset-button"
                disabled={disabled}
                onClick={reset}
              >
                <RefreshCw size={14} />
                Reset edits
              </button>
              <button
                className="primary-button download-button"
                disabled={disabled}
                onClick={() => setExportOpen(true)}
              >
                <Download size={17} />
                Download photo
                <ArrowRight size={16} />
              </button>
              <p>
                {photo
                  ? `${outW} × ${outH} px · No watermark`
                  : 'Add a photo to start editing'}
              </p>
            </div>
          </aside>
        </div>
        {message && (
          <output className="message-bar">
            <Info size={16} />
            <span>{message}</span>
            <button aria-label="Dismiss message" onClick={() => setMessage('')}>
              <X size={16} />
            </button>
          </output>
        )}
        <footer className="workspace-footer">
          <span>
            <ShieldCheck size={15} />
            Private by design
            <span className="footer-divider" />
            No uploads
            <span className="footer-divider" />
            No watermarks
          </span>
          <button onClick={() => setHelp(true)}>
            A few tips for a better photo
            <ArrowRight size={14} />
          </button>
        </footer>
      </main>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="help-dialog">
          <DialogTitle>Start with a good original.</DialogTitle>
          <DialogDescription>
            Good framing helps. Lighting, expression and your document’s rules
            matter too.
          </DialogDescription>
          <ul className="tips-list">
            <li>
              <span>01</span>
              <div>
                <strong>Look straight ahead</strong>
                <p>
                  Ask someone to take the photo at eye level. Keep your head
                  upright, eyes open and expression neutral.
                </p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>Find even daylight</strong>
                <p>
                  Stand away from a plain, light wall. Avoid shadows, glasses
                  glare and harsh overhead light.
                </p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>Leave a little room</strong>
                <p>
                  Include your full head and shoulders. Check the crown and chin
                  after automatic framing; the crown is estimated.
                </p>
              </div>
            </li>
            <li>
              <span>04</span>
              <div>
                <strong>Follow the official instructions</strong>
                <p>
                  Some authorities require a photographer or prohibit digital
                  edits. The selected preset links to the original rules.
                  Framing checks do not certify acceptance.
                </p>
              </div>
            </li>
          </ul>
          <div className="privacy-explanation">
            <ShieldCheck size={20} />
            <div>
              <strong>Your image stays in this tab.</strong>
              <p>
                Models are downloaded from this site. Photo processing runs
                locally; no photo, facial landmark or mask is sent to a server.
                Closing the tab clears the editing session.
              </p>
            </div>
          </div>
          <p className="review-date">Preset sources reviewed {REVIEWED}.</p>
        </DialogContent>
      </Dialog>
      <Dialog
        open={exportOpen}
        onOpenChange={(v) => {
          if (!busy) setExportOpen(v);
        }}
      >
        <DialogContent className="export-dialog">
          <DialogTitle>Ready for your next step.</DialogTitle>
          <DialogDescription>
            Choose how you’d like to save your photo.
          </DialogDescription>
          <Tabs
            value={exportMode}
            onValueChange={(v) => setExportMode(v as string)}
          >
            <TabsList className="export-tabs">
              <TabsTrigger value="single">
                <ImageIcon size={16} />
                Single photo
              </TabsTrigger>
              <TabsTrigger
                value="sheet"
                disabled={preset.digitalOnly || layout.count < 1}
              >
                <Printer size={16} />4 × 6 print sheet
              </TabsTrigger>
            </TabsList>
            <TabsContent value="single">
              <div className="export-summary">
                <ScanFace size={32} />
                <div>
                  <strong>
                    {outW} × {outH} pixels
                  </strong>
                  <p>
                    {preset.country} · {preset.document}
                  </p>
                </div>
              </div>
            </TabsContent>
            <TabsContent value="sheet">
              <div className="export-summary">
                <Printer size={32} />
                <div>
                  <strong>{layout.count} photos on a 4 × 6″ sheet</strong>
                  <p>1800 × 1200 px · 300 DPI · Print at 100%, no scaling</p>
                </div>
              </div>
            </TabsContent>
          </Tabs>
          <label
            className="field-label"
            id="format-label"
            htmlFor="export-format"
          >
            File format
          </label>
          <Select
            value={format}
            onValueChange={(v) => {
              if (v) setFormat(v);
            }}
          >
            <SelectTrigger
              id="export-format"
              className="document-select"
              aria-labelledby="format-label"
            >
              <SelectValue>
                {format === 'jpeg' ? 'JPG · smaller file' : 'PNG · lossless'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="jpeg">JPG · smaller file</SelectItem>
              <SelectItem value="png">PNG · lossless</SelectItem>
            </SelectContent>
          </Select>
          <div className="export-checks">
            <p>
              <CheckCircle2 size={15} />
              Exact export dimensions · no watermark
            </p>
            <p>
              <Info size={15} />
              Check expression, lighting and official requirements.
            </p>
            {bg !== 'original' && preset.noEdits && (
              <p className="warning-text">
                <Info size={15} />
                Background edited: this document requires an unaltered photo.
              </p>
            )}
            {!inside && (
              <p className="warning-text">
                <Info size={15} />
                Your crop includes blank edges. Adjust framing first.
              </p>
            )}
            {format === 'png' && preset.maxKB && (
              <p className="warning-text">
                <Info size={15} />
                Use JPG for this document’s upload format and file-size limit.
              </p>
            )}
            {preset.country === 'Canada' && (
              <p className="warning-text">
                <Info size={15} />
                Canada requires professional photography and printing.
              </p>
            )}
          </div>
          <button
            className="primary-button"
            disabled={
              !!busy ||
              !inside ||
              (preset.maxKB !== undefined &&
                format !== 'jpeg' &&
                exportMode === 'single')
            }
            onClick={() => void download()}
          >
            {busy ? (
              <LoaderCircle className="spinning" size={17} />
            ) : (
              <Download size={17} />
            )}
            Save {exportMode === 'sheet' ? 'print sheet' : 'photo'}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
